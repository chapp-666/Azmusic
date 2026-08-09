import { Play, Pause, Trash2 } from "lucide-react";
import { usePlayerStore } from "@/stores";
import { formatTime } from "@/lib/utils";
import { Modal } from "@/components/common/Modal";
import { CoverArt } from "@/components/common/CoverArt";

interface PlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PlaylistModal({ isOpen, onClose }: PlaylistModalProps) {
  const { playlist, currentTrack, isPlaying, play, togglePlay, removeFromPlaylist, clearPlaylist } =
    usePlayerStore();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`播放列表 (${playlist.length})`}
      maxWidth="max-w-xl"
    >
      <div className="p-4">
        {playlist.length === 0 ? (
          <div className="py-16 text-center text-surface-400">
            <p className="text-4xl mb-3">🎵</p>
            <p className="text-sm">播放列表为空,去专辑里点一首歌吧</p>
          </div>
        ) : (
          <>
            <div className="flex justify-end mb-2">
              <button
                onClick={clearPlaylist}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-red-500 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                清空列表
              </button>
            </div>
            <ul className="space-y-1 max-h-[50vh] overflow-y-auto">
              {playlist.map((track) => {
                const isCurrent = track.id === currentTrack?.id;
                return (
                  <li key={track.id}>
                    <div
                      className={`group flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                        isCurrent ? "bg-primary-50" : "hover:bg-surface-50"
                      }`}
                      onClick={() => play(track)}
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0">
                        <CoverArt src={track.cover} title={track.name} textClassName="text-base" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            isCurrent ? "text-primary-600" : "text-surface-800"
                          }`}
                        >
                          {track.name}
                        </p>
                        <p className="text-xs text-surface-400 truncate">
                          {track.artist} · {track.albumName}
                        </p>
                      </div>
                      <span className="text-xs text-surface-400 tabular-nums">
                        {formatTime(track.duration)}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isCurrent && isPlaying) {
                            togglePlay();
                          }
                          removeFromPlaylist(track.id);
                        }}
                        title="从列表移除"
                        className="p-1.5 rounded-lg text-surface-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      {isCurrent &&
                        (isPlaying ? (
                          <Pause className="w-4 h-4 text-primary-500 flex-shrink-0" />
                        ) : (
                          <Play className="w-4 h-4 text-primary-500 flex-shrink-0" />
                        ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
