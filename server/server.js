// AZMUSIC 数据后端 (端口 8004)
// 零依赖纯 Node HTTP 服务，JSON 文件持久化。
// 接口：
//   GET  /api/azmusic/data     返回全量数据 {albums, artists, announcements}
//   PUT  /api/azmusic/data     覆盖保存全量数据（管理端每次改动后同步）
//   DELETE /api/azmusic/data   清空数据（恢复出厂，管理端"重置"用）
//   POST /api/azmusic/play-count  歌曲播放量自增(body: {trackId})，热门榜单据此实时排序
//   PUT  /api/azmusic/audio/temp/:id   上传音频到临时文件夹(先落 temp)
//   GET  /api/azmusic/audio/temp/:id   读取临时音频(可选预览)
//   DELETE /api/azmusic/audio/temp/:id 删除临时音频(清理)
//   POST /api/azmusic/audio/commit     临时文件转移进入正式目录({ids:[...]},AI 整理后调用)
//   PUT  /api/azmusic/audio/:id   上传音频文件（请求体为二进制）
//   GET  /api/azmusic/audio/:id   下载音频文件（手机端/任意设备播放）
//   DELETE /api/azmusic/audio/:id 删除音频文件
//   GET  /api/azmusic/favorites/:userId   获取用户收藏(歌曲/专辑/歌手)
//   PUT  /api/azmusic/favorites/:userId   保存用户收藏(跨设备同步)
//   GET  /api/azmusic/playlists?public=1   公开歌单列表(按播放量倒序);?creatorId= 我的歌单
//   GET  /api/azmusic/playlists/:id        单个歌单详情
//   POST /api/azmusic/playlists            创建歌单(body: {creatorId, creatorName, name, description})
//   PUT  /api/azmusic/playlists/:id        更新歌单(body: name/description/isPublic/trackIds)
//   DELETE /api/azmusic/playlists/:id      删除歌单(仅创建者)
//   POST /api/azmusic/playlists/:id/play   播放量+1
//   POST /api/azmusic/playlists/:id/favorite  收藏/取消收藏(body: {userId, favorite: true|false})
//   GET  /api/azmusic/playlists/favorites/:userId  用户收藏的歌单列表
//   POST /api/azmusic/private-radio   私人漫游智能推荐(body: {userId?, scene?, limit?}) 召回+排序+场景过滤
//   POST /api/azmusic/ai/chat   AI 对话代理(body 透传 OpenAI 兼容格式,服务器端用阿里云 key 调用)
//   GET  /api/azmusic/search/netease?kw=&type=album|artist|song  网易云网页端搜索(专辑名/封面/歌手)
//   GET  /api/auth/oauth/login     OAuth 登录代理（用 azmusic client 向 AzappLogin 换 token）
//   GET  /health               健康检查
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 8004;
// 数据文件目录（可用环境变量覆盖）
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "azmusic-data.json");
// 用户收藏数据文件
const FAVORITES_FILE = path.join(DATA_DIR, "azmusic-favorites.json");
// 用户歌单数据文件(独立存储,避免被管理后台全量覆盖)
const PLAYLISTS_FILE = path.join(DATA_DIR, "azmusic-playlists.json");
// 音频文件目录
const AUDIO_DIR = path.join(DATA_DIR, "audio");
// 临时音频目录:上传先落临时,AI 整理后再 commit 转移进入正式目录
const TEMP_DIR = path.join(DATA_DIR, "audio-temp");
// 允许的前端来源（逗号分隔）
// 说明: https://localhost 是 Capacitor Android WebView(androidScheme=https)的页面来源,
// 后端必须放行,否则手机端跨源 fetch 会被浏览器拦截(有 UI 但数据加载失败)。
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || "http://192.168.101.69:3006,https://localhost")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
// AzappLogin 统一用户中心后端地址（8001）
const LOGIN_BACKEND = process.env.LOGIN_BACKEND || "http://127.0.0.1:8001";
// AzappLogin 对外可访问地址（头像等静态资源，浏览器需能访问）
const LOGIN_PUBLIC_BASE = process.env.LOGIN_PUBLIC_BASE || "https://azapplogin.azayu.top";
// AZMUSIC 在 AzappLogin 注册的 OAuth 客户端凭据
const AZMUSIC_CLIENT_ID = process.env.AZMUSIC_CLIENT_ID || "azmusic";
const AZMUSIC_CLIENT_SECRET =
  process.env.AZMUSIC_CLIENT_SECRET || "cs_29f3cc909a8581f0d253ff643054e6512fd2dc383e2935f3f8f52508d8c06aa0";
