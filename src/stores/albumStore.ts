import { create } from "zustand";
import type { Album, Track, Artist, Announcement } from "@/types";
import { mockAlbums, mockArtists, mockAnnouncements } from "@/mocks";
import { splitArtists } from "@/utils/musicMetadata";

// 分类集合（导航分类页 + 后台分类设置共用）
export const CATEGORIES = [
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
] as const;

type SortBy = "releaseDate" | "popularity" | "createdAt";
type SortOrder = "asc" | "desc";

// 管理后台数据覆盖层(持久化到 localStorage,刷新后管理改动仍生效)
const LS_ADMIN = "azmusic_admin_data";

// AZMUSIC 数据后端地址（同源相对路径，走 azmusic.azayu.top 由前端服务代理到 8004）
const DATA_API_BASE = import.meta.env.VITE_DATA_URL || "";

/** 从服务器拉取全量数据；无数据/出错返回 null */
async function fetchBackendData(): Promise<AdminOverlay | null> {
  try {
    const res = await fetch(`${DATA_API_BASE}/api/azmusic/data`);
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data ?? null;
  } catch {
    return null;
  }
}

/** 将全量数据同步到服务器（异步，失败静默降级到本地存储） */
function saveToBackend(state: AdminOverlay) {
  try {
    // artists 中的 albums 是运行时组装字段，存储时剔除避免冗余
    const payload = {
      albums: state.albums,
      artists: state.artists.map((a) => ({
        id: a.id,
        name: a.name,
        avatar: a.avatar,
        bio: a.bio,
        fans: a.fans,
      })),
      announcements: state.announcements,
    };
    fetch(`${DATA_API_BASE}/api/azmusic/data`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

interface AdminOverlay {
  albums: Album[];
  artists: Artist[];
  announcements: Announcement[];
}

function loadOverlay(): AdminOverlay | null {
  try {
    const raw = localStorage.getItem(LS_ADMIN);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clone<T>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}

/**
 * 组装歌曲列表:每首歌的封面强制继承所属专辑封面。
 * 专辑封面(AI 整理/编辑)更新后,重新组装时歌曲封面自动跟随,保证"歌曲封面与专辑一致"。
 */
function buildTracks(albums: Album[]): Track[] {
  return albums.flatMap((album) =>
    album.tracks.map((t) => ({ ...t, cover: album.cover || t.cover || "" })),
  );
}

/**
 * 同步专辑内歌曲封面:每首歌 cover 强制等于所属专辑 cover。
 * 页面(专辑详情/歌手页等)直接读取 album.tracks,因此需同时更新 albums 内的 tracks。
 */
function syncAlbumTracksCover(albums: Album[]): Album[] {
  return albums.map((album) => ({
    ...album,
    tracks: album.tracks.map((t) => ({ ...t, cover: album.cover || t.cover || "" })),
  }));
}

interface AlbumStore {
  albums: Album[];
  tracks: Track[];
  artists: Artist[];
  announcements: Announcement[];
  isLoading: boolean;

  initializeData: () => void;
  getAlbumById: (id: string) => Album | undefined;
  getArtistById: (id: string) => Artist | undefined;
  getTrackById: (id: string) => Track | undefined;
  sortAlbums: (by: SortBy, order: SortOrder) => Album[];
  searchTracks: (keyword: string) => Track[];
  searchAlbums: (keyword: string) => Album[];
  searchArtists: (keyword: string) => Artist[];
  getHotTracks: (limit?: number) => Track[];
  getNewAlbums: (limit?: number) => Album[];
  getTopAlbums: (limit?: number) => Album[];
  getAlbumsByCategory: (category: string, limit?: number) => Album[];
  getAllCategories: () => string[];
  incrementTrackPlayCount: (trackId: string) => void;

  // ===== 管理后台方法 =====
  addAlbum: (data: Album) => void;
  addArtist: (data: Artist) => void;
  updateAlbum: (id: string, patch: Partial<Album>) => void;
  updateTrackDuration: (trackId: string, duration: number) => void;
  deleteAlbum: (id: string) => void;
  togglePublish: (id: string) => void;
  addAnnouncement: (data: Omit<Announcement, "id">) => void;
  updateAnnouncement: (id: string, patch: Partial<Announcement>) => void;
  deleteAnnouncement: (id: string) => void;
  reorderAnnouncements: (id: string, direction: "up" | "down") => void;
  updateArtist: (id: string, patch: Partial<Artist>) => void;
  normalizeArtists: () => { merged: number; split: number; removed: number };
  resetData: () => void;
}

export const useAlbumStore = create<AlbumStore>((set, get) => {
  // 将当前数据保存到 localStorage 覆盖层 + 同步到服务器
  const saveOverlay = (state: { albums: Album[]; artists: Artist[]; announcements: Announcement[] }) => {
    try {
      localStorage.setItem(LS_ADMIN, JSON.stringify(state));
    } catch {
      // localStorage 不可用时静默降级(仅本次会话生效)
    }
    saveToBackend(state);
  };

  return {
    albums: [],
    tracks: [],
    artists: [],
    announcements: mockAnnouncements,
    isLoading: true,

    initializeData: async () => {
      const overlay = loadOverlay();
      // 注意：overlay 中的空数组(如用户删光全部专辑)也是有效状态，不能回退到 mock
      const baseAlbums = overlay?.albums != null ? overlay.albums : clone(mockAlbums);
      const baseArtists = overlay?.artists != null ? overlay.artists : clone(mockArtists);
      const baseAnnouncements =
        overlay?.announcements != null ? overlay.announcements : clone(mockAnnouncements);

      // 先以本地(localStorage/mock)渲染，避免白屏
      const localAlbums = syncAlbumTracksCover(baseAlbums);
      const localArtists: Artist[] = baseArtists.map((artist) => ({
        ...artist,
        albums: localAlbums.filter((album) => album.artistId === artist.id),
      }));

      set({
        albums: localAlbums,
        tracks: buildTracks(localAlbums),
        artists: localArtists,
        announcements: baseAnnouncements,
        isLoading: false,
      });

      // 从服务器拉取权威数据：有则覆盖本地，无则将本地数据初始化到服务器
      const remote = await fetchBackendData();
      if (remote) {
        const remoteAlbums = syncAlbumTracksCover(Array.isArray(remote.albums) ? remote.albums : []);
        const remoteArtistsRaw = Array.isArray(remote.artists) ? remote.artists : [];
        const remoteAnnouncements = Array.isArray(remote.announcements) ? remote.announcements : [];
        const remoteArtists: Artist[] = remoteArtistsRaw.map((artist) => ({
          ...artist,
          albums: remoteAlbums.filter((album) => album.artistId === artist.id),
        }));
        set({
          albums: remoteAlbums,
          tracks: buildTracks(remoteAlbums),
          artists: remoteArtists,
          announcements: remoteAnnouncements,
        });
        // 更新本地缓存
        try {
          localStorage.setItem(
            LS_ADMIN,
            JSON.stringify({ albums: remoteAlbums, artists: remoteArtists, announcements: remoteAnnouncements }),
          );
        } catch {
          /* ignore */
        }
      } else {
        // 服务器无数据：把当前状态(本地/mock)初始化到服务器
        saveToBackend({ albums: get().albums, artists: get().artists, announcements: get().announcements });
      }
    },

    getAlbumById: (id) => get().albums.find((album) => album.id === id && album.isPublished),

    getArtistById: (id) => get().artists.find((artist) => artist.id === id),

    getTrackById: (id) => get().tracks.find((track) => track.id === id),

    sortAlbums: (by, order) => {
      const { albums } = get();
      const sorted = [...albums].filter((album) => album.isPublished);
      sorted.sort((a, b) => {
        const av = a[by];
        const bv = b[by];
        if (typeof av === "number" && typeof bv === "number") {
          return order === "asc" ? av - bv : bv - av;
        }
        const cmp = String(av).localeCompare(String(bv));
        return order === "asc" ? cmp : -cmp;
      });
      return sorted;
    },

    searchTracks: (keyword) => {
      const kw = keyword.trim().toLowerCase();
      if (!kw) return [];
      const publishedIds = new Set(get().albums.filter((a) => a.isPublished).map((a) => a.id));
      return get().tracks.filter(
        (t) =>
          publishedIds.has(t.albumId) &&
          (t.name.toLowerCase().includes(kw) ||
            t.artist.toLowerCase().includes(kw) ||
            t.albumName.toLowerCase().includes(kw)),
      );
    },

    searchAlbums: (keyword) => {
      const kw = keyword.trim().toLowerCase();
      if (!kw) return [];
      return get().albums.filter(
        (a) =>
          a.isPublished &&
          (a.name.toLowerCase().includes(kw) || a.artist.toLowerCase().includes(kw)),
      );
    },

    searchArtists: (keyword) => {
      const kw = keyword.trim().toLowerCase();
      if (!kw) return [];
      return get().artists.filter((a) => a.name.toLowerCase().includes(kw));
    },

    // 热门歌曲:按站内播放量(playCount)倒序,无播放量按所属专辑热度兜底
    getHotTracks: (limit = 20) => {
      const { albums } = get();
      const ranked = [...albums]
        .filter((a) => a.isPublished)
        .flatMap((album) =>
          album.tracks.map((t) => ({
            ...t,
            playCount: t.playCount || 0,
            popularity: album.popularity || 0,
          })),
        )
        .sort(
          (a, b) =>
            (b.playCount || 0) - (a.playCount || 0) ||
            (b.popularity || 0) - (a.popularity || 0),
        );
      return ranked.slice(0, limit);
    },

    // 播放量本地自增(服务器上报成功后乐观更新,榜单实时刷新)
    incrementTrackPlayCount: (trackId) => {
      set((state) => {
        const bump = (t: Track) => (t.id === trackId ? { ...t, playCount: (t.playCount || 0) + 1 } : t);
        return {
          tracks: state.tracks.map(bump),
          albums: state.albums.map((album) => ({
            ...album,
            tracks: album.tracks.map(bump),
          })),
        };
      });
    },

    // 新专辑:按创建时间倒序
    getNewAlbums: (limit = 8) => {
      const { albums } = get();
      return [...albums]
        .filter((a) => a.isPublished)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },

    // 热门专辑:按热度倒序
    getTopAlbums: (limit = 8) => {
      const { albums } = get();
      return [...albums]
        .filter((a) => a.isPublished)
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, limit);
    },

    // 按分类取专辑(按热度倒序)
    getAlbumsByCategory: (category, limit) => {
      const { albums } = get();
      const list = [...albums]
        .filter((a) => a.isPublished && a.category === category)
        .sort((a, b) => b.popularity - a.popularity);
      return limit ? list.slice(0, limit) : list;
    },

    // 所有分类(含当前专辑实际用到的、未在预设里的分类)
    getAllCategories: () => {
      const { albums } = get();
      const used = new Set<string>();
      for (const a of albums) {
        if (a.category) used.add(a.category);
      }
      const all: string[] = [...CATEGORIES];
      for (const c of used) {
        if (!all.includes(c)) all.push(c);
      }
      return all;
    },

    // ===== 管理后台方法 =====
    addAlbum: (data) => {
      const albums = syncAlbumTracksCover([data, ...get().albums]);
      set({ albums, tracks: buildTracks(albums) });
      saveOverlay({ albums, artists: get().artists, announcements: get().announcements });
    },

    addArtist: (data) => {
      const artists = [...get().artists, data];
      set({ artists });
      saveOverlay({ albums: get().albums, artists, announcements: get().announcements });
    },

    updateAlbum: (id, patch) => {
      const albums = syncAlbumTracksCover(
        get().albums.map((album) =>
          album.id === id ? { ...album, ...patch } : album,
        ),
      );
      set({ albums, tracks: buildTracks(albums) });
      saveOverlay({ albums, artists: get().artists, announcements: get().announcements });
    },

    deleteAlbum: (id) => {
      const albums = syncAlbumTracksCover(get().albums.filter((album) => album.id !== id));
      set({ albums, tracks: buildTracks(albums) });
      saveOverlay({ albums, artists: get().artists, announcements: get().announcements });
    },

    // 播放拿到真实时长后写回歌曲并持久化(解决导入时长为 0 的问题)
    updateTrackDuration: (trackId, duration) => {
      const dur = Math.max(0, Math.round(duration || 0));
      if (!dur) return;
      let changed = false;
      const albums = get().albums.map((album) => {
        if (!album.tracks.some((t) => t.id === trackId && t.duration !== dur)) return album;
        changed = true;
        return {
          ...album,
          tracks: album.tracks.map((t) => (t.id === trackId ? { ...t, duration: dur } : t)),
        };
      });
      if (!changed) return;
      const synced = syncAlbumTracksCover(albums);
      set({ albums: synced, tracks: buildTracks(synced) });
      saveOverlay({ albums: synced, artists: get().artists, announcements: get().announcements });
    },

    togglePublish: (id) => {
      const albums = get().albums.map((album) =>
        album.id === id ? { ...album, isPublished: !album.isPublished } : album,
      );
      set({ albums });
      saveOverlay({ albums, artists: get().artists, announcements: get().announcements });
    },

    addAnnouncement: (data) => {
      const announcements = [{ ...data, id: `ann-${Date.now()}` }, ...get().announcements];
      set({ announcements });
      saveOverlay({ albums: get().albums, artists: get().artists, announcements });
    },

    updateAnnouncement: (id, patch) => {
      const announcements = get().announcements.map((ann) =>
        ann.id === id ? { ...ann, ...patch } : ann,
      );
      set({ announcements });
      saveOverlay({ albums: get().albums, artists: get().artists, announcements });
    },

    deleteAnnouncement: (id) => {
      const announcements = get().announcements.filter((ann) => ann.id !== id);
      set({ announcements });
      saveOverlay({ albums: get().albums, artists: get().artists, announcements });
    },

    reorderAnnouncements: (id, direction) => {
      const announcements = [...get().announcements];
      const idx = announcements.findIndex((ann) => ann.id === id);
      const target = direction === "up" ? idx - 1 : idx + 1;
      if (idx === -1 || target < 0 || target >= announcements.length) return;
      [announcements[idx], announcements[target]] = [announcements[target], announcements[idx]];
      set({ announcements });
      saveOverlay({ albums: get().albums, artists: get().artists, announcements });
    },

    updateArtist: (id, patch) => {
      const artists = get().artists.map((artist) =>
        artist.id === id ? { ...artist, ...patch } : artist,
      );
      set({ artists });
      saveOverlay({ albums: get().albums, artists, announcements: get().announcements });
    },

    /**
     * 歌手规范化:同名歌手合并为一个,带分隔符(如 "A / B")的歌手拆分成多个独立歌手,
     * 并同步更新所有专辑/歌曲的歌手关联(主歌手 = 拆分后第一位)。
     * 返回 { merged: 合并数, split: 拆分数 }。
     */
    normalizeArtists: () => {
      const { albums, artists, announcements } = get();

      // 1) 遍历现有歌手,按名字拆分 + 同名合并,建立"名字 -> 歌手"映射
      const nameMap = new Map<string, Artist>(); // 名字 -> 合并后的歌手
      const oldToNew = new Map<string, string>(); // 旧歌手 id -> 新主歌手 id
      let merged = 0;
      let split = 0;
      let seq = 0;

      for (const artist of artists) {
        const names = splitArtists(artist.name);
        // 无歌手名(占位/空)直接剔除,杜绝"未知歌手"类数据
        if (names.length === 0) continue;
        if (names.length > 1) split += names.length - 1;

        // 主歌手 = 拆分后第一位(专辑/歌曲归属)
        const primaryName = names[0];
        let primaryRec = nameMap.get(primaryName);
        if (!primaryRec) {
          primaryRec = {
            ...artist,
            name: primaryName,
            id: `artist-norm-${Date.now()}-${seq++}`,
            albums: [],
          };
          nameMap.set(primaryName, primaryRec);
        } else {
          // 同名合并:保留非空字段
          merged++;
          primaryRec = {
            ...primaryRec,
            avatar: primaryRec.avatar || artist.avatar,
            bio: primaryRec.bio || artist.bio,
            fans: Math.max(primaryRec.fans || 0, artist.fans || 0),
          };
          nameMap.set(primaryName, primaryRec);
        }
        oldToNew.set(artist.id, primaryRec.id);

        // 拆分出的其余歌手(独立建档)
        for (let i = 1; i < names.length; i++) {
          const n = names[i];
          if (!nameMap.has(n)) {
            nameMap.set(n, {
              id: `artist-norm-${Date.now()}-${seq++}`,
              name: n,
              avatar: "",
              bio: "",
              fans: 0,
              albums: [],
            });
          }
        }
      }

      const newArtists = [...nameMap.values()];

      // 2) 更新专辑/歌曲:artistId/artist 指向新主歌手
      const newAlbums = syncAlbumTracksCover(
        albums.map((album) => {
          const newId = oldToNew.get(album.artistId) || album.artistId;
          const newName = newArtists.find((a) => a.id === newId)?.name || album.artist;
          return {
            ...album,
            artistId: newId,
            artist: newName,
            tracks: album.tracks.map((t) => ({
              ...t,
              artistId: newId,
              artist: newName,
            })),
          };
        }),
      );

      // 3) 重新组装歌手(带 albums 关联)
      const artistsWithAlbums = newArtists.map((artist) => ({
        ...artist,
        albums: newAlbums.filter((album) => album.artistId === artist.id),
      }));

      // 4) 删除没有歌曲关联的歌手(名下无专辑或专辑无歌曲)
      let removed = 0;
      const keptArtists = artistsWithAlbums.filter((artist) => {
        const hasSongs = artist.albums.some((album) => album.tracks.length > 0);
        if (!hasSongs) removed++;
        return hasSongs;
      });

      set({ albums: newAlbums, tracks: buildTracks(newAlbums), artists: keptArtists });
      saveOverlay({ albums: newAlbums, artists: keptArtists, announcements });
      return { merged, split, removed };
    },

    resetData: () => {
      try {
        localStorage.removeItem(LS_ADMIN);
      } catch {
        // ignore
      }
      // 同时清空服务器数据
      try {
        fetch(`${DATA_API_BASE}/api/azmusic/data`, { method: "DELETE" }).catch(() => {});
      } catch {
        /* ignore */
      }
      const albums = syncAlbumTracksCover(clone(mockAlbums));
      const artists = clone(mockArtists).map((artist) => ({
        ...artist,
        albums: albums.filter((album) => album.artistId === artist.id),
      }));
      set({
        albums,
        tracks: buildTracks(albums),
        artists,
        announcements: clone(mockAnnouncements),
      });
      // 重新初始化服务器数据为 mock
      saveToBackend({ albums, artists, announcements: clone(mockAnnouncements) });
    },
  };
});
