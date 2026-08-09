import { useRef, useState, useEffect } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ListMusic,
  Heart,
  Shuffle,
  Repeat,
  Repeat1,
} from "lucide-react";
import { usePlayerStore, useUserStore } from "@/stores";
import { formatTime } from "@/lib/utils";
import { CoverArt } from "@/components/common/CoverArt";
import { PlaylistModal } from "./PlaylistModal";

export function PlayerBar() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    showPlaylist,
    isPlayerVisible,
    clickPosition,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    toggleRepeat,
    toggleShowPlaylist,
  } = usePlayerStore();

  const { user, isLoggedIn, addFavoriteTrack, removeFavoriteTrack } = useUserStore();
  const isFav = !!currentTrack && !!user?.favorites.tracks.includes(currentTrack.id);

  const handleFav = () => {
    if (!isLoggedIn || !currentTrack) return;
    if (isFav) {
      removeFavoriteTrack(currentTrack.id);
    } else {
      addFavoriteTrack(currentTrack.id);
    }
  };

  const progressRef = useRef<HTMLDivElement>(null);
  const [isAnimating, setIsAnimating] = useState(false);

  // 播放器从隐藏变为显示时执行展开动画
  useEffect(() => {
    if (isPlayerVisible && clickPosition) {
      setIsAnimating(true);
      const timer = setTimeout(() => setIsAnimating(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isPlayerVisible, clickPosition]);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current || !duration) return;
    const rect = progressRef.current.getBoundingClientRect();
    const percent = (e.clientX - rect.left) / rect.width;
    seek(Math.max(0, Math.min(1, percent)) * duration);
  };

  const progress = duration ? (currentTime / duration) * 100 : 0;

  // 未播放时仅渲染播放列表弹窗
  if (!isPlayerVisible || !currentTrack) {
    return <PlaylistModal isOpen={showPlaylist} onClose={toggleShowPlaylist} />;
  }

  // 从点击位置展开的动画样式
  const getAnimationStyles = () => {
    if (!isAnimating || !clickPosition) {
      return { transform: "translateY(0)", opacity: 1 };
    }
    const windowHeight = window.innerHeight;
    const startY = clickPosition.y;
    const endY = windowHeight - 100;
    const startX = clickPosition.x;
    const endX = window.innerWidth / 2;
    return {
      transform: `translate(${endX - startX}px, ${endY - startY}px)`,
      opacity: 1,
      transition: "transform 0.3s ease-out, opacity 0.3s ease-out",
    };
  };

  const repeatIcon = repeatMode === "one" ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />;

  return (
    <>
      <div
        className="fixed bottom-0 left-0 right-0 z-50 px-4 pb-3"
        style={getAnimationStyles()}
      >
        {/* 玻璃态容器 */}
        <div
          className="max-w-5xl mx-auto rounded-2xl shadow-2xl overflow-hidden relative"
          style={{
            background: "linear-gradient(135deg, rgba(255, 255, 255, 0.15) 0%, rgba(255, 255, 255, 0.05) 100%)",
            backdropFilter: "blur(40px) saturate(150%)",
            WebkitBackdropFilter: "blur(40px) saturate(150%)",
            border: "1px solid rgba(255, 255, 255, 0.25)",
            boxShadow:
              "0 8px 32px rgba(0, 0, 0, 0.06), 0 0 0 1px rgba(255, 255, 255, 0.15) inset, 0 1px 0 rgba(255, 255, 255, 0.2) inset",
          }}
        >
          {/* 玻璃高光 */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: "linear-gradient(135deg, rgba(255, 255, 255, 0.25) 0%, transparent 50%, transparent 100%)",
            }}
          />

          <div className="relative z-10">
            <div className="px-5 py-3">
              <div className="flex items-center gap-5">
                {/* 歌曲信息 */}
                <div className="flex items-center gap-3 min-w-0 w-56 flex-shrink-0 hidden sm:flex">
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden shadow-lg flex-shrink-0">
                    <CoverArt src={currentTrack.cover} title={currentTrack.name} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-surface-900 truncate">{currentTrack.name}</p>
                    <p className="text-xs text-surface-500 truncate">{currentTrack.artist}</p>
                  </div>
                </div>

                {/* 控制区 */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={toggleShuffle}
                      title="随机播放"
                      className={`p-1.5 rounded-full transition-colors ${
                        isShuffle ? "text-primary-600" : "text-surface-400 hover:text-surface-700"
                      }`}
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                    <button
                      onClick={prev}
                      title="上一首"
                      className="p-1.5 rounded-full text-surface-500 hover:text-surface-900 transition-colors"
                    >
                      <SkipBack className="w-5 h-5" />
                    </button>
                    <button
                      onClick={togglePlay}
                      title={isPlaying ? "暂停" : "播放"}
                      className="w-10 h-10 rounded-full bg-gradient-to-r from-primary-500 to-primary-600 text-white flex items-center justify-center shadow-lg shadow-primary-200/40 hover:scale-105 active:scale-95 transition-all duration-200"
                    >
                      {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                    </button>
                    <button
                      onClick={next}
                      title="下一首"
                      className="p-1.5 rounded-full text-surface-500 hover:text-surface-900 transition-colors"
                    >
                      <SkipForward className="w-5 h-5" />
                    </button>
                    <button
                      onClick={toggleRepeat}
                      title={repeatMode === "off" ? "循环:关" : repeatMode === "all" ? "循环:全部" : "循环:单曲"}
                      className={`p-1.5 rounded-full transition-colors ${
                        repeatMode !== "off" ? "text-primary-600" : "text-surface-400 hover:text-surface-700"
                      }`}
                    >
                      {repeatIcon}
                    </button>
                  </div>

                  {/* 进度条 */}
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[11px] text-surface-500 tabular-nums w-9 text-right">
                      {formatTime(currentTime)}
                    </span>
                    <div
                      ref={progressRef}
                      onClick={handleProgressClick}
                      className="flex-1 h-1.5 bg-surface-200 rounded-full cursor-pointer group relative"
                    >
                      <div
                        className="absolute left-0 top-0 h-full bg-gradient-to-r from-primary-400 to-primary-600 rounded-full"
                        style={{ width: `${progress}%` }}
                      >
                        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow border-2 border-primary-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>
                    <span className="text-[11px] text-surface-500 tabular-nums w-9">
                      {formatTime(duration || currentTrack.duration)}
                    </span>
                  </div>
                </div>

                {/* 右侧:收藏 + 音量 + 播放列表 */}
                <div className="flex items-center gap-2 flex-shrink-0 hidden sm:flex">
                  <button
                    onClick={handleFav}
                    title={isFav ? "取消收藏" : "收藏"}
                    className={`p-1.5 rounded-full transition-colors ${
                      isFav ? "text-rose-500" : "text-surface-500 hover:text-rose-500"
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={toggleMute}
                      title={isMuted ? "取消静音" : "静音"}
                      className="p-1.5 rounded-full text-surface-500 hover:text-surface-900 transition-colors"
                    >
                      {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : Math.round(volume * 100)}
                      onChange={(e) => setVolume(Number(e.target.value) / 100)}
                      className="w-20 accent-primary-600"
                    />
                  </div>
                  <button
                    onClick={toggleShowPlaylist}
                    title="播放列表"
                    className="p-1.5 rounded-full text-surface-500 hover:text-surface-900 transition-colors"
                  >
                    <ListMusic className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <PlaylistModal isOpen={showPlaylist} onClose={toggleShowPlaylist} />
    </>
  );
}
