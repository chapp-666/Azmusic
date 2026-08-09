export interface Track {
  id: string;
  name: string;
  artist: string;
  artistId: string;
  albumId: string;
  albumName: string;
  duration: number; // 秒
  audioUrl: string; // 音频文件路径(用户放入 public/assets/albums/<albumId>/)
  fileId?: string; // IndexedDB 本地文件 id(批量导入的歌曲),存在时优先于 audioUrl
  cover: string; // 封面 URL,为空时使用渐变占位封面
  playCount?: number; // 站内播放量(热门榜单排序依据,服务器实时累计)
}

export interface Album {
  id: string;
  name: string;
  artist: string;
  artistId: string;
  cover: string;
  releaseDate: string; // YYYY-MM-DD
  type: "full" | "mini" | "single";
  category?: string; // 分类(如 华语流行/欧美/电子/民谣/摇滚等)
  tracks: Track[];
  description?: string;
  isPublished: boolean; // 是否发布
  createdAt: string; // 创建时间
  popularity: number; // 热度
}

export interface Artist {
  id: string;
  name: string;
  avatar: string;
  bio: string;
  fans: number;
  albums: Album[];
}

export interface User {
  id: string;
  uid: string;
  nickname: string;
  avatar: string;
  tags: string[];
  isMember: boolean;
  memberExpiry?: string;
  memberLevel?: "standard" | "premium" | "ultimate";
  favorites: {
    tracks: string[];
    albums: string[];
    artists: string[];
  };
}

export interface Announcement {
  id: string;
  albumId: string;
  albumName: string;
  artist: string;
  cover: string;
  releaseDate: string;
  title: string;
}
