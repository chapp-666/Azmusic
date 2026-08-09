import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Play, Pause, Heart, Clock } from "lucide-react";
import { useAlbumStore, usePlayerStore, useUserStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { CollapsibleText } from "@/components/common/CollapsibleText";
import { formatTime } from "@/lib/utils";

export function AlbumDetailPage() {
  const { id = "" } = useParams();
  const album = useAlbumStore((s) => s.getAlbumById(id));
  const { play, playAll, currentTrack, isPlaying, togglePlay } = usePlayerStore();
  const { isLoggedIn, addFavoriteAlbum, removeFavoriteAlbum, isAlbumFavorite, addFavoriteTrack, removeFavoriteTrack, isTrackFavorite } =
    useUserStore();

  const [showAllTracks, setShowAllTracks] = useState(false);

  if (!album) {
    return (
      <div className="py-24 text-center text-surface-400">
        <p className="text-5xl mb-4">💿</p>
        <p>专辑不存在或已下架</p>
        <Link to="/album" className="btn-primary mt-6 inline-flex">
          返回专辑列表
        </Link>
      </div>
    );
  }

  const isAlbumFav = isAlbumFavorite(album.id);
  const displayedTracks = showAllTracks ? album.tracks : album.tracks.slice(0, 5);

  const toggleAlbumFav = () => {
    if (!isLoggedIn) return;
    if (isAlbumFav) {
      removeFavoriteAlbum(album.id);
    } else {
      addFavoriteAlbum(album.id);
    }
  };

  return (
    <div className="space-y-8">
      {/* 专辑头部 */}
      <div className="flex flex-col sm:flex-row gap-6 items-start">
        <div className="w-44 h-44 sm:w-56 sm:h-56 rounded-2xl overflow-hidden shadow-xl flex-shrink-0">
          <CoverArt src={album.cover} title={album.name} />
        </div>
        <div className="flex-1 min-w-0">
          <span className="tag-primary mb-3 inline-flex">
            {album.type === "full" ? "专辑" : album.type === "mini" ? "迷你专辑" : "单曲"}
          </span>
          <h1 className="text-3xl font-bold text-surface-900">{album.name}</h1>
          <div className="flex items-center gap-2 mt-2 text-sm text-surface-500">
            <Link to={`/artist/${album.artistId}`} className="hover:text-primary-600 transition-colors font-medium">
              {album.artist}
            </Link>
            <span>·</span>
            <span>{album.releaseDate}</span>
          </div>
          {album.description && (
            <CollapsibleText text={album.description} mobileThreshold={130} desktopThreshold={240} className="mt-3 max-w-xl" />
          )}
          <div className="flex items-center gap-3 mt-5">
            <button
              onClick={() => playAll(album.tracks)}
              className="btn-primary gap-2"
            >
              <Play className="w-4 h-4" />
              播放全部
            </button>
            <button
              onClick={toggleAlbumFav}
              disabled={!isLoggedIn}
              title={isLoggedIn ? (isAlbumFav ? "取消收藏专辑" : "收藏专辑") : "登录后可收藏"}
              className={`btn px-3 py-2 ${
                isAlbumFav
                  ? "text-red-500 bg-red-50 hover:bg-red-100"
                  : "text-surface-500 hover:text-red-500 hover:bg-red-50"
              }`}
            >
              <Heart className={`w-4 h-4 ${isAlbumFav ? "fill-red-500" : ""}`} />
            </button>
          </div>
          {!isLoggedIn && <p className="text-xs text-surface-400 mt-2">登录后可收藏专辑和歌曲</p>}
        </div>
      </div>

      {/* 曲目列表 */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-surface-900">歌曲列表 ({album.tracks.length})</h2>
        </div>
        <div className="bg-white rounded-2xl shadow-card overflow-hidden">
          <div className="flex items-center gap-4 px-5 py-3 text-xs text-surface-400 border-b border-surface-100">
            <span className="w-6 text-center">#</span>
            <span className="w-10" />
            <span className="flex-1">标题</span>
            <span className="hidden sm:block w-16 text-center">时长</span>
            <span className="w-8" />
          </div>
          {displayedTracks.map((track, index) => {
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
                <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                  <CoverArt src={track.cover} title={track.name} textClassName="text-base" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${isCurrent ? "text-primary-600" : "text-surface-900"}`}>
                    {track.name}
                  </p>
                </div>
                <span className="hidden sm:block w-16 text-center text-xs text-surface-400 tabular-nums">
                  {formatTime(track.duration)}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isLoggedIn) return;
                    if (isTrackFavorite(track.id)) {
                      removeFavoriteTrack(track.id);
                    } else {
                      addFavoriteTrack(track.id);
                    }
                  }}
                  disabled={!isLoggedIn}
                  className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      isTrackFavorite(track.id) ? "fill-red-500 text-red-500 opacity-100" : "text-surface-300 hover:text-red-400"
                    }`}
                  />
                </button>
              </div>
            );
          })}
          {album.tracks.length > 5 && (
            <button
              onClick={() => setShowAllTracks((v) => !v)}
              className="w-full py-3 text-sm text-primary-600 hover:bg-primary-50 transition-colors"
            >
              {showAllTracks ? "收起" : `展开全部 ${album.tracks.length} 首`}
            </button>
          )}
        </div>
      </section>

      {/* 歌手信息 */}
      <section className="card p-5 flex items-center gap-4">
        <Link
          to={`/artist/${album.artistId}`}
          className="w-16 h-16 rounded-full overflow-hidden flex-shrink-0"
        >
          <CoverArt src="" title={album.artist} textClassName="text-2xl" />
        </Link>
        <div className="min-w-0">
          <p className="text-xs text-surface-400">演唱歌手</p>
          <Link
            to={`/artist/${album.artistId}`}
            className="text-lg font-bold text-surface-900 hover:text-primary-600 transition-colors"
          >
            {album.artist}
          </Link>
          <p className="text-xs text-surface-400 mt-0.5 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {album.tracks.length} 首歌曲
          </p>
        </div>
      </section>
    </div>
  );
}
