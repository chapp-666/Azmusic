/**
 * AZMUSIC 服务器端扫描导入脚本
 * 用法: node server/scan-upload.js
 * 功能:
 *   1) 扫描 upload/ 目录下的音频文件(mp3/flac/m4a/ogg/wav/aac)
 *   2) ffprobe 解析每首歌的 歌名/歌手/专辑/时长
 *   3) iTunes Search 联网补全 专辑名/封面/发行日期
 *   4) DeepSeek(如配置)自动分类
 *   5) 生成专辑/歌手/歌曲数据写入 data/azmusic-data.json(清空重建)
 *   6) 音频文件复制到 data/audio/ 正式播放目录(fileId 关联)
 * 环境变量: DEEPSEEK_API_KEY(可选), UPLOAD_DIR(默认 ../upload), DATA_DIR(默认 ../data)
 */
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT, "upload");
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "azmusic-data.json");
const AUDIO_DIR = path.join(DATA_DIR, "audio");
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || "";
const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";

const AUDIO_EXT = /\.(mp3|flac|m4a|ogg|wav|aac|wma)$/i;
const CATEGORIES = ["华语流行", "欧美", "日韩", "粤语", "民谣", "摇滚", "电子", "嘻哈说唱", "古典", "纯音乐", "古风", "其他"];

function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }

/** ffprobe 解析音频: 返回 {title, artist, album, duration} */
function probeFile(filePath) {
  try {
    const out = execSync(
      `ffprobe -v quiet -print_format json -show_format ${JSON.stringify(filePath)}`,
      { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }
    );
    const j = JSON.parse(out);
    const f = j.format || {};
    const tags = f.tags || {};
    const duration = Math.round(parseFloat(f.duration) || 0);
    return {
      title: (tags.title || "").trim(),
      artist: (tags.album_artist || tags.artist || "").trim(),
      album: (tags.album || "").trim(),
      duration,
    };
  } catch (e) {
    console.error("  ffprobe 解析失败:", filePath, e.message);
    return { title: "", artist: "", album: "", duration: 0 };
  }
}

/** iTunes 搜索歌曲信息(专辑名/封面/发行日) */
async function searchItunes(track, artist, entity = "song") {
  try {
    const term = [track, artist].filter(Boolean).join(" ");
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=${entity}&limit=3&country=CN`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = await res.json();
    const hit = (j.results || [])[0];
    if (!hit) return null;
    return {
      album: hit.collectionName || "",
      cover: (hit.artworkUrl100 || "").replace("100x100", "600x600"),
      releaseDate: (hit.releaseDate || "").slice(0, 10),
      genre: hit.primaryGenreName || "",
    };
  } catch {
    return null;
  }
}

/** DeepSeek 分类 */
async function classifyWithAI(context) {
  if (!DEEPSEEK_API_KEY) return "其他";
  try {
    const res = await fetch(DEEPSEEK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${DEEPSEEK_API_KEY}` },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          { role: "system", content: `你是音乐分类编辑。根据音乐信息判断曲风分类,只返回一个分类名,必须从以下列表选取:${CATEGORIES.join("、")}。只返回分类名本身。` },
          { role: "user", content: `音乐信息:\n${context}` },
        ],
        temperature: 0.2,
        max_tokens: 20,
      }),
    });
    if (!res.ok) return "其他";
    const j = await res.json();
    const c = String((j.choices?.[0]?.message?.content || "").trim());
    return CATEGORIES.includes(c) ? c : "其他";
  } catch {
    return "其他";
  }
}

/** 按歌手名语言特征简单兜底分类 */
function guessCategory(text) {
  if (/纯音乐|instrumental|piano|钢琴|轻音乐/i.test(text)) return "纯音乐";
  if (/[\uac00-\ud7af]/.test(text)) return "日韩";
  if (/[\u3040-\u30ff]/.test(text)) return "日韩";
  if (/[\u4e00-\u9fff]/.test(text)) return "华语流行";
  return "欧美";
}

