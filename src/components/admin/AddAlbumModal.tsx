import { useState, useEffect } from "react";
import { Plus, Trash2, Save } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { useAlbumStore, CATEGORIES } from "@/stores";
import type { Album, Track } from "@/types";

interface TrackDraft {
  name: string;
  duration: number;
  fileName: string; // 音频文件名(不含扩展名),为空则默认取歌名
}

interface AddAlbumModalProps {
  isOpen: boolean;
  onClose: () => void;
  album?: Album | null;
}

function fileNameFromUrl(url: string): string {
  const base = url.split("/").pop() || "";
  return base.replace(/\.(mp3|flac|m4a|ogg|wav|aac)$/i, "");
}

export function AddAlbumModal({ isOpen, onClose, album }: AddAlbumModalProps) {
  const { addAlbum, updateAlbum, artists, addArtist } = useAlbumStore();

  const [name, setName] = useState("");
  const [artist, setArtist] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [type, setType] = useState<Album["type"]>("full");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState("");
  const [popularity, setPopularity] = useState(50);
  const [tracks, setTracks] = useState<TrackDraft[]>([]);
  const [error, setError] = useState("");

  // 打开时初始化表单
  useEffect(() => {
    if (!isOpen) return;
    setError("");
    if (album) {
      setName(album.name);
      setArtist(album.artist);
      setReleaseDate(album.releaseDate);
      setType(album.type);
      setCategory(album.category || "");
      setDescription(album.description || "");
      setCover(album.cover || "");
      setPopularity(album.popularity);
      setTracks(
        album.tracks.map((t) => ({
          name: t.name,
          duration: t.duration,
          fileName: fileNameFromUrl(t.audioUrl),
        })),
      );
    } else {
      setName("");
      setArtist("");
      setReleaseDate("");
      setType("full");
      setCategory("");
      setDescription("");
      setCover("");
      setPopularity(50);
      setTracks([{ name: "", duration: 180, fileName: "" }]);
    }
  }, [isOpen, album]);

  const updateTrackRow = (index: number, patch: Partial<TrackDraft>) => {
    setTracks((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError("请填写专辑名称");
      return;
    }
    if (!artist.trim()) {
      setError("请填写歌手名称");
      return;
    }
    if (tracks.length === 0 || tracks.every((t) => !t.name.trim())) {
      setError("请至少填写一首歌曲");
      return;
    }

    // 歌手匹配:已有歌手沿用其 id,新歌手自动创建
    const artistName = artist.trim();
    const existing = artists.find((a) => a.name === artistName);
    let artistId = existing?.id || "";
    if (!artistId) {
      artistId = `artist-${Date.now()}`;
      addArtist({
        id: artistId,
        name: artistName,
        avatar: "",
        bio: "",
        fans: 0,
        albums: [],
      });
    }

    const id = album ? album.id : `album-${Date.now()}`;
    const now = new Date().toISOString().slice(0, 10);

    const trackList: Track[] = tracks
      .filter((t) => t.name.trim())
      .map((t, i) => {
        const fileName = (t.fileName.trim() || t.name.trim());
        return {
          id: album?.tracks[i]?.id || `track-${id}-${i + 1}`,
          name: t.name.trim(),
          artist: artistName,
          artistId,
          albumId: id,
          albumName: name.trim(),
          duration: Math.max(1, Math.floor(Number(t.duration)) || 180),
          audioUrl: `/assets/albums/${id}/${fileName}.mp3`,
          cover: cover.trim(),
        };
      });

    const albumData: Album = {
      id,
      name: name.trim(),
      artist: artistName,
      artistId,
      cover: cover.trim(),
      releaseDate: releaseDate || now,
      type,
      category: category || undefined,
      tracks: trackList,
      description: description.trim() || undefined,
      isPublished: album ? album.isPublished : true,
      createdAt: album ? album.createdAt : now,
      popularity: Math.max(0, Math.min(999, Math.floor(Number(popularity)) || 0)),
    };

    if (album) {
      updateAlbum(album.id, albumData);
    } else {
      addAlbum(albumData);
    }
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={album ? "编辑专辑" : "新增专辑"} maxWidth="max-w-2xl">
      <div className="p-6 space-y-4">
        {error && (
          <div className="px-4 py-3 rounded-lg bg-red-50 text-red-500 text-sm">{error}</div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">专辑名称 *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如: 叶惠美"
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">歌手 *</label>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="如: 周杰伦(不存在则自动创建)"
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">发行日期</label>
            <input
              type="date"
              value={releaseDate}
              onChange={(e) => setReleaseDate(e.target.value)}
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">专辑类型</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as Album["type"])}
              className="input"
            >
              <option value="full">正式专辑</option>
              <option value="mini">迷你专辑</option>
              <option value="single">单曲</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">分类</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              <option value="">未分类</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">热度 (0-999)</label>
            <input
              type="number"
              value={popularity}
              onChange={(e) => setPopularity(Number(e.target.value))}
              min={0}
              max={999}
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">封面 URL (可选)</label>
            <input
              type="text"
              value={cover}
              onChange={(e) => setCover(e.target.value)}
              placeholder="/assets/albums/album-x/cover.jpg"
              className="input"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-surface-800 mb-1.5">专辑简介</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="专辑介绍(可选)"
            className="input resize-none"
          />
        </div>

        {/* 歌曲列表编辑 */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-semibold text-surface-800">歌曲列表</label>
            <button
              type="button"
              onClick={() => setTracks((rows) => [...rows, { name: "", duration: 180, fileName: "" }])}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-50 text-primary-600 text-xs font-medium hover:bg-primary-100 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              添加歌曲
            </button>
          </div>
          <div className="space-y-2">
            {tracks.map((row, index) => (
              <div key={index} className="flex items-center gap-2">
                <span className="w-6 text-center text-xs text-surface-400 tabular-nums">{index + 1}</span>
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) => updateTrackRow(index, { name: e.target.value })}
                  placeholder="歌名 *"
                  className="input flex-1"
                />
                <input
                  type="text"
                  value={row.fileName}
                  onChange={(e) => updateTrackRow(index, { fileName: e.target.value })}
                  placeholder="文件名(默认=歌名)"
                  className="input w-36 hidden sm:block"
                />
                <input
                  type="number"
                  value={row.duration}
                  onChange={(e) => updateTrackRow(index, { duration: Number(e.target.value) })}
                  placeholder="秒"
                  className="input w-20"
                  title="时长(秒)"
                />
                <button
                  type="button"
                  onClick={() => setTracks((rows) => rows.filter((_, i) => i !== index))}
                  className="p-2 rounded-lg text-surface-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <p className="text-xs text-surface-400 mt-2">
            音频文件请放入 public/assets/albums/&lt;专辑id&gt;/&lt;文件名&gt;.mp3
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-surface-100">
          <button onClick={onClose} className="btn-ghost">
            取消
          </button>
          <button onClick={handleSave} className="btn-primary gap-2">
            <Save className="w-4 h-4" />
            保存
          </button>
        </div>
      </div>
    </Modal>
  );
}
