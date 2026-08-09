/**
 * 本地音频文件存储(IndexedDB)
 * 导入的 mp3/flac 文件保存在浏览器 IndexedDB 中,播放时取回 Blob URL,
 * 与 public/assets/albums/ 下的静态文件方式互补。
 */

const DB_NAME = "azmusic-files";
const STORE_NAME = "files";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

/** 保存文件,key 通常取 track.id */
export async function saveFile(id: string, file: Blob): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(file, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** 读取文件 Blob */
export async function getFile(id: string): Promise<Blob | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve(request.result as Blob | undefined);
    request.onerror = () => reject(request.error);
  });
}

/** 获取可播放的 Blob URL(调用方需自行管理生命周期) */
export async function getBlobUrl(id: string): Promise<string | null> {
  const blob = await getFile(id);
  return blob ? URL.createObjectURL(blob) : null;
}

/** 删除文件 */
export async function deleteFile(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** 列出所有已存文件(仅 key 列表) */
export async function listFileIds(): Promise<string[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAllKeys();
    request.onsuccess = () => resolve(request.result as string[]);
    request.onerror = () => reject(request.error);
  });
}

// ========== 服务器音频同步(8004 数据后端) ==========
// 批量导入的音频同时上传到服务器,手机端/其他设备播放时从服务器拉取,
// 不再依赖本机 IndexedDB。

const AUDIO_API_BASE = import.meta.env.VITE_DATA_URL || "";

/** 上传音频到服务器临时文件夹(请求体为二进制),返回是否成功。AI 整理后需 commit 才进入正式目录 */
export async function uploadFileToServer(id: string, blob: Blob): Promise<boolean> {
  try {
    const res = await fetch(`${AUDIO_API_BASE}/api/azmusic/audio/temp/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: blob,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** 提交临时音频:AI 整理完成后把临时文件转移进入正式目录(之后才可播放) */
export async function commitAudioFiles(ids: string[]): Promise<{ moved: number; failed: number }> {
  if (ids.length === 0) return { moved: 0, failed: 0 };
  try {
    const res = await fetch(`${AUDIO_API_BASE}/api/azmusic/audio/commit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    if (!res.ok) return { moved: 0, failed: ids.length };
    const data = await res.json();
    const moved = data?.moved || 0;
    return { moved, failed: ids.length - moved };
  } catch {
    return { moved: 0, failed: ids.length };
  }
}

/** 从服务器获取音频 Blob;不存在/失败返回 undefined */
export async function getFileFromServer(id: string): Promise<Blob | undefined> {
  try {
    const res = await fetch(`${AUDIO_API_BASE}/api/azmusic/audio/${encodeURIComponent(id)}`);
    if (!res.ok) return undefined;
    return await res.blob();
  } catch {
    return undefined;
  }
}

/** 获取服务器音频流式播放 URL(浏览器按 Range 请求边下边播,不会一次性整首下载) */
export function getAudioServerUrl(id: string): string {
  return `${AUDIO_API_BASE}/api/azmusic/audio/${encodeURIComponent(id)}`;
}

/**
 * 获取可播放源:
 * 1) 本地 IndexedDB 有缓存 -> 直接用本地 Blob URL(秒开,不耗流量);
 * 2) 本地没有 -> 返回服务器流式 URL(浏览器按需缓冲,不一次性下载整首)。
 * 返回 null 表示本地与服务器都不可用。
 */
export async function getPlayableBlobUrl(id: string): Promise<string | null> {
  // 1) 本地 IndexedDB
  const local = await getFile(id);
  if (local) return URL.createObjectURL(local);
  // 2) 服务器流式播放(不下载整首)
  return getAudioServerUrl(id);
}
