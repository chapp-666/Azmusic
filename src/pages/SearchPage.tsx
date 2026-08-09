import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Play, Pause, Search } from "lucide-react";
import { useAlbumStore, usePlayerStore } from "@/stores";
import { CoverArt } from "@/components/common/CoverArt";
import { formatTime } from "@/lib/utils";

type TabKey = "tracks" | "albums" | "artists";

export function SearchPage() {
  const [searchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const [keyword, setKeyword] = useState(initialQ);
  const [tab, setTab] = useState<TabKey>("tracks");

  const { searchTracks, searchAlbums, searchArtists } = useAlbumStore();
  const { play, currentTrack, isPlaying, togglePlay } = usePlayerStore();

  const tracks = keyword.trim() ? searchTracks(keyword) : [];
  const albums = keyword.trim() ? searchAlbums(keyword) : [];
  const artists = keyword.trim() ? searchArtists(keyword) : [];

  const total = tracks.length + albums.length + artists.length;

  return (
    <div>
      {/* 搜索框(手机端显示,电脑端用顶部搜索框) */}
      <div className="max-w-xl mx-auto mb-6 md:hidden">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-surface-400" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setTab("tracks");
            }}
            placeholder="搜索歌曲、专辑、歌手..."
            autoFocus
            className="w-full pl-12 pr-4 py-3 rounded-full bg-white border border-surface-200 text-sm shadow-card focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100 transition-all"
          />
        </div>
      </div>

      {!keyword.trim() ? (
        <div className="py-20 text-center text-surface-400">
          <p className="text-5xl mb-4">🔍</p>
          <p>输入关键词搜索歌曲、专辑或歌手</p>
        </div>
      ) : (
        <>
          {/* 结果统计 + tab */}
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <span className="text-sm text-surface-500">共找到 {total} 条结果</span>
            <div className="flex gap-1.5">
              {[
                { key: "tracks" as TabKey, label: `歌曲 (${tracks.length})` },
                { key: "albums" as TabKey, label: `专辑 (${albums.length})` },
                { key: "artists" as TabKey, label: `歌手 (${artists.length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    tab === t.key
                      ? "bg-primary-500 text-white"
                      : "bg-white text-surface-600 hover:bg-surface-100 shadow-sm"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {tab === "tracks" && (
            <div className="bg-white rounded-2xl shadow-card overflow-hidden">
              {tracks.length === 0 ? (
                <EmptyResult />
              ) : (
                tracks.map((track) => {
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
                      <span className={`w-6 text-center ${isCurrent ? "text-primary-600" : "text-surface-400"}`}>
                        {isCurrent &&
                          (isPlaying ? (
                            <Pause className="w-4 h-4 inline text-primary-500" />
                          ) : (
                            <Play className="w-4 h-4 inline text-primary-500" />
                          ))}
                      </span>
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
              {albums.length === 0 ? (
                <div className="col-span-full">
                  <EmptyResult />
                </div>
              ) : (
                albums.map((album) => (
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
                      <p className="text-xs text-surface-400 mt-0.5">{album.artist} · {album.releaseDate}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          )}

          {tab === "artists" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {artists.length === 0 ? (
                <div className="col-span-full">
                  <EmptyResult />
                </div>
              ) : (
                artists.map((artist) => (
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
        </>
      )}
    </div>
  );
}

function EmptyResult() {
  return (
    <div className="py-16 text-center text-surface-400">
      <p className="text-4xl mb-3">😢</p>
      <p className="text-sm">没有找到相关结果</p>
    </div>
  );
}
