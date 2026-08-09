import { useState } from "react";
import { Link } from "react-router-dom";
import { Play, LayoutGrid, ExternalLink, Music2, ChevronRight } from "lucide-react";
import { useAlbumStore, usePlayerStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";

/* ===== 分类卡片 ===== */
function CategoryAlbumCard({ album }: { album: any }) {
  const { playAll } = usePlayerStore();
  return (
    <div className="card-interactive group overflow-hidden">
      <Link to={`/album/${album.id}`} className="block">
        <div className="relative aspect-square overflow-hidden">
          <CoverArt src={album.cover} title={album.name} className="group-hover:scale-105 transition-transform duration-300" />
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
          <span className="text-xs text-surface-500 truncate">{album.artist}</span>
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
  );
}

export function CategoryPage() {
  const { getAllCategories, getAlbumsByCategory } = useAlbumStore();
  const [active, setActive] = useState<string>("");
  const categories = getAllCategories();

  const activeCat = active || categories[0] || "";
  const albums = getAlbumsByCategory(activeCat);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-surface-900">
          <LayoutGrid className="w-6 h-6 text-primary-500" />
          分类
        </h1>
        <p className="text-sm text-surface-500 mt-1">按曲风与风格浏览专辑</p>
      </div>

      {/* 分类标签 */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActive(cat)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors flex-shrink-0 ${
              activeCat === cat
                ? "bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-md"
                : "bg-white text-surface-600 hover:bg-surface-100 shadow-sm"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 日韩分类:展示 Azkpop 广告窗口 */}
      {activeCat === "日韩" && (
        <a
          href="https://azkpop.azayu.top"
          target="_blank"
          rel="noopener noreferrer"
          className="group relative block rounded-2xl overflow-hidden shadow-card"
        >
          {/* 渐变背景 */}
          <div className="absolute inset-0 bg-gradient-to-r from-pink-600 via-fuchsia-500 to-purple-600" />
          <div className="absolute inset-0 bg-gradient-to-b from-white/10 to-transparent" />
          {/* 装饰音符 */}
          <div className="absolute right-10 top-1/2 -translate-y-1/2 opacity-20 hidden sm:block">
            <Music2 className="w-40 h-40 text-white" />
          </div>
          <div className="relative flex items-center justify-between gap-4 px-6 py-6 sm:px-10 sm:py-8">
            <div className="text-white">
              <p className="text-xs font-medium text-white/80 mb-1.5 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">推荐</span>
                韩流音乐专区
              </p>
              <h3 className="text-xl sm:text-2xl font-bold">想听更纯粹的韩流?</h3>
              <p className="text-sm text-white/85 mt-1.5 max-w-md">
                前往 <b>Azkpop</b> 获取更好的视听体验 — 更全的 K-POP 专辑、更流畅的播放
              </p>
              <span className="inline-flex items-center gap-1.5 mt-4 px-5 py-2.5 rounded-full bg-white text-fuchsia-600 text-sm font-bold shadow-lg group-hover:scale-105 transition-transform">
                立即前往 Azkpop
                <ChevronRight className="w-4 h-4" />
              </span>
            </div>
            <ExternalLink className="w-5 h-5 text-white/60 flex-shrink-0 hidden sm:block" />
          </div>
        </a>
      )}

      {/* 专辑列表 */}
      {albums.length === 0 ? (
        <div className="py-20 text-center text-surface-400">
          <p className="text-5xl mb-4">🎧</p>
          <p>该分类下暂无专辑</p>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,160px)] sm:grid-cols-[repeat(auto-fill,180px)] gap-4">
          {albums.map((album) => (
            <CategoryAlbumCard key={album.id} album={album} />
          ))}
        </div>
      )}
    </div>
  );
}
