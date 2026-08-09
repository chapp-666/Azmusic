import { Link } from "react-router-dom";
import { useAlbumStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { formatCount } from "@/lib/utils";

export function ArtistListPage() {
  const { artists } = useAlbumStore();

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-surface-900">歌手</h1>
        <p className="text-sm text-surface-500 mt-1">共 {artists.length} 位歌手</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {artists.map((artist) => (
          <Link
            key={artist.id}
            to={`/artist/${artist.id}`}
            className="card-interactive group flex flex-col items-center p-5"
          >
            <div className="w-24 h-24 rounded-full overflow-hidden mb-3 relative">
              <CoverArt
                src={artist.avatar}
                title={artist.name}
                className="group-hover:scale-105 transition-transform duration-300"
                textClassName="text-4xl"
              />
            </div>
            <p className="text-sm font-semibold text-surface-900 group-hover:text-primary-600 transition-colors">
              {artist.name}
            </p>
            <p className="text-xs text-surface-400 mt-1">{formatCount(artist.fans)} 粉丝</p>
            <p className="text-xs text-surface-400 mt-0.5">{artist.albums.length} 张专辑</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