async function main() {
  ensureDir(UPLOAD_DIR);
  ensureDir(AUDIO_DIR);
  const files = fs.readdirSync(UPLOAD_DIR).filter((f) => AUDIO_EXT.test(f));
  if (files.length === 0) {
    console.log("upload/ 目录没有音频文件,请先把 mp3/flac 等放进去");
    process.exit(0);
  }
  console.log(`发现 ${files.length} 个音频文件,开始解析...`);

  // 第一遍: 逐文件解析标签
  const parsed = [];
  for (const name of files) {
    const abs = path.join(UPLOAD_DIR, name);
    console.log("解析:", name);
    const info = probeFile(abs);
    // 标签缺失时用文件名兜底(去掉扩展名和常见分隔)
    if (!info.title) {
      info.title = name.replace(AUDIO_EXT, "").replace(/[_-]+/g, " ").trim();
    }
    parsed.push({ file: name, abs, ...info });
  }

  // 第二遍: 联网补全专辑/封面/发行日
  console.log("联网补全专辑信息...");
  for (const p of parsed) {
    const it = await searchItunes(p.title, p.artist.split(" / ")[0].trim());
    if (it) {
      if (!p.album || p.album === "未命名专辑") p.album = it.album || "";
      p.cover = it.cover || "";
      p.releaseDate = it.releaseDate || "";
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  // 第三遍: 分类(AI 或兜底)
  console.log("分类...");
  for (const p of parsed) {
    const ctx = `专辑: ${p.album}\n歌手: ${p.artist}\n曲目: ${p.title}`;
    p.category = DEEPSEEK_API_KEY ? await classifyWithAI(ctx) : guessCategory(p.album + p.artist + p.title);
  }

  // 组装数据: 按(专辑名+主歌手)归组, 每个文件独立 track
  // 合并模式: 保留现有数据, upload 扫描结果追加(按 fileId 去重)
  const existing = { albums: [], artists: [], announcements: [] };
  try {
    if (fs.existsSync(DATA_FILE)) {
      const prev = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      existing.albums = Array.isArray(prev.albums) ? prev.albums : [];
      existing.artists = Array.isArray(prev.artists) ? prev.artists : [];
      existing.announcements = Array.isArray(prev.announcements) ? prev.announcements : [];
    }
  } catch (e) {
    console.error("读取现有数据失败(按空处理):", e.message);
  }
  const albums = existing.albums;
  const artistsMap = new Map();
  for (const a of existing.artists || []) {
    if (!artistsMap.has(a.name)) artistsMap.set(a.name, a);
  }
  // 现有 fileId 集合,用于去重
  const existingFileIds = new Set();
  for (const a of albums) {
    for (const t of a.tracks) {
      if (t.fileId) existingFileIds.add(t.fileId);
    }
  }
  const albumKey = new Map();
  for (const a of albums) {
    albumKey.set(`${a.name}::${a.artistId}`, a);
  }
  let ts = Date.now();
  let added = 0;

  for (let i = 0; i < parsed.length; i++) {
    const p = parsed[i];
    const fileId = `track-${ts}-${i}`;
    // 若该文件之前已导入过(文件名匹配),跳过
    const sameName = parsed.slice(0, i).some((q) => q.file === p.file);
    if (sameName) continue;

    const mainArtist = (p.artist || "").split(" / ")[0].trim();
    const albumName = p.album || "";
    // 歌手或专辑信息缺失时跳过该文件,杜绝生成"未知歌手/未命名专辑"占位数据
    if (!mainArtist || !albumName) {
      console.warn("  跳过(缺少歌手或专辑信息):", p.file);
      continue;
    }
    if (!artistsMap.has(mainArtist)) {
      artistsMap.set(mainArtist, {
        id: `artist-${ts}-${artistsMap.size}`,
        name: mainArtist,
        avatar: "",
        bio: "",
        fans: 0,
      });
    }
    const artistRec = artistsMap.get(mainArtist);
    const key = `${albumName}::${artistRec.id}`;
    let albumRec = albumKey.get(key);
    if (!albumRec) {
      albumRec = {
        id: `album-${ts}-${albums.length}`,
        name: albumName,
        artist: p.artist || mainArtist,
        artistId: artistRec.id,
        cover: p.cover || "",
        releaseDate: p.releaseDate || new Date().toISOString().slice(0, 10),
        type: "full",
        category: p.category,
        tracks: [],
        description: "",
        isPublished: true,
        createdAt: new Date().toISOString().slice(0, 10),
        popularity: 50,
      };
      albumKey.set(key, albumRec);
      albums.push(albumRec);
    }

    const track = {
      id: fileId,
      name: p.title,
      artist: p.artist || mainArtist,
      artistId: artistRec.id,
      albumId: albumRec.id,
      albumName: albumName,
      duration: p.duration,
      audioUrl: "",
      fileId,
      cover: albumRec.cover || "",
    };
    albumRec.tracks.push(track);
    existingFileIds.add(fileId);
    added++;

    // 复制音频到正式目录
    try {
      fs.copyFileSync(p.abs, path.join(AUDIO_DIR, `${fileId}.bin`));
    } catch (e) {
      console.error("  复制音频失败:", p.file, e.message);
    }
  }

  // 组装 artists(带 albums 引用)
  const artists = [...artistsMap.values()].map((a) => ({ ...a, albums: albums.filter((al) => al.artistId === a.id) }));

  // 写入数据(合并后)
  fs.writeFileSync(DATA_FILE, JSON.stringify({ albums, artists, announcements: existing.announcements || [] }, null, 2));
  console.log("========================================");
  console.log(`扫描完成: 本次新增 ${added} 首, 专辑共 ${albums.length} 张, 歌曲共 ${parsed.length + existingFileIds.size - parsed.length} 首(去重后), 歌手 ${artists.length} 位`);
  console.log(`数据已写入: ${DATA_FILE}`);
  console.log("========================================");
}

main().catch((e) => {
  console.error("执行失败:", e);
  process.exit(1);
});
