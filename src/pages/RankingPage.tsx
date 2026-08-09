import { useState } from "react";
import { Link } from "react-router-dom";
import { Play, Pause, Trophy } from "lucide-react";
import { useAlbumStore, usePlayerStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { formatTime } from "@/lib/utils";

type TabKey = "hot" | "new" | "album";

const TABS: Array<{ key: TabKey; label: string; icon: string }> = [
  { key: "hot", label: "热门歌曲榜", icon: "🔥" },
  { key: "new", label: "新歌速递榜", icon: "✨" },
  { key: "album", label: "热门专辑榜", icon: "💿" },
];

export function RankingPage() {
  const { getHotTracks, getNewAlbums, getTopAlbums } = useAlbumStore();
  const { play, playAll, currentTrack, isPlaying, togglePlay } = usePlayerStore();
  const [tab, setTab] = useState<TabKey>("hot");

  const hotTracks = getHotTracks(20);
  const newAlbums = getNewAlbums(8);
  const topAlbums = getTopAlbums(8);

  const medal = (index: number) => {
    if (index === 0) return "text-amber-500";
    if (index === 1) return "text-surface-400";
    if (index === 2) return "text-orange-400";
    return "text-surface-300";
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Trophy className="w-6 h-6 text-primary-500" />
        <h1 className="text-2xl font-bold text-surface-900">排行榜</h1>
      </div>

      {/* 榜单切换 */}
      <div className="flex gap-2 mb-6 overflow-x-auto scrollbar-hide">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 ${
              tab === t.key
                ? "bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-md"
                : "bg-white text-surface-600 hover:bg-surface-100 shadow-sm"
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === "hot" && (
        <div className="bg-white rounded-2xl shadow-card overflow-hidden">
          <div className="flex items-center gap-4 px-5 py-3 text-xs text-surface-400 border-b border-surface-100">
            <span className="w-10 text-center">排名</span>
            <span className="w-10" />
            <span className="flex-1">标题</span>
            <span className="hidden sm:block w-16 text-center">时长</span>
          </div>
          {hotTracks.map((track, index) => {
            const isCurrent = track.id === currentTrack?.id;
            return (
              <div
                key={track.id}
                className={`group flex items-center gap-4 px-5 py-3 transition-colors cursor-pointer ${
                  isCurrent ? "bg-primary-50" : "hover:bg-surface-50"
                }`}
                onClick={() => {
                  if (isCurrent) {
                    togglePlay();
                  } else {
                    play(track);
                  }
                }}
              >
                <span className={`w-10 text-center text-sm font-bold tabular-nums ${medal(index)}`}>
                  {isCurrent ? (
                    isPlaying ? (
                      <Pause className="w-4 h-4 inline text-primary-500" />
                    ) : (
                      <Play className="w-4 h-4 inline text-primary-500" />
                    )
                  ) : (
                    index + 1
                  )}
                </span>
                <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                  <CoverArt src={track.cover} title={track.name} textClassName="text-base" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${isCurrent ? "text-primary-600" : "text-surface-900"}`}>
                    {track.name}
                  </p>
                  <p className="text-xs text-surface-400 truncate">
                    {track.artist} · {track.albumName}
                  </p>
                </div>
                <span className="hidden sm:block w-16 text-center text-xs text-surface-400 tabular-nums">
                  {formatTime(track.duration)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {tab === "new" && (
        <div className="grid grid-cols-[repeat(auto-fill,160px)] sm:grid-cols-[repeat(auto-fill,180px)] gap-4">
          {newAlbums.map((album, index) => (
            <div key={album.id} className="card-interactive group overflow-hidden">
              <Link to={`/album/${album.id}`} className="block relative">
                <div className="relative aspect-square overflow-hidden">
                  <CoverArt
                    src={album.cover}
                    title={album.name}
                    className="group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                  <span className={`absolute top-2 left-2 w-7 h-7 rounded-lg text-xs font-bold text-white flex items-center justify-center ${index < 3 ? "bg-gradient-to-br from-amber-400 to-orange-500" : "bg-black/40 backdrop-blur"}`}>
                    {index + 1}
                  </span>
                </div>
              </Link>
              <div className="p-3">
                <Link
                  to={`/album/${album.id}`}
                  className="block text-sm font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors"
                >
                  {album.name}
                </Link>
                <p className="text-xs text-surface-400 mt-0.5">{album.artist} · {album.releaseDate}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "album" && (
        <div className="grid grid-cols-[repeat(auto-fill,160px)] sm:grid-cols-[repeat(auto-fill,180px)] gap-4">
          {topAlbums.map((album, index) => (
            <div key={album.id} className="card-interactive group overflow-hidden">
              <Link to={`/album/${album.id}`} className="block relative">
                <div className="relative aspect-square overflow-hidden">
                  <CoverArt
                    src={album.cover}
                    title={album.name}
                    className="group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                  <span className={`absolute top-2 left-2 w-7 h-7 rounded-lg text-xs font-bold text-white flex items-center justify-center ${index < 3 ? "bg-gradient-to-br from-amber-400 to-orange-500" : "bg-black/40 backdrop-blur"}`}>
                    {index + 1}
                  </span>
                </div>
              </Link>
              <div className="p-3">
                <Link
                  to={`/album/${album.id}`}
                  className="block text-sm font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors"
                >
                  {album.name}
                </Link>
                <p className="text-xs text-surface-400 mt-0.5">{album.artist} · 热度 {album.popularity}</p>
                <button
                  onClick={() => playAll(album.tracks)}
                  className="mt-2 w-full py-1.5 rounded-lg bg-surface-100 text-xs font-medium text-surface-600 hover:bg-primary-50 hover:text-primary-600 transition-colors"
                >
                  播放全部
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