// 阿里云百炼 API Key(服务器后台直接调用,不暴露给浏览器;可用环境变量覆盖)
const ALIYUN_API_KEY =
  process.env.ALIYUN_API_KEY || "sk-ws-H.ERYIRPY.LWDi.MEQCIHvSm40LTOGmAqdB9l_avnJgkAXZFKgXzEVYC-CON27AAiBXkCXd8pvx0koW1sUhR9ZqpRbLNYn8P-bAfnK3Wv4fgg";
// 阿里云百炼 OpenAI 兼容模式地址(华北2北京)与默认模型
const ALIYUN_AI_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const ALIYUN_AI_MODEL = "deepseek-v4-flash-0731";
// 网易云音乐搜索接口(网页端捕获,带 UA/Referer 防拦截)
const NETEASE_SEARCH_URL = "https://music.163.com/api/search/get/web";

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return null;
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    return JSON.parse(raw);
  } catch (e) {
    console.error("[AZMUSIC] 读取数据失败:", e.message);
    return null;
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

/** 读取用户收藏数据:{ userId: {tracks:[], albums:[], artists:[]} } */
function readFavorites() {
  try {
    if (!fs.existsSync(FAVORITES_FILE)) return {};
    return JSON.parse(fs.readFileSync(FAVORITES_FILE, "utf8"));
  } catch (e) {
    console.error("[AZMUSIC] 读取收藏失败:", e.message);
    return {};
  }
}

function writeFavorites(map) {
  fs.writeFileSync(FAVORITES_FILE, JSON.stringify(map, null, 2), "utf8");
}

/** 读取歌单数据:{ playlists: [], favorites: { userId: [playlistId...] } } */
function readPlaylists() {
  try {
    if (!fs.existsSync(PLAYLISTS_FILE)) return { playlists: [], favorites: {} };
    const raw = fs.readFileSync(PLAYLISTS_FILE, "utf8");
    const data = JSON.parse(raw);
    return {
      playlists: Array.isArray(data.playlists) ? data.playlists : [],
      favorites: data.favorites && typeof data.favorites === "object" ? data.favorites : {},
    };
  } catch (e) {
    console.error("[AZMUSIC] 读取歌单失败:", e.message);
    return { playlists: [], favorites: {} };
  }
}

function writePlaylists(data) {
  fs.writeFileSync(PLAYLISTS_FILE, JSON.stringify(data, null, 2), "utf8");
}

function sendJson(res, status, body, origin) {
  if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "GET, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 50 * 1024 * 1024) {
        reject(new Error("请求体过大"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

/** 读取二进制请求体（用于音频上传，上限 200MB） */
function readBodyBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      chunks.push(chunk);
      size += chunk.length;
      if (size > 200 * 1024 * 1024) {
        reject(new Error("音频文件过大"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** 校验音频文件名，防止路径穿越 */
function safeAudioId(id) {
  if (!id) return null;
  const clean = String(id).replace(/[^a-zA-Z0-9_-]/g, "");
  return clean || null;
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const allowedOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : null;

  // CORS 预检
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin || ALLOWED_ORIGINS[0] || "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  // 健康检查
  if (req.method === "GET" && url.pathname === "/health") {
    return sendJson(res, 200, { ok: true, time: new Date().toISOString() }, allowedOrigin);
  }

  // OAuth 登录代理：前端带 code 访问，此端用 azmusic client 向 AzappLogin 换 token 并取用户信息
  if (req.method === "GET" && url.pathname === "/api/auth/oauth/login") {
    try {
      const code = url.searchParams.get("code");
      const clientId = url.searchParams.get("client_id") || AZMUSIC_CLIENT_ID;
      const redirectUri = url.searchParams.get("redirect_uri") || "";
      if (!code) {
        return sendJson(res, 400, { success: false, message: "缺少授权码" }, allowedOrigin);
      }
      // 1) 用授权码换 access_token
      const tokenRes = await fetch(`${LOGIN_BACKEND}/api/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          code,
          client_id: clientId,
          client_secret: AZMUSIC_CLIENT_SECRET,
          redirect_uri: redirectUri,
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        return sendJson(res, 502, { success: false, message: "Token 交换失败" }, allowedOrigin);
      }
      // 2) 用 token 获取用户信息(userinfo 直接返回用户对象,无 success 包装)
      const userRes = await fetch(`${LOGIN_BACKEND}/api/oauth/userinfo`, {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userData = await userRes.json();
      if (!userData || !userData.id) {
        return sendJson(res, 502, { success: false, message: "获取用户信息失败" }, allowedOrigin);
      }
      const user = userData;
      return sendJson(
        res,
        200,
        {
          success: true,
          data: {
            user: {
              id: user.id,
              uid: String(user.id),
              nickname: user.nickname || "用户",
              avatar: user.avatar_url ? `${LOGIN_PUBLIC_BASE}${user.avatar_url.startsWith("/") ? user.avatar_url : "/" + user.avatar_url}` : "",
              tags: [],
              isMember: false,
              favorites: { tracks: [], albums: [], artists: [] },
            },
            token: tokenData.access_token,
            refreshToken: tokenData.refresh_token || null,
          },
        },
        allowedOrigin,
      );
    } catch (e) {
      console.error("[AZMUSIC] OAuth 登录代理错误:", e.message);
      return sendJson(res, 500, { success: false, message: "OAuth 登录失败" }, allowedOrigin);
    }
  }

  // 数据接口
  if (url.pathname === "/api/azmusic/data") {
    try {
      if (req.method === "GET") {
        const data = readData();
        if (!data) {
          // 尚无数据：返回 404，前端据此回退到内置 mock 并初始化
          return sendJson(res, 404, { error: "暂无数据" }, allowedOrigin);
        }
        return sendJson(res, 200, { data }, allowedOrigin);
      }

      if (req.method === "PUT") {
        const raw = await readBody(req);
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (e) {
          return sendJson(res, 400, { error: "JSON 格式错误" }, allowedOrigin);
        }
        if (!parsed || typeof parsed !== "object") {
          return sendJson(res, 400, { error: "数据格式错误" }, allowedOrigin);
        }
        writeData({
          albums: Array.isArray(parsed.albums) ? parsed.albums : [],
          artists: Array.isArray(parsed.artists) ? parsed.artists : [],
          announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
        });
        return sendJson(res, 200, { ok: true, saved_at: new Date().toISOString() }, allowedOrigin);
      }

      if (req.method === "DELETE") {
        try {
          if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);
        } catch (e) {
          /* ignore */
        }
        return sendJson(res, 200, { ok: true }, allowedOrigin);
      }
    } catch (e) {
      console.error("[AZMUSIC] 接口错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // 播放量自增接口: POST /api/azmusic/play-count  body: {trackId}
  // 热门歌曲榜单据此实时排序(播放一次自增一次并持久化)
  if (req.method === "POST" && url.pathname === "/api/azmusic/play-count") {
    try {
      const raw = await readBody(req);
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        return sendJson(res, 400, { error: "JSON 格式错误" }, allowedOrigin);
      }
      const trackId = String(parsed?.trackId || "").trim();
      if (!trackId) {
        return sendJson(res, 400, { error: "缺少 trackId" }, allowedOrigin);
      }
      const data = readData();
      if (!data) {
        return sendJson(res, 404, { error: "暂无数据" }, allowedOrigin);
      }
      // 在全部专辑中查找歌曲并自增播放量
      let found = false;
      let playCount = 0;
      for (const album of Array.isArray(data.albums) ? data.albums : []) {
        if (!Array.isArray(album.tracks)) continue;
        for (const track of album.tracks) {
          if (track && track.id === trackId) {
            track.playCount = (Number(track.playCount) || 0) + 1;
            playCount = track.playCount;
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (!found) {
        return sendJson(res, 404, { error: "歌曲不存在" }, allowedOrigin);
      }
      writeData(data);
      return sendJson(res, 200, { ok: true, trackId, playCount }, allowedOrigin);
    } catch (e) {
      console.error("[AZMUSIC] 播放量自增错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // AI 对话代理: POST /api/azmusic/ai/chat
  // 前端把 OpenAI 兼容请求体透传过来,服务器端用阿里云百炼 key 调用,key 不暴露给浏览器
  if (req.method === "POST" && url.pathname === "/api/azmusic/ai/chat") {
    try {
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw);
      } catch (e) {
        return sendJson(res, 400, { error: "JSON 格式错误" }, allowedOrigin);
      }
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      if (messages.length === 0) {
        return sendJson(res, 400, { error: "缺少 messages" }, allowedOrigin);
      }
      // 透传可选参数,统一覆盖模型为阿里云默认模型
      const payload = {
        model: body.model || ALIYUN_AI_MODEL,
        messages,
        temperature: typeof body.temperature === "number" ? body.temperature : undefined,
        max_tokens: typeof body.max_tokens === "number" ? body.max_tokens : undefined,
        response_format: body.response_format || undefined,
      };
      const aiRes = await fetch(ALIYUN_AI_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ALIYUN_API_KEY}`,
        },
        body: JSON.stringify(payload),
      });
      const aiData = await aiRes.json();
      if (!aiRes.ok) {
        console.error("[AZMUSIC] AI 调用失败:", aiData?.error?.message || JSON.stringify(aiData).slice(0, 300));
        return sendJson(res, 502, { ok: false, error: "AI 服务调用失败" }, allowedOrigin);
      }
      return sendJson(res, 200, aiData, allowedOrigin);
    } catch (e) {
      console.error("[AZMUSIC] AI 代理错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // 网易云网页端搜索代理: GET /api/azmusic/search/netease?kw=xxx&type=album|artist|song
  // 用于专辑/歌手整理时联网补全专辑名、封面图、歌手名(杜绝"未知专辑/未知歌手")
  if (req.method === "GET" && url.pathname === "/api/azmusic/search/netease") {
    try {
      const kw = String(url.searchParams.get("kw") || "").trim();
      const type = String(url.searchParams.get("type") || "album");
      if (!kw) {
        return sendJson(res, 400, { error: "缺少 kw" }, allowedOrigin);
      }
      // 网易云搜索类型: 1=单曲 10=专辑 100=歌手
      const typeMap = { song: 1, album: 10, artist: 100 };
      const ntype = typeMap[type] || 10;
      const searchRes = await fetch(
        `${NETEASE_SEARCH_URL}?s=${encodeURIComponent(kw)}&type=${ntype}&limit=5&offset=0`,
        {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
            Referer: "https://music.163.com/",
            "Accept-Language": "zh-CN,zh;q=0.9",
            Cookie: "os=pc; appver=8.9.70",
          },
        },
      );
      const searchData = await searchRes.json();
      const result = searchData?.result || {};
      let results = [];
      if (type === "album") {
        results = (result.albums || []).map((a) => ({
          name: a.name || "",
          artist: a.artist?.name || "",
          cover: a.picUrl ? `${a.picUrl}?param=600y600` : "",
          releaseDate: (a.publishTime ? new Date(a.publishTime).toISOString().slice(0, 10) : "") || "",
        }));
      } else if (type === "artist") {
        results = (result.artists || []).map((ar) => ({
          name: ar.name || "",
          cover: ar.picUrl ? `${ar.picUrl}?param=600y600` : "",
        }));
      } else {
        results = (result.songs || []).map((s) => ({
          name: s.name || "",
          artist: (s.artists || []).map((x) => x.name).join(" / "),
          album: s.album?.name || "",
          cover: s.album?.picUrl ? `${s.album.picUrl}?param=600y600` : "",
        }));
      }
      return sendJson(res, 200, { ok: true, type, results }, allowedOrigin);
    } catch (e) {
      console.error("[AZMUSIC] 网易云搜索代理错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // ===== 用户歌单接口 =====
  // GET /api/azmusic/playlists/favorites/:userId  用户收藏的歌单列表(放前面避免被 :id 匹配)
  const plFavMatch = url.pathname.match(/^\/api\/azmusic\/playlists\/favorites\/([^/]+)$/);
  if (plFavMatch && req.method === "GET") {
    const userId = safeAudioId(plFavMatch[1]);
    const data = readPlaylists();
    const favIds = userId ? data.favorites[userId] || [] : [];
    const list = data.playlists.filter((p) => favIds.includes(p.id));
    return sendJson(res, 200, { ok: true, playlists: list }, allowedOrigin);
  }

  // GET /api/azmusic/playlists?public=1 | ?creatorId=xxx
  if (req.method === "GET" && url.pathname === "/api/azmusic/playlists") {
    const { playlists } = readPlaylists();
    const wantPublic = url.searchParams.get("public") === "1";
    const creatorId = url.searchParams.get("creatorId") || "";
    let list = playlists;
    if (wantPublic) {
      // 公开歌单按播放量倒序(播放量较多的优先展示)
      list = playlists
        .filter((p) => p.isPublic)
        .sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
    } else if (creatorId) {
      list = playlists.filter((p) => p.creatorId === creatorId);
    }
    return sendJson(res, 200, { ok: true, playlists: list }, allowedOrigin);
  }

  // POST /api/azmusic/playlists  创建歌单
  if (req.method === "POST" && url.pathname === "/api/azmusic/playlists") {
    try {
      const raw = await readBody(req);
      const body = JSON.parse(raw);
      const name = String(body?.name || "").trim();
      const creatorId = String(body?.creatorId || "").trim();
      if (!name || !creatorId) {
        return sendJson(res, 400, { error: "缺少歌单名称或创建者" }, allowedOrigin);
      }
      const data = readPlaylists();
      const now = new Date().toISOString();
      const playlist = {
        id: `pl-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        name,
        description: String(body?.description || "").trim(),
        cover: String(body?.cover || ""),
        creatorId,
        creatorName: String(body?.creatorName || "").trim(),
        isPublic: !!body?.isPublic,
        trackIds: Array.isArray(body?.trackIds) ? body.trackIds : [],
        playCount: 0,
        favoriteCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      data.playlists.push(playlist);
      writePlaylists(data);
      return sendJson(res, 200, { ok: true, playlist }, allowedOrigin);
    } catch (e) {
      console.error("[AZMUSIC] 创建歌单错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // POST /api/azmusic/playlists/:id/play  播放量+1
  const plPlayMatch = url.pathname.match(/^\/api\/azmusic\/playlists\/([^/]+)\/play$/);
  if (plPlayMatch && req.method === "POST") {
    const plId = safeAudioId(plPlayMatch[1]);
    const data = readPlaylists();
    const pl = data.playlists.find((p) => p.id === plId);
    if (!pl) return sendJson(res, 404, { error: "歌单不存在" }, allowedOrigin);
    pl.playCount = (Number(pl.playCount) || 0) + 1;
    writePlaylists(data);
    return sendJson(res, 200, { ok: true, playCount: pl.playCount }, allowedOrigin);
  }

  // POST /api/azmusic/playlists/:id/favorite  收藏/取消收藏 {userId, favorite}
  const plFavActMatch = url.pathname.match(/^\/api\/azmusic\/playlists\/([^/]+)\/favorite$/);
  if (plFavActMatch && req.method === "POST") {
    try {
      const plId = safeAudioId(plFavActMatch[1]);
      const raw = await readBody(req);
      const body = JSON.parse(raw);
      const userId = String(body?.userId || "").trim();
      const favorite = !!body?.favorite;
      if (!userId) return sendJson(res, 400, { error: "缺少 userId" }, allowedOrigin);
      const data = readPlaylists();
      const pl = data.playlists.find((p) => p.id === plId);
      if (!pl) return sendJson(res, 404, { error: "歌单不存在" }, allowedOrigin);
      const favList = data.favorites[userId] || [];
      const idx = favList.indexOf(plId);
      if (favorite && idx === -1) favList.push(plId);
      if (!favorite && idx !== -1) favList.splice(idx, 1);
      data.favorites[userId] = favList;
      pl.favoriteCount = Math.max(0, (Number(pl.favoriteCount) || 0) + (favorite ? 1 : -1));
      writePlaylists(data);
      return sendJson(res, 200, { ok: true, favorited: favorite, favoriteCount: pl.favoriteCount }, allowedOrigin);
    } catch (e) {
      console.error("[AZMUSIC] 收藏歌单错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // GET/PUT/DELETE /api/azmusic/playlists/:id
  const plMatch = url.pathname.match(/^\/api\/azmusic\/playlists\/([^/]+)$/);
  if (plMatch) {
    const plId = safeAudioId(plMatch[1]);
    const data = readPlaylists();
    const pl = data.playlists.find((p) => p.id === plId);
    if (!pl) return sendJson(res, 404, { error: "歌单不存在" }, allowedOrigin);

    if (req.method === "GET") {
      return sendJson(res, 200, { ok: true, playlist: pl }, allowedOrigin);
    }

    if (req.method === "PUT") {
      try {
        const raw = await readBody(req);
        const body = JSON.parse(raw);
        if (body.name !== undefined) pl.name = String(body.name).trim() || pl.name;
        if (body.description !== undefined) pl.description = String(body.description).trim();
        if (body.cover !== undefined) pl.cover = String(body.cover);
        if (body.isPublic !== undefined) pl.isPublic = !!body.isPublic;
        if (Array.isArray(body.trackIds)) pl.trackIds = body.trackIds;
        pl.updatedAt = new Date().toISOString();
        writePlaylists(data);
        return sendJson(res, 200, { ok: true, playlist: pl }, allowedOrigin);
      } catch (e) {
        console.error("[AZMUSIC] 更新歌单错误:", e.message);
        return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
      }
    }

    if (req.method === "DELETE") {
      data.playlists = data.playlists.filter((p) => p.id !== plId);
      // 同时从所有用户收藏中移除
      for (const uid of Object.keys(data.favorites)) {
        data.favorites[uid] = (data.favorites[uid] || []).filter((id) => id !== plId);
      }
      writePlaylists(data);
      return sendJson(res, 200, { ok: true }, allowedOrigin);
    }
  }

  // ===== 私人漫游智能推荐: POST /api/azmusic/private-radio =====
  // body: { userId?, scene?(sport|sleep|rain|default), limit? }
  // 简化版"召回+排序": 用户收藏(歌曲/专辑/歌手)圈定候选 → 同专辑/同歌手/同分类扩展(ItemCF+内容) → 播放量加权排序 → 场景过滤
  if (req.method === "POST" && url.pathname === "/api/azmusic/private-radio") {
    try {
      const raw = await readBody(req);
      let body = {};
      try {
        body = JSON.parse(raw);
      } catch (e) {
        /* 空 body 视为默认参数 */
      }
      const userId = String(body?.userId || "").trim();
      const scene = String(body?.scene || "default").trim();
      const limit = Math.min(Math.max(Number(body?.limit) || 30, 5), 100);

      // 场景 -> 分类白名单(空=不限)
      const SCENE_CATS = {
        sport: ["电子", "摇滚", "嘻哈说唱", "欧美", "日韩"],
        sleep: ["纯音乐", "古典", "民谣", "其他"],
        rain: ["民谣", "古风", "纯音乐", "华语流行", "粤语"],
      };
      const sceneCats = SCENE_CATS[scene] || null;

      const data = readData();
      if (!data) return sendJson(res, 404, { error: "暂无数据" }, allowedOrigin);

      // 用户收藏
      let fav = { tracks: [], albums: [], artists: [] };
      if (userId) {
        const all = readFavorites();
        fav = all[userId] || { tracks: [], albums: [], artists: [] };
      }
      const favTrackIds = new Set(Array.isArray(fav.tracks) ? fav.tracks : []);
      const favAlbumIds = new Set(Array.isArray(fav.albums) ? fav.albums : []);
      const favArtistIds = new Set(Array.isArray(fav.artists) ? fav.artists : []);

      // 1) 构建候选池: 已发布专辑的歌曲 + 记录专辑信息(分类/歌手/热度/播放量/上传时间)
      const now = Date.now();
      const pool = [];
      for (const album of Array.isArray(data.albums) ? data.albums : []) {
        if (album.isPublished === false) continue;
        if (!Array.isArray(album.tracks)) continue;
        // 新歌权重: 上传时间越近分数越高(30 天内线性衰减,超过 30 天归零)
        const createdAt = album.createdAt ? new Date(album.createdAt).getTime() : 0;
        const days = createdAt ? (now - createdAt) / 86400000 : 999;
        const newBoost = days >= 0 && days <= 30 ? Math.max(0, 30 - days) : 0;
        for (const t of album.tracks) {
          if (!t || !t.id) continue;
          pool.push({
            id: t.id,
            name: t.name,
            artist: t.artist,
            artistId: t.artistId,
            albumId: album.id,
            albumName: album.name,
            cover: album.cover || t.cover || "",
            duration: t.duration || 0,
            category: album.category || "",
            popularity: album.popularity || 0,
            playCount: t.playCount || 0,
            audioUrl: t.audioUrl || "",
            fileId: t.fileId || "",
            newBoost,
          });
        }
      }

      // 2) 打分: 新歌优先 + 上传热度(播放量) + 召回权重
      const score = new Map(); // trackId -> 分数
      const boost = (t, w) => score.set(t.id, (score.get(t.id) || 0) + w);
      for (const t of pool) {
        let s = 0;
        // 基础: 播放量(重要,上传热度) + 专辑热度(次要)
        s += Math.log1p(t.playCount) * 2 + Math.log1p(t.popularity) * 0.5;
        // 新歌优先: 管理员最近上传的歌曲加权重(30 天内,越新越高)
        s += t.newBoost * 3;
        // 召回权重
        if (favTrackIds.has(t.id)) s += 100; // 用户收藏过的歌(直给高分,保持用户口味)
        if (favAlbumIds.has(t.albumId)) s += 50; // 收藏专辑里的歌
        if (favArtistIds.has(t.artistId)) s += 40; // 收藏歌手的歌
        // 同专辑扩展(ItemCF 近似: 收藏歌所在专辑的其他歌)
        // 同歌手/同分类扩展在下方统一遍历
        score.set(t.id, s);
      }
      // 内容扩展: 收藏歌曲的同歌手/同分类歌曲加权(ItemCF + 内容)
      for (const t of pool) {
        const favMatch = favTrackIds.has(t.id);
        if (favMatch) {
          for (const other of pool) {
            if (other.id === t.id) continue;
            if (other.artistId === t.artistId) boost(other, 12);
            if (other.category && other.category === t.category) boost(other, 6);
          }
        }
      }

      // 3) 场景过滤 + 排序
      let candidates = pool
        .filter((t) => {
          if (favTrackIds.has(t.id)) return true; // 收藏歌不受场景限制
          if (sceneCats) return sceneCats.includes(t.category); // 场景分类过滤
          return true;
        })
        .map((t) => ({ ...t, score: score.get(t.id) || 0 }))
        .sort((a, b) => b.score - a.score);

      // 4) 取 Top-N(避免连续同专辑,间隔插入)
      const picked = [];
      const pickedAlbumCount = new Map();
      for (const t of candidates) {
        if (picked.length >= limit) break;
        const albumCount = pickedAlbumCount.get(t.albumId) || 0;
        if (albumCount >= 2) continue; // 同一专辑最多 2 首,保证多样性
        picked.push(t);
        pickedAlbumCount.set(t.albumId, albumCount + 1);
      }
      if (picked.length < limit && picked.length < candidates.length) {
        // 兜底: 多样性不足时补满
        for (const t of candidates) {
          if (picked.length >= limit) break;
          if (!picked.some((p) => p.id === t.id)) picked.push(t);
        }
      }

      return sendJson(
        res,
        200,
        {
          ok: true,
          scene,
          tracks: picked.map((t) => ({
            id: t.id,
            name: t.name,
            artist: t.artist,
            artistId: t.artistId,
            albumId: t.albumId,
            albumName: t.albumName,
            cover: t.cover,
            duration: t.duration,
            playCount: t.playCount,
            audioUrl: t.audioUrl || "",
            fileId: t.fileId || "",
            score: Math.round(t.score * 10) / 10,
          })),
        },
        allowedOrigin,
      );
    } catch (e) {
      console.error("[AZMUSIC] 私人漫游推荐错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // 用户收藏接口: GET 获取 / PUT 保存(跨设备同步, 按 userId 存储)
  const favMatch = url.pathname.match(/^\/api\/azmusic\/favorites\/([^/]+)$/);
  if (favMatch) {
    const userId = safeAudioId(favMatch[1]);
    if (!userId) {
      return sendJson(res, 400, { error: "用户 ID 无效" }, allowedOrigin);
    }
    try {
      if (req.method === "GET") {
        const all = readFavorites();
        const fav = all[userId] || { tracks: [], albums: [], artists: [] };
        return sendJson(res, 200, { ok: true, favorites: fav }, allowedOrigin);
      }
      if (req.method === "PUT") {
        const raw = await readBody(req);
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (e) {
          return sendJson(res, 400, { error: "JSON 格式错误" }, allowedOrigin);
        }
        const all = readFavorites();
        all[userId] = {
          tracks: Array.isArray(parsed?.tracks) ? parsed.tracks : [],
          albums: Array.isArray(parsed?.albums) ? parsed.albums : [],
          artists: Array.isArray(parsed?.artists) ? parsed.artists : [],
        };
        writeFavorites(all);
        return sendJson(res, 200, { ok: true, saved_at: new Date().toISOString() }, allowedOrigin);
      }
    } catch (e) {
      console.error("[AZMUSIC] 收藏接口错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // ===== 临时音频:上传先落 temp 目录,AI 整理后再 commit 转移正式 =====
  // PUT /api/azmusic/audio/temp/:id     上传到临时文件夹
  // GET /api/azmusic/audio/temp/:id     读取临时文件(可选预览)
  // DELETE /api/azmusic/audio/temp/:id  删除临时文件(清理)
  const tempMatch = url.pathname.match(/^\/api\/azmusic\/audio\/temp\/([^/]+)$/);
  if (tempMatch) {
    const audioId = safeAudioId(tempMatch[1]);
    if (!audioId) {
      return sendJson(res, 400, { error: "音频 ID 无效" }, allowedOrigin);
    }
    const tempPath = path.join(TEMP_DIR, `${audioId}.bin`);
    try {
      if (req.method === "PUT") {
        const buf = await readBodyBuffer(req);
        if (buf.length === 0) {
          return sendJson(res, 400, { error: "音频内容为空" }, allowedOrigin);
        }
        fs.writeFileSync(tempPath, buf);
        return sendJson(
          res,
          200,
          { ok: true, id: audioId, temp: true, size: buf.length, saved_at: new Date().toISOString() },
          allowedOrigin,
        );
      }
      if (req.method === "GET") {
        if (!fs.existsSync(tempPath)) {
          return sendJson(res, 404, { error: "临时音频不存在" }, allowedOrigin);
        }
        const stat = fs.statSync(tempPath);
        res.setHeader("Access-Control-Allow-Origin", allowedOrigin || ALLOWED_ORIGINS[0] || "*");
        res.setHeader("Content-Type", "audio/mpeg");
        res.writeHead(200, { "Content-Length": stat.size });
        fs.createReadStream(tempPath).pipe(res);
        return;
      }
      if (req.method === "DELETE") {
        try {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        } catch (e) {
          /* ignore */
        }
        return sendJson(res, 200, { ok: true, id: audioId, deleted: true }, allowedOrigin);
      }
    } catch (e) {
      console.error("[AZMUSIC] 临时音频接口错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // POST /api/azmusic/audio/commit  把临时文件转移进入正式目录(JSON body: {ids: [...]})
  if (req.method === "POST" && url.pathname === "/api/azmusic/audio/commit") {
    try {
      const raw = await readBody(req);
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        return sendJson(res, 400, { error: "JSON 格式错误" }, allowedOrigin);
      }
      const ids = Array.isArray(parsed?.ids) ? parsed.ids : [];
      if (ids.length === 0) {
        return sendJson(res, 400, { error: "缺少 ids" }, allowedOrigin);
      }
      const results = [];
      let moved = 0;
      for (const id of ids) {
        const safeId = safeAudioId(String(id));
        if (!safeId) continue;
        const tempPath = path.join(TEMP_DIR, `${safeId}.bin`);
        const finalPath = path.join(AUDIO_DIR, `${safeId}.bin`);
        if (!fs.existsSync(tempPath)) {
          results.push({ id: safeId, ok: false, reason: "temp_not_found" });
          continue;
        }
        try {
          fs.renameSync(tempPath, finalPath);
          results.push({ id: safeId, ok: true });
          moved++;
        } catch (e) {
          results.push({ id: safeId, ok: false, reason: "move_failed" });
        }
      }
      return sendJson(res, 200, { ok: true, moved, results }, allowedOrigin);
    } catch (e) {
      console.error("[AZMUSIC] commit 错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  // 音频文件接口: PUT 上传 / GET 下载 / DELETE 删除
  const audioMatch = url.pathname.match(/^\/api\/azmusic\/audio\/([^/]+)$/);
  if (audioMatch) {
    const audioId = safeAudioId(audioMatch[1]);
    if (!audioId) {
      return sendJson(res, 400, { error: "音频 ID 无效" }, allowedOrigin);
    }
    const audioPath = path.join(AUDIO_DIR, `${audioId}.bin`);

    try {
      if (req.method === "PUT") {
        const buf = await readBodyBuffer(req);
        if (buf.length === 0) {
          return sendJson(res, 400, { error: "音频内容为空" }, allowedOrigin);
        }
        fs.writeFileSync(audioPath, buf);
        return sendJson(
          res,
          200,
          { ok: true, id: audioId, size: buf.length, saved_at: new Date().toISOString() },
          allowedOrigin,
        );
      }

      if (req.method === "GET") {
        if (!fs.existsSync(audioPath)) {
          return sendJson(res, 404, { error: "音频不存在" }, allowedOrigin);
        }
        // 支持 Range 请求，便于移动端/浏览器流式播放
        const stat = fs.statSync(audioPath);
        const range = req.headers.range;
        res.setHeader("Access-Control-Allow-Origin", allowedOrigin || ALLOWED_ORIGINS[0] || "*");
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Content-Type", "audio/mpeg");
        if (range) {
          const m = /bytes=(\d+)-(\d*)/.exec(range);
          if (m) {
            const start = parseInt(m[1], 10);
            const end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
            if (start >= 0 && start < stat.size && end >= start) {
              res.writeHead(206, {
                "Content-Range": `bytes ${start}-${end}/${stat.size}`,
                "Content-Length": end - start + 1,
              });
              fs.createReadStream(audioPath, { start, end }).pipe(res);
              return;
            }
          }
        }
        res.writeHead(200, { "Content-Length": stat.size });
        fs.createReadStream(audioPath).pipe(res);
        return;
      }

      if (req.method === "DELETE") {
        try {
          if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
        } catch (e) {
          /* ignore */
        }
        return sendJson(res, 200, { ok: true }, allowedOrigin);
      }
    } catch (e) {
      console.error("[AZMUSIC] 音频接口错误:", e.message);
      return sendJson(res, 500, { error: "服务器内部错误" }, allowedOrigin);
    }
  }

  return sendJson(res, 404, { error: "接口不存在" }, allowedOrigin);
});

server.listen(PORT, () => {
  console.log("========================================");
  console.log("  AZMUSIC 数据后端已启动 (端口 " + PORT + ")");
  console.log("========================================");
  console.log("  数据文件: " + DATA_FILE);
  console.log("  CORS 允许: " + ALLOWED_ORIGINS.join(", "));
  console.log("  GET  /api/azmusic/data   读取全量数据");
  console.log("  PUT  /api/azmusic/data   保存全量数据");
  console.log("  DEL  /api/azmusic/data   清空数据");
  console.log("========================================");
});
