import { useState } from "react";
import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import { useAlbumStore, usePlayerStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";

type SortBy = "popularity" | "releaseDate";

export function AlbumListPage() {
  const { sortAlbums } = useAlbumStore();
  const { playAll } = usePlayerStore();
  const [sortBy, setSortBy] = useState<SortBy>("popularity");
  const [order, setOrder] = useState<"desc" | "asc">("desc");

  const albums = sortAlbums(sortBy, order);

  const toggleOrder = () => setOrder((o) => (o === "desc" ? "asc" : "desc"));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">全部专辑</h1>
          <p className="text-sm text-surface-500 mt-1">共 {albums.length} 张专辑</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-surface-100 p-1">
            <button
              onClick={() => setSortBy("popularity")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                sortBy === "popularity" ? "bg-white text-primary-600 shadow-sm" : "text-surface-500"
              }`}
            >
              按热度
            </button>
            <button
              onClick={() => setSortBy("releaseDate")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                sortBy === "releaseDate" ? "bg-white text-primary-600 shadow-sm" : "text-surface-500"
              }`}
            >
              按发行时间
            </button>
          </div>
          <button
            onClick={toggleOrder}
            className="px-3 py-2 rounded-lg bg-surface-100 text-xs font-medium text-surface-600 hover:bg-surface-200 transition-colors"
          >
            {order === "desc" ? "↓ 降序" : "↑ 升序"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,160px)] sm:grid-cols-[repeat(auto-fill,180px)] gap-4">
        {albums.map((album) => (
          <div key={album.id} className="card-interactive group overflow-hidden">
            <Link to={`/album/${album.id}`} className="block">
              <div className="relative aspect-square overflow-hidden">
                <CoverArt
                  src={album.cover}
                  title={album.name}
                  className="group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
              </div>
            </Link>
            <div className="p-3">
              <Link
                to={`/album/${album.id}`}
                className="block text-sm font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors"
              >
                {album.name}
              </Link>
              <div className="flex items-center justify-between mt-1">
                <Link
                  to={`/artist/${album.artistId}`}
                  className="text-xs text-surface-500 truncate hover:text-primary-600 transition-colors"
                >
                  {album.artist}
                </Link>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    playAll(album.tracks, { x: e.clientX, y: e.clientY });
                  }}
                  title="播放全部"
                  className="w-7 h-7 rounded-full bg-primary-500 text-white flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-all hover:scale-110"
                >
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
