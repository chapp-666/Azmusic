import { create } from "zustand";
import type { User } from "@/types";

// AzappLogin 统一用户中心服务地址（同源相对路径）
const API_BASE = import.meta.env.VITE_LOGIN_URL || "";
// AzappLogin 对外可访问地址（头像等静态资源，浏览器需能访问）
const LOGIN_PUBLIC_BASE = "https://azapplogin.azayu.top";

const LS_USER = "azmusic_user";
const LS_TOKEN = "azmusic_token";
const LS_REFRESH = "azmusic_refresh_token";

// 将后端返回的用户数据适配为前端 User 类型
function adaptUser(data: any): User {
  // userinfo 返回 avatar_url;OAuth 代理返回 avatarUrl,两种都兼容
  let avatar = data.avatarUrl || data.avatar_url || "";
  // azapplogin 返回的头像是相对路径(/uploads/avatars/...),拼上对外域名使其可访问
  if (avatar && !/^https?:\/\//i.test(avatar)) {
    avatar = `${LOGIN_PUBLIC_BASE}${avatar.startsWith("/") ? avatar : "/" + avatar}`;
  }
  // 保留已收藏的歌曲/专辑/歌手(localStorage),避免刷新后被重置为空
  const saved = loadSavedUser();
  const savedFav = saved?.favorites;
  return {
    id: data.id,
    uid: String(data.id),
    nickname: data.nickname || data.account || "用户",
    avatar,
    tags: [],
    isMember: false,
    favorites: savedFav
      ? {
          tracks: Array.isArray(savedFav.tracks) ? savedFav.tracks : [],
          albums: Array.isArray(savedFav.albums) ? savedFav.albums : [],
          artists: Array.isArray(savedFav.artists) ? savedFav.artists : [],
        }
      : { tracks: [], albums: [], artists: [] },
  };
}

