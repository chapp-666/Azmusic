import { useState } from "react";
import { Link } from "react-router-dom";
import {
  LayoutDashboard,
  Disc3,
  Mic2,
  GalleryHorizontal,
  Plus,
  Upload,
  Loader2,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Save,
  AlertTriangle,
  Settings,
  Sparkles,
} from "lucide-react";
import { useAlbumStore, useUserStore, CATEGORIES } from "@/stores";
import { listFileIds, getFile, uploadFileToServer } from "@/utils/fileStorage";
import { getDeepSeekKey, saveDeepSeekKey, searchAlbumInfo, searchAlbumByTrack, generateAlbumDescription, generateArtistBio, generateAnnouncementTitles, classifyAlbumWithAI, type AnnouncementTitles } from "@/utils/musicMetadata";
import { organizeAlbumsWithAI } from "@/utils/aiOrganize";
import { AddAlbumModal } from "@/components/admin/AddAlbumModal";
import { ImportSongsModal } from "@/components/admin/ImportSongsModal";
import { Modal } from "@/components/common/Modal";
import { CoverArt } from "@/components/common/CoverArt";
import type { Album, Artist, Announcement } from "@/types";

type AdminTab = "dashboard" | "albums" | "artists" | "recommend" | "settings";

const TABS: Array<{ key: AdminTab; label: string; icon: React.ReactNode }> = [
  { key: "dashboard", label: "数据概览", icon: <LayoutDashboard className="w-4 h-4" /> },
  { key: "albums", label: "专辑管理", icon: <Disc3 className="w-4 h-4" /> },
  { key: "artists", label: "歌手管理", icon: <Mic2 className="w-4 h-4" /> },
  { key: "recommend", label: "轮播管理", icon: <GalleryHorizontal className="w-4 h-4" /> },
  { key: "settings", label: "设置", icon: <Settings className="w-4 h-4" /> },
];

export function AdminDashboard() {
  const { user, isLoggedIn } = useUserStore();
  const [tab, setTab] = useState<AdminTab>("dashboard");

  // 管理后台仅 uid=1 管理员可访问
  if (!isLoggedIn || !user || user.uid !== "1") {
    return (
      <div className="max-w-md mx-auto py-24 text-center">
        <div className="w-20 h-20 mx-auto mb-5 rounded-full bg-amber-100 flex items-center justify-center">
          <AlertTriangle className="w-9 h-9 text-amber-500" />
        </div>
        <h1 className="text-2xl font-bold text-surface-900">无访问权限</h1>
        <p className="text-sm text-surface-500 mt-2 mb-7">管理后台仅管理员可用,当前账号无权访问</p>
        <Link to="/" className="btn-primary">
          返回首页
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-surface-900">管理后台</h1>
        <p className="text-sm text-surface-500 mt-1">
          管理专辑、歌手与轮播内容,改动实时生效并保存在本地(重置可恢复默认数据)
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto scrollbar-hide">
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
            {t.label}
          </button>
        ))}
      </div>

      {tab === "dashboard" && <DashboardTab />}
      {tab === "albums" && <AlbumsTab />}
      {tab === "artists" && <ArtistsTab />}
      {tab === "recommend" && <RecommendTab />}
      {tab === "settings" && <SettingsTab />}
    </div>
  );
}

/* ==================== 数据概览 ==================== */
function StatCard({ label, value, sub, color }: { label: string; value: number; sub?: string; color: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-surface-500">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${color}`}>{value}</p>
      {sub && <p className="text-xs text-surface-400 mt-1">{sub}</p>}
    </div>
  );
}

