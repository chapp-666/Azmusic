import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Play, Pause, Heart, UserPlus } from "lucide-react";
import { useAlbumStore, usePlayerStore, useUserStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { CollapsibleText } from "@/components/common/CollapsibleText";
import { formatTime, formatCount } from "@/lib/utils";

export function ArtistPage() {
  const { id = "" } = useParams();
  const artist = useAlbumStore((s) => s.getArtistById(id));
  const { play, playAll, currentTrack, isPlaying, togglePlay } = usePlayerStore();
  const { isLoggedIn, addFavoriteArtist, removeFavoriteArtist, isArtistFavorite } = useUserStore();
  const [showAllAlbums, setShowAllAlbums] = useState(false);

  if (!artist) {
    return (
      <div className="py-24 text-center text-surface-400">
        <p className="text-5xl mb-4">🎤</p>
        <p>歌手不存在</p>
        <Link to="/artist" className="btn-primary mt-6 inline-flex">
          返回歌手列表
        </Link>
      </div>
    );
  }

  const allTracks = artist.albums.flatMap((album) => album.tracks);
  const hotTracks = allTracks.slice(0, 10);
  const displayedAlbums = showAllAlbums ? artist.albums : artist.albums.slice(0, 3);
  const isFav = isArtistFavorite(artist.id);

  const toggleFav = () => {
    if (!isLoggedIn) return;
    if (isFav) {
      removeFavoriteArtist(artist.id);
    } else {
      addFavoriteArtist(artist.id);
    }
  };

  return (
    <div className="space-y-8">
      {/* 歌手头部(网易云风格:封面大图背景 + 圆形头像) */}
      <div className="relative rounded-2xl overflow-hidden shadow-card">
        {/* 背景:封面大图模糊渐变 */}
        <div className="absolute inset-0">
          {artist.avatar ? (
            <img src={artist.avatar} alt="" className="w-full h-full object-cover blur-2xl scale-110" />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-primary-600 via-primary-500 to-primary-400" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-white via-white/85 to-white/30" />
        </div>
        {/* 内容 */}
        <div className="relative flex flex-col sm:flex-row items-center sm:items-end gap-6 p-8">
          <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden shadow-2xl ring-4 ring-white flex-shrink-0">
            <CoverArt src={artist.avatar} title={artist.name} textClassName="text-6xl" />
          </div>
          <div className="flex-1 min-w-0 text-center sm:text-left pb-1">
            <h1 className="text-3xl sm:text-4xl font-bold text-surface-900">{artist.name}</h1>
            <div className="flex items-center justify-center sm:justify-start gap-3 mt-2 text-sm text-surface-500">
              <span>{formatCount(artist.fans)} 粉丝</span>
              <span>·</span>
              <span>{artist.albums.length} 张专辑</span>
              <span>·</span>
              <span>{allTracks.length} 首歌曲</span>
            </div>
            <CollapsibleText text={artist.bio} mobileThreshold={160} desktopThreshold={300} className="mt-3 max-w-2xl" />
            <div className="flex items-center gap-3 mt-5 justify-center sm:justify-start">
              <button
                onClick={() => playAll(allTracks)}
                className="btn-primary gap-2"
              >
                <Play className="w-4 h-4" />
                播放热门歌曲
              </button>
              <button
                onClick={toggleFav}
                disabled={!isLoggedIn}
                title={isLoggedIn ? (isFav ? "取消关注" : "关注歌手") : "登录后可关注"}
                className={`btn gap-2 ${
                  isFav ? "text-primary-600 bg-primary-50 hover:bg-primary-100" : "btn-secondary"
                }`}
              >
                {isFav ? <Heart className="w-4 h-4 fill-primary-500 text-primary-500" /> : <UserPlus className="w-4 h-4" />}
                {isFav ? "已关注" : "关注"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 热门歌曲 */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-surface-900">热门歌曲</h2>
          <span className="text-xs text-surface-400">{hotTracks.length} 首</span>
        </div>
        <div className="bg-white rounded-2xl shadow-card overflow-hidden">
          {/* 表头 */}
          <div className="hidden md:grid grid-cols-[40px_1fr_200px_60px] gap-4 items-center px-5 py-2.5 text-xs text-surface-400 border-b border-surface-100">
            <span></span>
            <span>歌曲</span>
            <span>专辑</span>
            <span className="text-right">时长</span>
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
                <span className={`w-6 text-center text-sm tabular-nums ${isCurrent ? "text-primary-600 font-bold" : "text-surface-400"}`}>
                  {isCurrent && isPlaying ? (
                    <Pause className="w-4 h-4 inline text-primary-500" />
                  ) : isCurrent ? (
                    <Play className="w-4 h-4 inline text-primary-500" />
                  ) : (
                    index + 1
                  )}
                </span>
                <div className="flex-1 min-w-0 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                    <CoverArt src={track.cover} title={track.name} textClassName="text-base" />
                  </div>
                  <p className={`text-sm font-medium truncate ${isCurrent ? "text-primary-600" : "text-surface-900"}`}>
                    {track.name}
                  </p>
                </div>
                <span className="text-xs text-surface-400 truncate hidden md:block w-[200px] flex-shrink-0">
                  {track.albumName}
                </span>
                <span className="text-xs text-surface-400 tabular-nums w-12 text-right flex-shrink-0 hidden sm:block">
                  {formatTime(track.duration)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 专辑 */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-surface-900">全部专辑</h2>
          <span className="text-xs text-surface-400">{artist.albums.length} 张</span>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,160px)] sm:grid-cols-[repeat(auto-fill,180px)] gap-4">
          {displayedAlbums.map((album) => (
            <Link key={album.id} to={`/album/${album.id}`} className="card-interactive group overflow-hidden">
              <div className="relative aspect-square overflow-hidden">
                <CoverArt
                  src={album.cover}
                  title={album.name}
                  className="group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                <div className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-primary-500 text-white flex items-center justify-center shadow-lg opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                </div>
              </div>
              <div className="p-3">
                <p className="text-sm font-semibold text-surface-900 truncate">{album.name}</p>
                <p className="text-xs text-surface-400 mt-0.5">{album.releaseDate} · {album.tracks.length} 首</p>
              </div>
            </Link>
          ))}
        </div>
        {artist.albums.length > 3 && (
          <button
            onClick={() => setShowAllAlbums((v) => !v)}
            className="mt-4 w-full py-3 text-sm text-primary-600 hover:bg-primary-50 rounded-xl transition-colors"
          >
            {showAllAlbums ? "收起" : `展开全部 ${artist.albums.length} 张专辑`}
          </button>
        )}
      </section>
    </div>
  );
}