function loadSavedUser(): User | null {
  try {
    const saved = localStorage.getItem(LS_USER);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

function persistUser(user: User | null, token: string | null, refreshToken: string | null) {
  if (user) {
    localStorage.setItem(LS_USER, JSON.stringify(user));
  } else {
    localStorage.removeItem(LS_USER);
  }
  if (token) {
    localStorage.setItem(LS_TOKEN, token);
  } else {
    localStorage.removeItem(LS_TOKEN);
  }
  if (refreshToken) {
    localStorage.setItem(LS_REFRESH, refreshToken);
  } else {
    localStorage.removeItem(LS_REFRESH);
  }
}

// ========== 收藏跨设备同步(8004 数据后端) ==========

interface FavoritesData {
  tracks: string[];
  albums: string[];
  artists: string[];
}

/** 从服务器拉取用户收藏;无数据/失败返回 null */
async function fetchFavoritesFromServer(userId: string): Promise<FavoritesData | null> {
  try {
    const res = await fetch(`${API_BASE}/api/azmusic/favorites/${encodeURIComponent(userId)}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok || !data.favorites) return null;
    return {
      tracks: Array.isArray(data.favorites.tracks) ? data.favorites.tracks : [],
      albums: Array.isArray(data.favorites.albums) ? data.favorites.albums : [],
      artists: Array.isArray(data.favorites.artists) ? data.favorites.artists : [],
    };
  } catch {
    return null;
  }
}

/** 将收藏推送到服务器(异步,失败静默,下次变更重试) */
function pushFavoritesToServer(userId: string, favorites: FavoritesData) {
  try {
    fetch(`${API_BASE}/api/azmusic/favorites/${encodeURIComponent(userId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(favorites),
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

interface UserState {
  user: User | null;
  isLoggedIn: boolean;
  authChecked: boolean;
  token: string | null;
  refreshToken: string | null;

  getAuthHeaders: () => Record<string, string>;

  checkAuth: () => Promise<boolean>;
  loginWithPassword: (account: string, password: string, captchaId: string, captchaAnswer: string) => Promise<{ success: boolean; message?: string }>;
  loginWithCode: (email: string, code: string, nickname?: string) => Promise<{ success: boolean; message?: string }>;
  register: (account: string, password: string, nickname: string, email: string | undefined, captchaId: string, captchaAnswer: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<User>) => void;
  addFavoriteTrack: (trackId: string) => void;
  removeFavoriteTrack: (trackId: string) => void;
  addFavoriteAlbum: (albumId: string) => void;
  removeFavoriteAlbum: (albumId: string) => void;
  addFavoriteArtist: (artistId: string) => void;
  removeFavoriteArtist: (artistId: string) => void;
  isTrackFavorite: (trackId: string) => boolean;
  isAlbumFavorite: (albumId: string) => boolean;
  isArtistFavorite: (artistId: string) => boolean;
}

export const useUserStore = create<UserState>((set, get) => ({
  user: loadSavedUser(),
  isLoggedIn: !!localStorage.getItem(LS_USER),
  authChecked: false,
  token: localStorage.getItem(LS_TOKEN),
  refreshToken: localStorage.getItem(LS_REFRESH),

  getAuthHeaders: () => {
    const { token } = get();
    const headers: Record<string, string> = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    return headers;
  },

  checkAuth: async () => {
    try {
      const { token } = get();
      // 用 OAuth access_token 调 /api/oauth/userinfo 校验(/api/auth/check 只认 session cookie,不认 Bearer)
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const res = await fetch(`${API_BASE}/api/oauth/userinfo`, {
        method: "GET",
        headers,
        credentials: "include",
      });
      if (!res.ok) {
        persistUser(null, null, null);
        set({ user: null, isLoggedIn: false, authChecked: true, token: null, refreshToken: null });
        return false;
      }
      const userData = await res.json();
      // userinfo 直接返回用户对象 {id, account, nickname, avatar_url, ...}
      if (userData && userData.id) {
        const user = adaptUser(userData);
        persistUser(user, token, get().refreshToken);
        set({ user, isLoggedIn: true, authChecked: true });
        // 登录后拉取服务器收藏(跨设备同步)
        const remote = await fetchFavoritesFromServer(String(user.id));
        if (remote) {
          const synced = { ...user, favorites: remote };
          persistUser(synced, token, get().refreshToken);
          set({ user: synced });
        }
        return true;
      }
      persistUser(null, null, null);
      set({ user: null, isLoggedIn: false, authChecked: true, token: null, refreshToken: null });
      return false;
    } catch {
      // 后端不可达时,保留本地登录态,避免整站不可用
      set({ authChecked: true });
      return !!get().user;
    }
  },

  loginWithPassword: async (account, password, captchaId, captchaAnswer) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ account, password, captchaId, captchaAnswer }),
      });
      const data = await res.json();
      if (data.success && data.data?.user) {
        const user = adaptUser(data.data.user);
        const token = data.data.token || null;
        const refreshToken = data.data.refreshToken || null;
        persistUser(user, token, refreshToken);
        set({ user, isLoggedIn: true, token, refreshToken });
        // 登录后拉取服务器收藏(跨设备同步)
        const remote = await fetchFavoritesFromServer(String(user.id));
        if (remote) {
          const synced = { ...user, favorites: remote };
          persistUser(synced, token, refreshToken);
          set({ user: synced });
        }
        return { success: true };
      }
      return { success: false, message: data.message || "登录失败" };
    } catch {
      return { success: false, message: "网络错误,无法连接登录服务" };
    }
  },

  loginWithCode: async (email, code, nickname) => {
    try {
      const body: any = { email, code };
      if (nickname) body.nickname = nickname;
      const res = await fetch(`${API_BASE}/api/auth/login-with-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success && data.data?.user) {
        const user = adaptUser(data.data.user);
        const token = data.data.token || null;
        const refreshToken = data.data.refreshToken || null;
        persistUser(user, token, refreshToken);
        set({ user, isLoggedIn: true, token, refreshToken });
        return { success: true };
      }
      return { success: false, message: data.message || "登录失败" };
    } catch {
      return { success: false, message: "网络错误,无法连接登录服务" };
    }
  },

  register: async (account, password, nickname, email, captchaId, captchaAnswer) => {
    try {
      const body: any = { account, password, nickname, captchaId, captchaAnswer };
      if (email) body.email = email;
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success && data.data?.user) {
        const user = adaptUser(data.data.user);
        const token = data.data.token || null;
        const refreshToken = data.data.refreshToken || null;
        persistUser(user, token, refreshToken);
        set({ user, isLoggedIn: true, token, refreshToken });
        return { success: true };
      }
      return { success: false, message: data.message || "注册失败" };
    } catch {
      return { success: false, message: "网络错误,无法连接登录服务" };
    }
  },

  logout: async () => {
    try {
      const { token } = get();
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        headers,
        credentials: "include",
      });
    } catch {
      // 即使后端请求失败也清除本地状态
    }
    persistUser(null, null, null);
    set({ user: null, isLoggedIn: false, token: null, refreshToken: null });
  },

  updateProfile: (data) => {
    set((state) => {
      if (!state.user) return state;
      const user = { ...state.user, ...data };
      persistUser(user, state.token, state.refreshToken);
      return { user };
    });
  },

  addFavoriteTrack: (trackId) => {
    set((state) => {
      if (!state.user) return state;
      const user = {
        ...state.user,
        favorites: {
          ...state.user.favorites,
          tracks: [...state.user.favorites.tracks, trackId],
        },
      };
      persistUser(user, state.token, state.refreshToken);
      pushFavoritesToServer(state.user.id, user.favorites);
      return { user };
    });
  },

  removeFavoriteTrack: (trackId) => {
    set((state) => {
      if (!state.user) return state;
      const user = {
        ...state.user,
        favorites: {
          ...state.user.favorites,
          tracks: state.user.favorites.tracks.filter((id) => id !== trackId),
        },
      };
      persistUser(user, state.token, state.refreshToken);
      pushFavoritesToServer(state.user.id, user.favorites);
      return { user };
    });
  },

  addFavoriteAlbum: (albumId) => {
    set((state) => {
      if (!state.user) return state;
      const user = {
        ...state.user,
        favorites: {
          ...state.user.favorites,
          albums: [...state.user.favorites.albums, albumId],
        },
      };
      persistUser(user, state.token, state.refreshToken);
      pushFavoritesToServer(state.user.id, user.favorites);
      return { user };
    });
  },

  removeFavoriteAlbum: (albumId) => {
    set((state) => {
      if (!state.user) return state;
      const user = {
        ...state.user,
        favorites: {
          ...state.user.favorites,
          albums: state.user.favorites.albums.filter((id) => id !== albumId),
        },
      };
      persistUser(user, state.token, state.refreshToken);
      pushFavoritesToServer(state.user.id, user.favorites);
      return { user };
    });
  },

  addFavoriteArtist: (artistId) => {
    set((state) => {
      if (!state.user) return state;
      const user = {
        ...state.user,
        favorites: {
          ...state.user.favorites,
          artists: [...state.user.favorites.artists, artistId],
        },
      };
      persistUser(user, state.token, state.refreshToken);
      pushFavoritesToServer(state.user.id, user.favorites);
      return { user };
    });
  },

  removeFavoriteArtist: (artistId) => {
    set((state) => {
      if (!state.user) return state;
      const user = {
        ...state.user,
        favorites: {
          ...state.user.favorites,
          artists: state.user.favorites.artists.filter((id) => id !== artistId),
        },
      };
      persistUser(user, state.token, state.refreshToken);
      pushFavoritesToServer(state.user.id, user.favorites);
      return { user };
    });
  },

  isTrackFavorite: (trackId) => {
    return get().user?.favorites.tracks.includes(trackId) || false;
  },

  isAlbumFavorite: (albumId) => {
    return get().user?.favorites.albums.includes(albumId) || false;
  },

  isArtistFavorite: (artistId) => {
    return get().user?.favorites.artists.includes(artistId) || false;
  },
}));
