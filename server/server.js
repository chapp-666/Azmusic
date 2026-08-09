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
