/**
 * 音乐文件元数据解析 + DeepSeek AI 推断
 * - 标签解析: 使用 music-metadata-browser 读取 mp3/flac 等文件的 ID3 / VorbisComment 标签
 * - AI 推断: 标签缺失/解析失败时,将文件名交给 DeepSeek(deepseek-chat)推断歌名/歌手/专辑
 */

import { parseBlob } from "music-metadata-browser";

export const DEEPSEEK_API_URL = "https://api.deepseek.com/chat/completions";
export const DEEPSEEK_MODEL = "deepseek-chat";

/** DeepSeek API Key 在 localStorage 中的存储键 */
export const LS_DEEPSEEK_KEY = "azmusic_deepseek_key";

export interface ParsedMusicInfo {
  title: string;
  artist: string;
  album: string;
  duration: number; // 秒
}

export interface AiInference {
  title: string;
  artist: string;
  album: string;
}

const AUDIO_EXT = /\.(mp3|flac|m4a|ogg|wav|aac|wma)$/i;

/**
 * 拆分多歌手字段:按英文分隔符拆开(如 "A / B"、"A & B"、"A feat. B"、"A, B")。
 * 支持逗号(英文/中文)、斜杠、连接符等;拆不出来的(如单个歌手)则原样返回。
 */
export function splitArtists(artistStr: string): string[] {
  const raw = (artistStr || "").trim();
  // 无歌手信息时返回空数组,由调用方决定跳过导入,杜绝"未知歌手"占位数据
  if (!raw) return [];
  const normalized = raw
    // feat. / ft. / featuring 统一视为分隔
    .replace(/\s*feat(?:uring)?\.?\s*/gi, " / ")
    .replace(/\s*ft\.?\s*/gi, " / ")
    // 英文连接符
    .replace(/\s*&\s*/g, " / ")
    .replace(/\s*×\s*/g, " / ")
    .replace(/\s*[·•]\s*/g, " / ")
    .replace(/\s+and\s+/gi, " / ")
    // 逗号(英文/中文)也视为分隔
    .replace(/\s*,\s*/g, " / ")
    .replace(/\s*，\s*/g, " / ");
  const parts = normalized
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);
  // 去重(同名歌手只保留一个)
  const seen = new Set<string>();
  const unique = parts.filter((p) => {
    if (seen.has(p)) return false;
    seen.add(p);
    return true;
  });
  return unique.length > 0 ? unique : [raw];
}

function stripExtension(name: string): string {
  return name.replace(AUDIO_EXT, "").trim();
}

/**
 * 解析音频文件标签元数据。
 * 标签缺失或解析失败时返回 ok=false,title 等字段为空。
 */
export async function parseMusicFile(file: File): Promise<{ ok: boolean; info: ParsedMusicInfo }> {
  const fallback: ParsedMusicInfo = {
    title: "",
    artist: "",
    album: "",
    duration: 0,
  };
  try {
    const metadata = await parseBlob(file);
    const common = metadata.common || {};
    const duration = Math.round(metadata.format?.duration || 0);
    return {
      ok: true,
      info: {
        title: (common.title || "").trim(),
        artist: (common.albumartist || common.artist || "").trim(),
        album: (common.album || "").trim(),
        duration,
      },
    };
  } catch {
    return { ok: false, info: fallback };
  }
}

/**
 * 调用 DeepSeek 从文件名推断歌曲信息。
 * 返回 null 表示调用失败(无 key / 网络错误 / 解析失败)。
 */
export async function inferWithDeepSeek(fileName: string, apiKey: string): Promise<AiInference | null> {
  const cleanName = stripExtension(fileName) || fileName;
  try {
    const res = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: "system",
            content:
              "你是音乐信息识别助手。根据用户提供的音频文件名推断歌曲信息,只返回 JSON,格式为 {\"title\":\"歌名\",\"artist\":\"歌手\",\"album\":\"专辑名\"}。无法推断的字段返回空字符串,不要编造确定信息之外的专辑名。",
          },
          { role: "user", content: `音频文件名: ${cleanName}` },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 200,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    return {
      title: String(parsed.title || "").trim(),
      artist: String(parsed.artist || "").trim(),
      album: String(parsed.album || "").trim(),
    };
  } catch {
    return null;
  }
}

