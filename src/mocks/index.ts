import type { Track, Album, Artist, Announcement } from "@/types";

/**
 * 内置 mock 数据已移除。
 * 所有专辑/歌手/公告数据均由服务器(upload 目录扫描 + AI 整理)提供。
 */
export const AUDIO_BASE = "/assets/albums";

export const mockAlbums: Album[] = [];
export const mockTracks: Track[] = [];
export const mockArtists: Artist[] = [];
export const mockAnnouncements: Announcement[] = [];
