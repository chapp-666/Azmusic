import { useRef } from "react";
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Shuffle,
  Repeat,
  Repeat1,
  ListMusic,
} from "lucide-react";
import { usePlayerStore, useUserStore } from "@/stores";
import { formatTime } from "@/lib/utils";
import { CoverArt } from "@/components/common/CoverArt";

/**
 * 弹出式播放器(非全屏)
 * - 点击底部播放栏封面后,从封面上方弹出浮动面板
 * - 浅色液态玻璃风格,正方形圆角封面(播放放大/暂停缩小)
 * - 底部进度条 + 播放控制器
 */
export function FullPlayer() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
    showFullPlayer,
    togglePlay,
    next,
    prev,
    seek,
    toggleMute,
    setVolume,
    toggleShuffle,
    toggleRepeat,
    toggleShowPlaylist,
    setFullPlayer,
  } = usePlayerStore();

  const { user, isLoggedIn, addFavoriteTrack, removeFavoriteTrack } = useUserStore();
  const isFav = !!currentTrack && !!user?.favorites.tracks.includes(currentTrack.id);

  const progressRef = useRef<HTMLDivElement>(null);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current || !duration) return;
    const rect = progressRef.current.getBoundingClientRect();
    const percent = (e.clientX - rect.left) / rect.width;
    seek(Math.max(0, Math.min(1, percent)) * duration);
  };

  const progress = duration ? (currentTime / duration) * 100 : 0;
  const repeatIcon = repeatMode === "one" ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />;

  const handleFav = () => {
    if (!isLoggedIn || !currentTrack) return;
    if (isFav) {
      removeFavoriteTrack(currentTrack.id);
    } else {
      addFavoriteTrack(currentTrack.id);
    }
  };

  if (!showFullPlayer || !currentTrack) return null;

  return (
    <>
      {/* 半透明遮罩(点击关闭) */}
      <div
        className="fixed inset-0 z-[55] bg-black/25 backdrop-blur-sm"
        onClick={() => setFullPlayer(false)}
        style={{ animation: "az-fade-in 0.2s ease-out" }}
      />

      {/* 浮动面板:从封面上方弹出(非全屏) */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-[60] w-[calc(100vw-32px)] max-w-md flex flex-col overflow-hidden rounded-[32px]"
        style={{
          bottom: "calc(env(safe-area-inset-bottom) + 84px)",
          maxHeight: "calc(100vh - 140px)",
          background:
            "linear-gradient(160deg, rgba(255,255,255,0.92) 0%, rgba(250,250,255,0.9) 45%, rgba(237,233,254,0.92) 100%)",
          backdropFilter: "blur(30px) saturate(160%)",
          WebkitBackdropFilter: "blur(30px) saturate(160%)",
          border: "1px solid rgba(255, 255, 255, 0.7)",
          boxShadow: "0 24px 80px rgba(124, 58, 237, 0.22), 0 2px 0 rgba(255,255,255,0.8) inset",
          animation: "az-slide-up 0.32s cubic-bezier(0.22, 1.2, 0.36, 1)",
        }}
      >
        {/* 顶部装饰光晕 */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[360px] h-[300px] rounded-full pointer-events-none"
          style={{
            background: "radial-gradient(circle, rgba(124, 58, 237, 0.18) 0%, transparent 65%)",
            filter: "blur(30px)",
          }}
        />

        {/* 顶部:返回 + 歌曲信息 */}
        <div className="relative z-10 flex items-center justify-between gap-3 px-4 pt-4 pb-2">
          <button
            onClick={() => setFullPlayer(false)}
            aria-label="返回"
            className="w-9 h-9 flex items-center justify-center rounded-full text-surface-600 hover:text-surface-900 hover:bg-surface-200/50 active:scale-95 transition-all"
          >
            <ChevronDown className="w-6 h-6" />
          </button>
          <div className="flex-1 min-w-0 text-center">
            <p className="text-sm font-semibold text-surface-900 truncate">{currentTrack.name}</p>
            <p className="text-xs text-surface-500 truncate mt-0.5">{currentTrack.artist}</p>
          </div>
          <button
            onClick={handleFav}
            title={isFav ? "取消收藏" : "收藏"}
            className="w-9 h-9 flex items-center justify-center rounded-full transition-all active:scale-95"
          >
            <Heart className={`w-5 h-5 ${isFav ? "fill-rose-500 text-rose-500" : "text-surface-500"}`} />
          </button>
        </div>

        {/* 中部:正方形圆角封面(播放放大/暂停缩小) */}
        <div className="relative flex-1 flex items-center justify-center px-8 py-4 overflow-hidden">
          <div
            className="relative w-[240px] h-[240px] p-3 rounded-[32px] flex items-center justify-center"
            style={{
              background:
                "linear-gradient(135deg, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.25) 100%)",
              backdropFilter: "blur(24px) saturate(150%)",
              WebkitBackdropFilter: "blur(24px) saturate(150%)",
              border: "1px solid rgba(255, 255, 255, 0.8)",
              boxShadow:
                "0 20px 64px rgba(124, 58, 237, 0.15), 0 0 0 1px rgba(255,255,255,0.5) inset, 0 2px 0 rgba(255,255,255,0.8) inset",
              transition: "transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)",
              transform: isPlaying ? "scale(1)" : "scale(0.9)",
            }}
          >
            <div
              className="w-full h-full rounded-[26px] overflow-hidden shadow-xl"
              style={{
                boxShadow: "0 14px 40px rgba(124, 58, 237, 0.22)",
                transition: "transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)",
                transform: isPlaying ? "scale(1)" : "scale(0.92)",
              }}
            >
              <CoverArt src={currentTrack.cover} title={currentTrack.name} className="rounded-[26px]" />
            </div>
          </div>
        </div>

        {/* 底部:进度条 + 控制器 */}
        <div className="relative z-10 px-5 pt-2 pb-[max(env(safe-area-inset-bottom),16px)]">
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-surface-500 tabular-nums w-9 text-right">{formatTime(currentTime)}</span>
            <div
              ref={progressRef}
              onClick={handleProgressClick}
              className="flex-1 h-1.5 bg-surface-200/80 rounded-full cursor-pointer group relative"
            >
              <div
                className="absolute left-0 top-0 h-full bg-gradient-to-r from-primary-400 to-primary-500 rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-[11px] text-surface-500 tabular-nums w-9">{formatTime(duration || currentTrack.duration)}</span>
          </div>

          <div className="flex items-center justify-between mt-3">
            <div className="flex items-center gap-1 flex-1">
              <button
                onClick={toggleShuffle}
                title="随机播放"
                className={`p-2 rounded-full transition-colors ${isShuffle ? "text-primary-600" : "text-surface-500 hover:text-surface-800"}`}
              >
                <Shuffle className="w-5 h-5" />
              </button>
              <button
                onClick={prev}
                title="上一首"
                className="p-2 rounded-full text-surface-600 hover:text-surface-900 active:scale-95 transition-all"
              >
                <SkipBack className="w-7 h-7" />
              </button>
            </div>

            <button
              onClick={togglePlay}
              title={isPlaying ? "暂停" : "播放"}
              className="w-[64px] h-[64px] rounded-full bg-gradient-to-br from-primary-400 to-primary-600 text-white flex items-center justify-center shadow-lg shadow-primary-300/50 hover:scale-105 active:scale-95 transition-all duration-200"
            >
              {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
            </button>

            <div className="flex items-center gap-1 flex-1 justify-end">
              <button
                onClick={next}
                title="下一首"
                className="p-2 rounded-full text-surface-600 hover:text-surface-900 active:scale-95 transition-all"
              >
                <SkipForward className="w-7 h-7" />
              </button>
              <button
                onClick={toggleRepeat}
                title={repeatMode === "off" ? "循环:关" : repeatMode === "all" ? "循环:全部" : "循环:单曲"}
                className={`p-2 rounded-full transition-colors ${repeatMode !== "off" ? "text-primary-600" : "text-surface-500 hover:text-surface-800"}`}
              >
                {repeatIcon}
              </button>
            </div>
          </div>

          {/* 辅助行:音量 + 列表 */}
          <div className="flex items-center justify-between mt-2">
            <div className="flex items-center gap-1">
              <button
                onClick={toggleMute}
                title={isMuted ? "取消静音" : "静音"}
                className="p-2 rounded-full text-surface-500 hover:text-surface-800 transition-colors"
              >
                {isMuted || volume === 0 ? (
                  <span className="text-sm font-medium">🔇</span>
                ) : (
                  <span className="text-sm font-medium">🔊</span>
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : Math.round(volume * 100)}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
                className="w-20 accent-primary-500"
              />
            </div>
            <button
              onClick={toggleShowPlaylist}
              title="播放列表"
              className="p-2 rounded-full text-surface-500 hover:text-surface-800 active:scale-95 transition-colors"
            >
              <ListMusic className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes az-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes az-slide-up {
          from { opacity: 0; transform: translate(-50%, 40px) scale(0.95); }
          to { opacity: 1; transform: translate(-50%, 0) scale(1); }
        }
      `}</style>
    </>
  );
}