/** 读取已保存的 DeepSeek API Key */
export function getDeepSeekKey(): string {
  try {
    return localStorage.getItem(LS_DEEPSEEK_KEY) || "";
  } catch {
    return "";
  }
}

/** 保存 DeepSeek API Key */
export function saveDeepSeekKey(key: string): void {
  try {
    if (key.trim()) {
      localStorage.setItem(LS_DEEPSEEK_KEY, key.trim());
    } else {
      localStorage.removeItem(LS_DEEPSEEK_KEY);
    }
  } catch {
    // ignore
  }
}

// ========== 联网搜索专辑信息 (iTunes Search API) ==========

export interface AlbumSearchInfo {
  name: string;          // 专辑名
  artist: string;        // 歌手
  coverUrl: string;      // 封面图 URL(600x600)
  releaseDate: string;   // 发行日期 YYYY-MM-DD
  genre?: string;        // 风格
  trackCount?: number;   // 曲目数
}

/**
 * 通过 iTunes Search API 联网搜索专辑信息(免费、无需 Key、支持 CORS)。
 * 优先按"专辑名 歌手"搜索专辑;搜不到时回退按"歌手"搜索其最新专辑。
 * 返回 null 表示搜索失败或没有结果。
 */
export async function searchAlbumInfo(
  albumName: string,
  artistName: string,
): Promise<AlbumSearchInfo | null> {
  const terms = [albumName.trim(), artistName.trim()].filter(Boolean).join(" ");
  if (!terms) return null;
  try {
    // 1) 优先按专辑名+歌手搜专辑
    let results = await searchItunes(terms, "album");
    // 2) 回退:仅按歌手搜专辑
    if ((!results || results.length === 0) && artistName.trim()) {
      results = await searchItunes(artistName.trim(), "album");
    }
    if (!results || results.length === 0) return null;
    const hit = results[0];
    // artworkUrl100 -> 600x600 高清封面
    const coverUrl = (hit.artworkUrl100 || "").replace("100x100", "600x600");
    return {
      name: hit.collectionName || albumName.trim() || "",
      artist: hit.artistName || artistName.trim() || "",
      coverUrl,
      releaseDate: (hit.releaseDate || "").slice(0, 10),
      genre: hit.primaryGenreName || undefined,
      trackCount: hit.trackCount || undefined,
    };
  } catch {
    return null;
  }
}

/** 按歌曲信息搜索,推测其所属专辑(用于批量导入时补全专辑名) */
export async function searchAlbumByTrack(
  title: string,
  artist: string,
): Promise<AlbumSearchInfo | null> {
  const terms = [title.trim(), artist.trim()].filter(Boolean).join(" ");
  if (!terms) return null;
  try {
    const results = await searchItunes(terms, "song");
    if (!results || results.length === 0) return null;
    const hit = results[0];
    const coverUrl = (hit.artworkUrl100 || "").replace("100x100", "600x600");
    return {
      name: hit.collectionName || "",
      artist: hit.artistName || artist.trim() || "",
      coverUrl,
      releaseDate: (hit.releaseDate || "").slice(0, 10),
      genre: hit.primaryGenreName || undefined,
      trackCount: hit.trackCount || undefined,
    };
  } catch {
    return null;
  }
}