function DashboardTab() {
  const { albums, tracks, artists, announcements, getHotTracks, resetData } = useAlbumStore();
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState("");
  const published = albums.filter((a) => a.isPublished).length;
  const unpublished = albums.length - published;
  const hotTracks = getHotTracks(10);
  const maxPopularity = Math.max(
    1,
    ...hotTracks.map((t) => albums.find((a) => a.id === t.albumId)?.popularity ?? 0),
  );

  const handleReset = () => {
    if (window.confirm("确定重置所有数据为默认内容吗?此操作不可撤销。")) {
      resetData();
    }
  };

  /** 将本机 IndexedDB 中已导入的音频全部上传到服务器(手机端/其他设备可播放) */
  const syncAudioToServer = async () => {
    setSyncing(true);
    setSyncResult("");
    try {
      const ids = await listFileIds();
      if (ids.length === 0) {
        setSyncResult("本机没有找到已导入的音频(IndexedDB 为空)");
        setSyncing(false);
        return;
      }
      let uploaded = 0;
      let failed = 0;
      for (const id of ids) {
        const blob = await getFile(id);
        if (blob) {
          const ok = await uploadFileToServer(id, blob);
          if (ok) uploaded++;
          else failed++;
        }
      }
      setSyncResult(
        `同步完成:本机 ${ids.length} 个音频,成功上传 ${uploaded} 个,失败 ${failed} 个` +
          (failed > 0 ? "(请检查服务器跨域配置,允许 azmusic.azayu.top 访问)" : ""),
      );
    } catch {
      setSyncResult("同步失败,请稍后重试");
    }
    setSyncing(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="专辑总数" value={albums.length} sub={`已发布 ${published} · 未发布 ${unpublished}`} color="text-primary-600" />
        <StatCard label="歌曲总数" value={tracks.length} sub="含未发布专辑曲目" color="text-emerald-600" />
        <StatCard label="歌手总数" value={artists.length} sub="入驻歌手" color="text-amber-600" />
        <StatCard label="轮播公告" value={announcements.length} sub="首页 Banner" color="text-rose-600" />
      </div>

      <div className="card p-6">
        <h2 className="text-lg font-bold text-surface-900 mb-4">热门歌曲 Top 10</h2>
        <div className="space-y-3">
          {hotTracks.map((track, index) => {
            const album = albums.find((a) => a.id === track.albumId);
            const pct = album ? Math.round((album.popularity / maxPopularity) * 100) : 50;
            return (
              <div key={track.id} className="flex items-center gap-3">
                <span className="w-6 text-center text-sm font-bold text-surface-400 tabular-nums">{index + 1}</span>
                <div className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0">
                  <CoverArt src={track.cover} title={track.name} textClassName="text-sm" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-medium text-surface-800 truncate">{track.name}</p>
                    <p className="text-xs text-surface-400 flex-shrink-0 ml-2">{track.artist}</p>
                  </div>
                  <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-primary-400 to-primary-600 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Upload className="w-5 h-5 text-purple-500" />
          <div>
            <p className="text-sm font-semibold text-surface-800">同步音频到服务器</p>
            <p className="text-xs text-surface-400">把本机浏览器中已导入的音频上传到服务器,手机端/其他设备即可播放</p>
            {syncResult && <p className="text-xs text-purple-600 mt-1">{syncResult}</p>}
          </div>
        </div>
        <button
          onClick={syncAudioToServer}
          disabled={syncing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-50 text-purple-600 text-sm font-medium hover:bg-purple-100 transition-colors flex-shrink-0 disabled:opacity-50"
        >
          {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {syncing ? "同步中..." : "同步到服务器"}
        </button>
      </div>

      <div className="card p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <div>
            <p className="text-sm font-semibold text-surface-800">恢复默认数据</p>
            <p className="text-xs text-surface-400">清除所有管理改动,恢复内置的 10 位歌手 / 20 张专辑</p>
          </div>
        </div>
        <button
          onClick={handleReset}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-50 text-red-500 text-sm font-medium hover:bg-red-100 transition-colors flex-shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          重置数据
        </button>
      </div>
    </div>
  );
}

/* ==================== 专辑管理 ==================== */
function AlbumsTab() {
  const { albums, deleteAlbum, togglePublish } = useAlbumStore();
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [organizing, setOrganizing] = useState(false);
  const [orgResult, setOrgResult] = useState("");
  const [editingAlbum, setEditingAlbum] = useState<Album | null>(null);
  const [sortBy, setSortBy] = useState<"popularity" | "releaseDate">("popularity");

  const sorted = [...albums].sort((a, b) => {
    if (sortBy === "popularity") return b.popularity - a.popularity;
    return b.releaseDate.localeCompare(a.releaseDate);
  });

  const handleDelete = (album: Album) => {
    if (window.confirm(`确定删除专辑《${album.name}》吗?将同时删除其 ${album.tracks.length} 首歌曲。`)) {
      deleteAlbum(album.id);
    }
  };

  const openAdd = () => {
    setEditingAlbum(null);
    setShowModal(true);
  };

  const openEdit = (album: Album) => {
    setEditingAlbum(album);
    setShowModal(true);
  };

  /** AI 整理:缺封面的联网搜索补封面,缺简介的用 DeepSeek 生成 */
  const organizeAlbums = async () => {
    const { updateAlbum } = useAlbumStore.getState();
    const apiKey = getDeepSeekKey();
    if (!apiKey) {
      setOrgResult("未配置 DeepSeek API Key,仅进行 iTunes 联网搜索补封面,简介需手动填写");
    }
    setOrganizing(true);
    setOrgResult("");
    let coverFixed = 0;
    let descFixed = 0;
    let catFixed = 0;
    for (const album of [...albums]) {
      if (!album.cover) {
        try {
          const info = await searchAlbumInfo(album.name, album.artist);
          if (info?.coverUrl) {
            updateAlbum(album.id, { cover: info.coverUrl });
            coverFixed++;
          }
        } catch {
          /* ignore */
        }
      }
      if (!album.description && apiKey) {
        const desc = await generateAlbumDescription(album.name, album.artist, apiKey);
        if (desc) {
          updateAlbum(album.id, { description: desc });
          descFixed++;
        }
      }
      // AI 自动分类:未分类的专辑根据专辑/歌曲信息判断曲风
      if (!album.category && apiKey) {
        const trackNames = album.tracks.slice(0, 8).map((t) => t.name).filter(Boolean).join("、");
        const ctx = `专辑: ${album.name}\n歌手: ${album.artist}\n曲目: ${trackNames || "无"}`;
        const cat = await classifyAlbumWithAI(ctx, apiKey);
        if (cat) {
          updateAlbum(album.id, { category: cat });
          catFixed++;
        }
      }
    }
    // ===== AI 批量整理:专辑名(杜绝"未命名专辑") + 主题色封面 + 同名专辑合并 =====
    let renamedCount = 0;
    let mergedCount = 0;
    const placeholders = ["未命名专辑", "未知专辑", "未知名专辑"];
    const aiResults = apiKey
      ? await organizeAlbumsWithAI(
          albums.map((a) => ({
            id: a.id,
            name: a.name,
            artist: a.artist,
            tracks: a.tracks.map((t) => t.name),
          })),
          apiKey,
        )
      : null;

    if (aiResults) {
      const byId = new Map(aiResults.map((r) => [r.id, r]));
      for (const album of albums) {
        const r = byId.get(album.id);
        if (!r) continue;
        const isPlaceholder = !album.name.trim() || placeholders.some((p) => album.name.includes(p));
        const newName = (r.name || album.name).trim();
        // 1) 改名:占位名(未命名专辑)必改,其余按 AI 推断修正
        if (isPlaceholder || (newName && newName !== album.name)) {
          updateAlbum(album.id, {
            name: newName,
            tracks: album.tracks.map((t) => ({ ...t, albumName: newName })),
          });
          renamedCount++;
        }
        // 2) 主题色封面:仍无封面的专辑使用 AI 推荐渐变色
        if (!album.cover) {
          updateAlbum(album.id, { cover: `grad:${r.colors[0]},${r.colors[1]}` });
          coverFixed++;
        }
      }

      // 3) 合并同歌手同名专辑(改名后):保留首张,tracks 合并去重,其余删除
      const state = useAlbumStore.getState();
      const groups = new Map<string, Album[]>();
      for (const a of state.albums) {
        const key = `${a.artistId}||${a.name}`;
        groups.set(key, [...(groups.get(key) || []), a]);
      }
      for (const group of groups.values()) {
        if (group.length <= 1) continue;
        const keep = group[0];
        const mergedTracks = [...keep.tracks];
        for (const dup of group.slice(1)) {
          for (const t of dup.tracks) {
            if (!mergedTracks.some((x) => x.id === t.id || x.name === t.name)) {
              mergedTracks.push(t);
            }
          }
        }
        updateAlbum(keep.id, { tracks: mergedTracks });
        for (const dup of group.slice(1)) {
          deleteAlbum(dup.id);
        }
        mergedCount += group.length - 1;
      }
    }

    setOrganizing(false);
    setOrgResult(
      `AI 整理完成:修正专辑名 ${renamedCount} 张,合并同名专辑 ${mergedCount} 组,补全封面 ${coverFixed} 张,生成简介 ${descFixed} 个,自动分类 ${catFixed} 个` +
        (apiKey ? "" : "(未配置 API Key,专辑名/封面/简介未自动整理)"),
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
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
          <span className="text-sm text-surface-400">共 {albums.length} 张</span>
        </div>
        <button onClick={openAdd} className="btn-primary gap-2">
          <Plus className="w-4 h-4" />
          新增专辑
        </button>
        <button
          onClick={() => setShowImport(true)}
          className="px-4 py-2 rounded-xl text-sm font-medium bg-purple-500 text-white hover:bg-purple-600 transition-colors gap-2 flex items-center"
        >
          <Upload className="w-4 h-4" />
          批量导入
        </button>
        <button
          onClick={organizeAlbums}
          disabled={organizing}
          className="px-4 py-2 rounded-xl text-sm font-medium bg-purple-100 text-purple-700 hover:bg-purple-200 transition-colors gap-2 flex items-center disabled:opacity-50"
        >
          {organizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {organizing ? "整理中..." : "AI 整理"}
        </button>
      </div>
      {orgResult && (
        <p className="flex items-center gap-1.5 text-xs text-purple-600 mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          {orgResult}
        </p>
      )}

      <div className="bg-white rounded-2xl shadow-card overflow-hidden">
        <div className="hidden md:grid grid-cols-[56px_1fr_140px_120px_100px_90px_150px] gap-4 items-center px-5 py-3 text-xs text-surface-400 border-b border-surface-100">
          <span>封面</span>
          <span>专辑 / 歌手</span>
          <span>分类</span>
          <span>发行日期</span>
          <span>热度</span>
          <span>状态</span>
          <span className="text-right">操作</span>
        </div>
        {sorted.map((album) => (
          <div
            key={album.id}
            className="grid grid-cols-2 md:grid-cols-[56px_1fr_140px_120px_100px_90px_150px] gap-4 items-center px-5 py-3 border-b border-surface-50 hover:bg-surface-50/60 transition-colors"
          >
            <div className="w-12 h-12 rounded-lg overflow-hidden">
              <CoverArt src={album.cover} title={album.name} textClassName="text-base" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-surface-900 truncate">{album.name}</p>
              <p className="text-xs text-surface-400 truncate">{album.artist} · {album.tracks.length} 首</p>
            </div>
            {/* 分类快捷设置 */}
            <select
              value={album.category || ""}
              onChange={(e) => {
                useAlbumStore.getState().updateAlbum(album.id, { category: e.target.value || undefined });
              }}
              className="input !py-1 text-xs w-full"
              title="设置分类"
            >
              <option value="">未分类</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="text-xs text-surface-500">{album.releaseDate}</span>
            <span className="text-xs text-surface-500 tabular-nums">{album.popularity}</span>
            <span>
              {album.isPublished ? (
                <span className="tag bg-emerald-50 text-emerald-600">已发布</span>
              ) : (
                <span className="tag bg-surface-100 text-surface-500">未发布</span>
              )}
            </span>
            <div className="flex items-center gap-1 justify-end">
              <button
                onClick={() => openEdit(album)}
                title="编辑"
                className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
              >
                <Edit className="w-4 h-4" />
              </button>
              <button
                onClick={() => togglePublish(album.id)}
                title={album.isPublished ? "下架" : "上架"}
                className="p-1.5 rounded-lg text-surface-400 hover:text-amber-600 hover:bg-amber-50 transition-colors"
              >
                {album.isPublished ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                onClick={() => handleDelete(album)}
                title="删除"
                className="p-1.5 rounded-lg text-surface-400 hover:text-red-500 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <AddAlbumModal isOpen={showModal} onClose={() => setShowModal(false)} album={editingAlbum} />
      <ImportSongsModal isOpen={showImport} onClose={() => setShowImport(false)} />
    </div>
  );
}

/* ==================== 歌手管理 ==================== */
function ArtistsTab() {
  const { artists, updateArtist } = useAlbumStore();
  const [editing, setEditing] = useState<Artist | null>(null);
  const [organizing, setOrganizing] = useState(false);
  const [orgResult, setOrgResult] = useState("");

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [fans, setFans] = useState(0);
  const [avatar, setAvatar] = useState("");

  const openEdit = (artist: Artist) => {
    setEditing(artist);
    setName(artist.name);
    setBio(artist.bio);
    setFans(artist.fans);
    setAvatar(artist.avatar);
  };

  const handleSave = () => {
    if (!editing) return;
    if (!name.trim()) return;
    updateArtist(editing.id, {
      name: name.trim(),
      bio: bio.trim(),
      fans: Math.max(0, Math.floor(fans) || 0),
      avatar: avatar.trim(),
    });
    setEditing(null);
  };

  /** AI 整理:先规范化歌手(同名合并/分隔符拆分),再缺头像的联网搜索补头像、缺简介的用 DeepSeek 生成 */
  const organizeArtists = async () => {
    const { updateArtist: upd, normalizeArtists } = useAlbumStore.getState();
    // 第一步:歌手规范化 - 同名合并、带分隔符("A / B")的拆分成独立歌手
    const norm = normalizeArtists();
    const apiKey = getDeepSeekKey();
    if (!apiKey) {
      setOrgResult("未配置 DeepSeek API Key,仅进行 iTunes 联网搜索补头像,简介需手动填写");
    }
    setOrganizing(true);
    setOrgResult(`歌手规范化完成:合并 ${norm.merged} 个,拆分 ${norm.split} 个,删除无歌曲歌手 ${norm.removed} 个`);
    let avatarFixed = 0;
    let bioFixed = 0;
    // 使用规范化后的歌手列表
    const currentArtists = useAlbumStore.getState().artists;
    for (const artist of [...currentArtists]) {
      if (!artist.avatar) {
        try {
          // 用 iTunes 搜索该歌手的专辑封面作为头像
          const info = await searchAlbumInfo("", artist.name);
          if (info?.coverUrl) {
            upd(artist.id, { avatar: info.coverUrl });
            avatarFixed++;
          }
        } catch {
          /* ignore */
        }
      }
      if (!artist.bio && apiKey) {
        const desc = await generateArtistBio(artist.name, apiKey);
        if (desc) {
          upd(artist.id, { bio: desc });
          bioFixed++;
        }
      }
    }
    setOrganizing(false);
    setOrgResult(`歌手规范化完成:合并 ${norm.merged} 个,拆分 ${norm.split} 个,删除无歌曲歌手 ${norm.removed} 个;AI 整理:补全头像 ${avatarFixed} 位,生成简介 ${bioFixed} 位`);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm text-surface-400">共 {artists.length} 位歌手,新歌手可在「专辑管理」新增专辑时自动创建</p>
        <button
          onClick={organizeArtists}
          disabled={organizing}
          className="px-4 py-2 rounded-xl text-sm font-medium bg-purple-100 text-purple-700 hover:bg-purple-200 transition-colors gap-2 flex items-center disabled:opacity-50"
        >
          {organizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {organizing ? "整理中..." : "AI 整理"}
        </button>
      </div>
      {orgResult && (
        <p className="flex items-center gap-1.5 text-xs text-purple-600 mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          {orgResult}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {artists.map((artist) => (
          <div key={artist.id} className="card p-4 flex items-center gap-4">
            <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0">
              <CoverArt src={artist.avatar} title={artist.name} textClassName="text-2xl" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-surface-900 truncate">{artist.name}</p>
              <p className="text-xs text-surface-400 mt-0.5">
                {artist.fans.toLocaleString()} 粉丝 · {artist.albums.length} 张专辑
              </p>
            </div>
            <button
              onClick={() => openEdit(artist)}
              className="p-2 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
              title="编辑"
            >
              <Edit className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title="编辑歌手" maxWidth="max-w-md">
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">歌手名称</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">粉丝数</label>
            <input
              type="number"
              value={fans}
              onChange={(e) => setFans(Number(e.target.value))}
              min={0}
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">头像 URL (可选)</label>
            <input
              type="text"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="/assets/artists/xxx.jpg"
              className="input"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">简介</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              className="input resize-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-surface-100">
            <button onClick={() => setEditing(null)} className="btn-ghost">
              取消
            </button>
            <button onClick={handleSave} className="btn-primary gap-2">
              <Save className="w-4 h-4" />
              保存
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ==================== 轮播(公告)管理 ==================== */
function RecommendTab() {
  const { announcements, albums, addAnnouncement, updateAnnouncement, deleteAnnouncement, reorderAnnouncements } =
    useAlbumStore();
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [albumId, setAlbumId] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const [aiTitles, setAiTitles] = useState<AnnouncementTitles | null>(null);

  const publishedAlbums = albums.filter((a) => a.isPublished);

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
  };

  const openAdd = () => {
    setEditing(null);
    setTitle("");
    setAlbumId(publishedAlbums[0]?.id || "");
    setReleaseDate("");
    setAiNotice("");
    setAiTitles(null);
    setModalOpen(true);
  };

  const openEdit = (ann: Announcement) => {
    setEditing(ann);
    setTitle(ann.title);
    setAlbumId(ann.albumId);
    setReleaseDate(ann.releaseDate);
    setAiNotice("");
    setAiTitles(null);
    setModalOpen(true);
  };

  /** AI 起标题:自动搜索发行时间(无专辑名用歌曲名搜),按规则生成 8 条标题供点选 */
  const handleAiTitles = async () => {
    const album = albums.find((a) => a.id === albumId);
    if (!album) {
      setAiNotice("请先选择专辑");
      return;
    }
    const apiKey = getDeepSeekKey();
    if (!apiKey) {
      setAiNotice("未配置 DeepSeek API Key,请先在「设置」中填写");
      return;
    }
    setAiLoading(true);
    setAiNotice("");
    setAiTitles(null);

    // 1) 自动补全专辑信息:无专辑名则用第一首歌搜索;同时搜索发行时间
    let albumName = album.name;
    let release = releaseDate || album.releaseDate || "";
    const firstTrack = album.tracks[0];
    try {
      if (!albumName || albumName === "未命名专辑") {
        const info = await searchAlbumByTrack(firstTrack?.name || "", album.artist);
        if (info?.name) albumName = info.name;
        if (info?.releaseDate) release = info.releaseDate;
      } else {
        const info = await searchAlbumInfo(albumName, album.artist);
        if (info?.releaseDate) release = info.releaseDate;
      }
    } catch {
      /* 搜索失败不影响生成 */
    }
    if (release) setReleaseDate(release);

    // 2) 构造歌单上下文:曲风/情绪/场景(用曲目名 + 歌手描述)
    const trackNames = album.tracks.slice(0, 8).map((t) => t.name).filter(Boolean).join("、");
    const context = [
      `专辑: ${albumName}`,
      `歌手: ${album.artist}`,
      `曲目: ${trackNames || "无"}`,
      `发行日期: ${release || "未知"}`,
      `描述: ${album.description || ""}`,
    ].join("\n");

    // 3) 生成标题
    const result = await generateAnnouncementTitles(context, apiKey);
    if (result) {
      setAiTitles(result);
      if (!release) setReleaseDate(new Date().toISOString().slice(0, 10));
    } else {
      setAiNotice("AI 生成失败,请检查 API Key 或稍后重试");
    }
    setAiLoading(false);
  };

  const handleSave = () => {
    const album = albums.find((a) => a.id === albumId);
    if (!album) return;
    if (!title.trim()) return;
    const data = {
      title: title.trim(),
      albumId: album.id,
      albumName: album.name,
      artist: album.artist,
      cover: album.cover,
      releaseDate: releaseDate || album.releaseDate,
    };
    if (editing) {
      updateAnnouncement(editing.id, data);
    } else {
      addAnnouncement(data);
    }
    closeModal();
  };

  const handleDelete = (ann: Announcement) => {
    if (window.confirm(`确定删除轮播「${ann.title}」吗?`)) {
      deleteAnnouncement(ann.id);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-surface-400">首页 Banner 轮播,共 {announcements.length} 条</p>
        <button onClick={openAdd} className="btn-primary gap-2">
          <Plus className="w-4 h-4" />
          新增轮播
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-card overflow-hidden">
        {announcements.length === 0 && (
          <div className="py-16 text-center text-surface-400">
            <p className="text-4xl mb-3">🖼️</p>
            <p>暂无轮播,点击「新增轮播」添加</p>
          </div>
        )}
        {announcements.map((ann, index) => (
          <div
            key={ann.id}
            className="flex items-center gap-4 px-5 py-3 border-b border-surface-50 hover:bg-surface-50/60 transition-colors"
          >
            <span className="w-6 text-center text-sm font-bold text-surface-300 tabular-nums">{index + 1}</span>
            <div className="w-14 h-14 rounded-xl overflow-hidden flex-shrink-0">
              <CoverArt src={ann.cover} title={ann.albumName} textClassName="text-lg" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-surface-900 truncate">{ann.title}</p>
              <p className="text-xs text-surface-400 truncate">
                {ann.albumName} · {ann.artist} · {ann.releaseDate}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => reorderAnnouncements(ann.id, "up")}
                disabled={index === 0}
                className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-primary-50 disabled:opacity-30 transition-colors"
                title="上移"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                onClick={() => reorderAnnouncements(ann.id, "down")}
                disabled={index === announcements.length - 1}
                className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-primary-50 disabled:opacity-30 transition-colors"
                title="下移"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                onClick={() => openEdit(ann)}
                className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                title="编辑"
              >
                <Edit className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleDelete(ann)}
                className="p-1.5 rounded-lg text-surface-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                title="删除"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal isOpen={modalOpen} onClose={closeModal} title={editing ? "编辑轮播" : "新增轮播"} maxWidth="max-w-md">
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">选择专辑</label>
            <select value={albumId} onChange={(e) => setAlbumId(e.target.value)} className="input">
              {publishedAlbums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} - {a.artist}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-800 mb-1.5">标题</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="如: 华语经典《叶惠美》火热推荐"
                className="input flex-1"
              />
              <button
                onClick={handleAiTitles}
                disabled={aiLoading}
                className="px-3 py-2 rounded-lg bg-purple-100 text-purple-700 hover:bg-purple-200 transition-colors gap-1.5 flex items-center text-sm font-medium disabled:opacity-50 flex-shrink-0"
              >
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {aiLoading ? "生成中" : "AI 起标题"}
              </button>
            </div>
            {aiNotice && <p className="text-xs text-amber-600 mt-1.5">{aiNotice}</p>}
            {aiTitles && (
              <div className="mt-3 space-y-2.5 bg-purple-50/50 rounded-xl p-3">
                {(
                  [
                    { key: "healing", label: "治愈", color: "text-emerald-600" },
                    { key: "emo", label: "emo", color: "text-indigo-600" },
                    { key: "lazy", label: "慵懒", color: "text-amber-600" },
                    { key: "passion", label: "热血", color: "text-rose-600" },
                  ] as const
                ).map((group) => (
                  <div key={group.key}>
                    <p className={`text-xs font-semibold ${group.color} mb-1`}>{group.label}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {aiTitles[group.key].map((t) => (
                        <button
                          key={t}
                          onClick={() => setTitle(t)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium bg-white border transition-colors ${
                            title === t
                              ? "border-purple-400 text-purple-700"
                              : "border-surface-200 text-surface-700 hover:border-purple-300"
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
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
          <div className="flex justify-end gap-3 pt-2 border-t border-surface-100">
            <button onClick={closeModal} className="btn-ghost">
              取消
            </button>
            <button onClick={handleSave} className="btn-primary gap-2">
              <Save className="w-4 h-4" />
              保存
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ==================== 设置 ==================== */
function SettingsTab() {
  const [key, setKey] = useState(getDeepSeekKey());
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    saveDeepSeekKey(key.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-2xl space-y-4">
      <div className="card p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-surface-900 mb-1">
          <Sparkles className="w-5 h-5 text-purple-500" />
          DeepSeek AI 识别
        </h2>
        <p className="text-sm text-surface-500 mb-4">
          批量导入歌曲时,标签解析失败的曲目将根据文件名调用 DeepSeek 推断歌名 / 歌手 / 专辑。
        </p>
        <div className="flex items-center gap-2">
          <input
            type={show ? "text" : "password"}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="sk-...(DeepSeek API Key)"
            className="input flex-1"
          />
          <button onClick={() => setShow((v) => !v)} className="btn-ghost whitespace-nowrap">
            {show ? "隐藏" : "显示"}
          </button>
          <button onClick={handleSave} className="btn-primary gap-2 whitespace-nowrap">
            <Save className="w-4 h-4" />
            保存
          </button>
        </div>
        {saved && <p className="text-xs text-emerald-600 mt-2">已保存</p>}
        <p className="text-xs text-surface-400 mt-3">
          Key 仅保存在本浏览器(localStorage),用于请求 api.deepseek.com,不会上传到其他服务器。
        </p>
      </div>
    </div>
  );
}
