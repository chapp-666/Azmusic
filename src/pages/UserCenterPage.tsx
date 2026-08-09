import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LogIn, Heart, Disc3, Mic2, Music } from "lucide-react";
import { useUserStore, useAlbumStore, usePlayerStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { formatTime } from "@/lib/utils";

type TabKey = "tracks" | "albums" | "artists";

export function UserCenterPage() {
  const { user, isLoggedIn } = useUserStore();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<TabKey>(searchParams.get("tab") === "favorites" ? "tracks" : "tracks");
  const { getTrackById, getAlbumById, getArtistById } = useAlbumStore();
  const { play, currentTrack, togglePlay } = usePlayerStore();

  if (!isLoggedIn || !user) {
    return (
      <div className="max-w-md mx-auto py-24 text-center">
        <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-primary-100 flex items-center justify-center">
          <Music className="w-10 h-10 text-primary-500" />
        </div>
        <h1 className="text-2xl font-bold text-surface-900">登录后查看个人中心</h1>
        <p className="text-sm text-surface-500 mt-2 mb-8">登录后可收藏歌曲、专辑和关注歌手</p>
        <Link to="/login" className="btn-primary gap-2">
          <LogIn className="w-4 h-4" />
          立即登录
        </Link>
      </div>
    );
  }

  const favTracks = user.favorites.tracks
    .map((id) => getTrackById(id))
    .filter((t): t is NonNullable<typeof t> => !!t);
  const favAlbums = user.favorites.albums
    .map((id) => getAlbumById(id))
    .filter((a): a is NonNullable<typeof a> => !!a);
  const favArtists = user.favorites.artists
    .map((id) => getArtistById(id))
    .filter((a): a is NonNullable<typeof a> => !!a);

  const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode; count: number }> = [
    { key: "tracks", label: "收藏歌曲", icon: <Music className="w-4 h-4" />, count: favTracks.length },
    { key: "albums", label: "收藏专辑", icon: <Disc3 className="w-4 h-4" />, count: favAlbums.length },
    { key: "artists", label: "关注歌手", icon: <Mic2 className="w-4 h-4" />, count: favArtists.length },
  ];

  return (
    <div className="space-y-6">
      {/* 资料卡 */}
      <div className="card p-6 flex items-center gap-5">
        <img
          src={user.avatar || "/favicon.svg"}
          alt={user.nickname}
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/favicon.svg";
          }}
          className="w-20 h-20 rounded-full object-cover border-4 border-primary-100 shadow-md"
        />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-surface-900">{user.nickname}</h1>
          <p className="text-sm text-surface-500 mt-1">UID: {user.uid}</p>
          <div className="flex flex-wrap gap-1.5 mt-3">
            <span className="tag-primary">🎧 音乐爱好者</span>
            <span className="tag-secondary">普通会员</span>
          </div>
        </div>
      </div>

      {/* 收藏区 */}
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-surface-900 mb-3">
          <Heart className="w-5 h-5 text-red-500" />
          我的收藏
        </h2>
        <div className="flex gap-2 mb-4 overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-colors flex-shrink-0 ${
                tab === t.key
                  ? "bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-md"
                  : "bg-white text-surface-600 hover:bg-surface-100 shadow-sm"
              }`}
            >
              {t.icon}
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {tab === "tracks" && (
          <div className="bg-white rounded-2xl shadow-card overflow-hidden">
            {favTracks.length === 0 ? (
              <EmptyFav type="歌曲" />
            ) : (
              favTracks.map((track) => {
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
                    <span className="text-xs text-surface-400 tabular-nums hidden sm:block">
                      {formatTime(track.duration)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "albums" && (
          <div className="grid grid-cols-[repeat(auto-fill,160px)] sm:grid-cols-[repeat(auto-fill,180px)] gap-4">
            {favAlbums.length === 0 ? (
              <div className="col-span-full">
                <EmptyFav type="专辑" />
              </div>
            ) : (
              favAlbums.map((album) => (
                <Link key={album.id} to={`/album/${album.id}`} className="card-interactive group overflow-hidden">
                  <div className="relative aspect-square overflow-hidden">
                    <CoverArt
                      src={album.cover}
                      title={album.name}
                      className="group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors">
                      {album.name}
                    </p>
                    <p className="text-xs text-surface-400 mt-0.5">{album.artist}</p>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}

        {tab === "artists" && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {favArtists.length === 0 ? (
              <div className="col-span-full">
                <EmptyFav type="歌手" />
              </div>
            ) : (
              favArtists.map((artist) => (
                <Link
                  key={artist.id}
                  to={`/artist/${artist.id}`}
                  className="card-interactive group flex flex-col items-center p-5"
                >
                  <div className="w-20 h-20 rounded-full overflow-hidden mb-3">
                    <CoverArt src={artist.avatar} title={artist.name} textClassName="text-3xl" />
                  </div>
                  <p className="text-sm font-semibold text-surface-900 group-hover:text-primary-600 transition-colors">
                    {artist.name}
                  </p>
                  <p className="text-xs text-surface-400 mt-1">{artist.albums.length} 张专辑</p>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyFav({ type }: { type: string }) {
  return (
    <div className="py-16 text-center text-surface-400">
      <p className="text-4xl mb-3">💜</p>
      <p className="text-sm">还没有收藏{type},去逛逛吧</p>
      <Link to="/" className="text-sm text-primary-600 hover:underline mt-2 inline-block">
        去首页发现音乐 →
      </Link>
    </div>
  );
}