async function searchItunes(term: string, entity: "album" | "song"): Promise<any[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    term,
  )}&media=music&entity=${entity}&limit=5&country=CN`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

/**
 * 调用 DeepSeek 为专辑生成简介文案。
 * 传入专辑名与歌手名,返回一段 2-3 句的中文简介;失败返回空字符串。
 */
export async function generateAlbumDescription(
  albumName: string,
  artistName: string,
  apiKey: string,
): Promise<string> {
  if (!albumName.trim() || !apiKey) return "";
  try {
    const res = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: "system",
            content:
              "你是音乐编辑。根据给定的专辑名和歌手,写一段 2-3 句的中文专辑简介,介绍这张专辑的风格与背景。只返回简介文本,不要加引号、标题或多余内容。不确定的信息不要编造细节。",
          },
          { role: "user", content: `专辑: ${albumName}\n歌手: ${artistName}` },
        ],
        temperature: 0.7,
        max_tokens: 300,
      }),
    });
    if (!res.ok) return "";
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return content ? String(content).trim() : "";
  } catch {
    return "";
  }
}

/**
 * 调用 DeepSeek 为歌手生成简介文案。
 * 传入歌手名,返回一段 2-3 句的中文歌手介绍;失败返回空字符串。
 */
export async function generateArtistBio(artistName: string, apiKey: string): Promise<string> {
  if (!artistName.trim() || !apiKey) return "";
  try {
    const res = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: "system",
            content:
              "你是音乐编辑。根据给定的歌手名,写一段 2-3 句的中文歌手介绍,介绍其音乐风格与代表作品。只返回简介文本,不要加引号、标题或多余内容。不确定的信息不要编造细节。",
          },
          { role: "user", content: `歌手: ${artistName}` },
        ],
        temperature: 0.7,
        max_tokens: 300,
      }),
    });
    if (!res.ok) return "";
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return content ? String(content).trim() : "";
  } catch {
    return "";
  }
}

/** AI 生成的轮播标题(按风格分组,每种风格 2 条) */
export interface AnnouncementTitles {
  healing: string[]; // 治愈
  emo: string[];     // emo
  lazy: string[];    // 慵懒
  passion: string[]; // 热血
}

const TITLE_STYLE_RULES = [
  "标题长度:纯文字控制在 4~8 个字,极致精简,适配轮播大图展示,不冗长。",
  "风格对标:网易云音乐首页轮播文案调性,氛围感拉满,文艺克制,不矫情。",
  "核心要求:标题不需要罗列歌名歌手,只用一句话凝练整个歌单整体情绪、内核意境、听歌场景。",
  "产出格式:一次生成 8 条标题,分为治愈、emo、慵懒、热血四种风格各 2 条。",
  "禁止:网络烂梗、超长句子、直白大白话,偏向含蓄氛围感文案。",
].join("\n");

/**
 * 调用 DeepSeek 为轮播(公告)生成 AI 标题。
 * 传入专辑/歌单的曲风、情绪、场景描述,按规则一次生成 8 条(4 风格各 2 条)。
 * 返回分组标题;失败时返回 null。
 */
export async function generateAnnouncementTitles(
  context: string,
  apiKey: string,
): Promise<AnnouncementTitles | null> {
  if (!context.trim() || !apiKey) return null;
  try {
    const res = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: "system",
            content:
              "你是音乐平台资深文案编辑,负责为首页轮播 Banner 起标题。\n" +
              TITLE_STYLE_RULES +
              "\n只返回 JSON,格式为 {\"healing\":[\"标题1\",\"标题2\"],\"emo\":[\"标题1\",\"标题2\"],\"lazy\":[\"标题1\",\"标题2\"],\"passion\":[\"标题1\",\"标题2\"]}。每条标题 4~8 个字。",
          },
          { role: "user", content: `歌单信息:${context}` },
        ],
        response_format: { type: "json_object" },
        temperature: 0.9,
        max_tokens: 400,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    const clean = (arr: unknown): string[] =>
      Array.isArray(arr)
        ? arr.map((s) => String(s).trim()).filter(Boolean).slice(0, 2)
        : [];
    return {
      healing: clean(parsed.healing),
      emo: clean(parsed.emo),
      lazy: clean(parsed.lazy),
      passion: clean(parsed.passion),
    };
  } catch {
    return null;
  }
}

/** 预设分类列表（与 albumStore 的 CATEGORIES 保持一致） */
export const AI_CATEGORIES = [
  "华语流行",
  "欧美",
  "日韩",
  "粤语",
  "民谣",
  "摇滚",
  "电子",
  "嘻哈说唱",
  "古典",
  "纯音乐",
  "古风",
  "其他",
];

/**
 * 调用 DeepSeek 根据专辑/歌曲信息自动判断分类。
 * 传入专辑名、歌手、曲目名等上下文,返回预设分类之一;失败返回 null。
 */
export async function classifyAlbumWithAI(
  context: string,
  apiKey: string,
): Promise<string | null> {
  if (!context.trim() || !apiKey) return null;
  try {
    const res = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: "system",
            content:
              "你是音乐分类编辑。根据专辑/歌曲信息判断其曲风分类,只返回一个分类名,必须从以下列表中选取:" +
              AI_CATEGORIES.join("、") +
              "。只返回分类名本身,不要加引号、标点或解释。",
          },
          { role: "user", content: `音乐信息:\n${context}` },
        ],
        temperature: 0.2,
        max_tokens: 30,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    const cat = String(content).trim();
    return AI_CATEGORIES.includes(cat) ? cat : "其他";
  } catch {
    return null;
  }
}
