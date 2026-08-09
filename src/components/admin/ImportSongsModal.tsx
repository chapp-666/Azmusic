import { useState, useCallback } from "react";
import { Upload, FileMusic, Loader2, Check, X, Sparkles, AlertTriangle, Music } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { useAlbumStore } from "@/stores";
import { saveFile, uploadFileToServer, commitAudioFiles } from "@/utils/fileStorage";
import {
  parseMusicFile,
  inferWithDeepSeek,
  getDeepSeekKey,
  searchAlbumByTrack,
  generateAlbumDescription,
  splitArtists,
  type AiInference,
} from "@/utils/musicMetadata";
import { organizeAlbumsWithAI } from "@/utils/aiOrganize";
import type { Track } from "@/types";

type Step = "select" | "recognizing" | "review" | "done";

interface ImportItem {
  key: number;
  file: File;
  fileName: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string; // 联网搜索到的专辑封面 URL
  duration: number;
  source: "tag" | "ai" | "manual" | "failed";
  note?: string;
}

interface ImportResult {
  imported: number;
  newAlbums: number;
  newArtists: number;
  uploadFailed: number;
  commitFailed: number;
  skipped: number;
}

const ACCEPT = ".mp3,.flac,.m4a,.ogg,.wav,.aac";

function sourceBadge(source: ImportItem["source"]) {
  switch (source) {
    case "tag":
      return <span className="tag bg-emerald-50 text-emerald-600">标签</span>;
    case "ai":
      return <span className="tag bg-purple-50 text-purple-600">AI</span>;
    case "manual":
      return <span className="tag bg-primary-50 text-primary-600">手动</span>;
    default:
      return <span className="tag bg-amber-50 text-amber-600">待补全</span>;
  }
}

interface ImportSongsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ImportSongsModal({ isOpen, onClose }: ImportSongsModalProps) {
  const [step, setStep] = useState<Step>("select");
  const [items, setItems] = useState<ImportItem[]>([]);
  const [progress, setProgress] = useState(0);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [dragging, setDragging] = useState(false);

  const close = () => {
    onClose();
    // 关闭后重置状态
    setTimeout(() => {
      setStep("select");
      setItems([]);
      setProgress(0);
      setAiNotice("");
      setResult(null);
    }, 300);
  };

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => ACCEPT.split(",").some((ext) => f.name.toLowerCase().endsWith(ext)));
    if (files.length === 0) return;
    setItems((prev) => [
      ...prev,
      ...files.map((file, i) => ({
        key: Date.now() + i + Math.random(),
        file,
        fileName: file.name,
        title: "",
        artist: "",
        album: "",
        coverUrl: "",
        duration: 0,
        source: "failed" as const,
        note: "",
      })),
    ]);
  }, []);

  /** 识别所有文件:先读标签,缺失字段用 DeepSeek 补全 */
  const startRecognize = async () => {
    if (items.length === 0) return;
    const apiKey = getDeepSeekKey();
    if (aiEnabled && !apiKey) {
      setAiNotice("未配置 DeepSeek API Key,请先在「设置」中填写,否则将跳过 AI 识别");
    }
    setStep("recognizing");
    setProgress(0);

    const recognized: ImportItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const { ok, info } = await parseMusicFile(item.file);

      let title = info.title;
      let artist = info.artist;
      let album = info.album;
      let source: ImportItem["source"] = ok && (title || artist) ? "tag" : "failed";

      // 标签缺失时用 AI 推断(文件名兜底)
      const needAi = !title || !artist;
      if (needAi && aiEnabled && apiKey) {
        const ai: AiInference | null = await inferWithDeepSeek(item.fileName, apiKey);
        if (ai) {
          title = title || ai.title;
          artist = artist || ai.artist;
          album = album || ai.album;
          source = source === "tag" ? "tag" : "ai";
        }
      }

      // 联网搜索专辑:补全专辑名 + 获取专辑封面(iTunes Search API,无需 Key)
      let coverUrl = "";
      const searchTerm = (album && album !== "未知专辑") ? album : (title || "");
      if (searchTerm || artist) {
        try {
          const albumInfo = await searchAlbumByTrack(searchTerm || title, artist);
          if (albumInfo) {
            if (!album || album === "未命名专辑") {
              album = albumInfo.name;
              source = source === "tag" ? "tag" : "ai";
            }
            coverUrl = albumInfo.coverUrl || "";
          }
        } catch {
          // 联网失败不影响导入
        }
      }

      recognized.push({
        ...item,
        title,
        artist,
        album,
        coverUrl,
        duration: info.duration,
        source,
        note: source === "failed" ? "标签解析失败,可手动填写或使用 AI 补全" : "",
      });
      setProgress(Math.round(((i + 1) / items.length) * 100));
    }

    setItems(recognized);
    setStep("review");
  };

  const updateItem = (key: number, patch: Partial<ImportItem>) => {
    setItems((rows) =>
      rows.map((row) =>
        row.key === key ? { ...row, ...patch, source: (patch.title || patch.artist || patch.album) ? "manual" : row.source } : row,
      ),
    );
  };

  const removeItem = (key: number) => {
    setItems((rows) => rows.filter((row) => row.key !== key));
  };

  /** 对单项调用 AI 补全 */
  const aiComplete = async (key: number) => {
    const apiKey = getDeepSeekKey();
    if (!apiKey) {
      setAiNotice("未配置 DeepSeek API Key,请先在「设置」中填写");
      return;
    }
    const item = items.find((i) => i.key === key);
    if (!item) return;
    const ai = await inferWithDeepSeek(item.fileName, apiKey);
    if (!ai) {
      setAiNotice("AI 识别失败,请检查 API Key 或稍后重试");
      return;
    }
    updateItem(key, {
      title: item.title || ai.title,
      artist: item.artist || ai.artist,
      album: item.album || ai.album,
    });
  };

  /** AI 整理:对缺少专辑名/封面的条目联网搜索补全,缺歌名/歌手时用 AI 推断 */
  const organizeWithAI = async () => {
    const apiKey = getDeepSeekKey();
    if (!apiKey) {
      setAiNotice("未配置 DeepSeek API Key,AI 整理将仅进行 iTunes 联网搜索(专辑名/封面),歌名/歌手需手动补全");
    }
    setStep("recognizing");
    setProgress(0);

    const organized: ImportItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let { title, artist, album, coverUrl } = item;
      let source = item.source;

      // 1) 联网搜索专辑:补全专辑名与封面(iTunes 无需 Key)
      if (!album || album === "未命名专辑" || !coverUrl) {
        try {
          const albumInfo = await searchAlbumByTrack(title || item.fileName, artist);
          if (albumInfo) {
            if (!album || album === "未命名专辑") album = albumInfo.name;
            coverUrl = coverUrl || albumInfo.coverUrl || "";
            if (source === "failed") source = "ai";
          }
        } catch {
          /* ignore */
        }
      }

      // 2) 缺歌名/歌手时用 DeepSeek 推断(文件名兜底)
      if ((!title || !artist) && apiKey) {
        try {
          const ai = await inferWithDeepSeek(item.fileName, apiKey);
          if (ai) {
            title = title || ai.title;
            artist = artist || ai.artist;
            album = album || ai.album;
            if (source === "failed") source = "ai";
          }
        } catch {
          /* ignore */
        }
      }

      organized.push({
        ...item,
        title,
        artist,
        album,
        coverUrl,
        source,
        note: source === "failed" ? "仍无法识别,可手动填写" : "",
      });
      setProgress(Math.round(((i + 1) / items.length) * 100));
    }

    setItems(organized);
    setStep("review");
  };

  /** 确认导入:匹配/创建专辑与歌手,文件存入 IndexedDB */
  const confirmImport = async () => {
    const store = useAlbumStore.getState();
    const { addAlbum, updateAlbum, addArtist } = store;
    let newAlbums = 0;
    let newArtists = 0;
    let imported = 0;
    let uploadFailed = 0;
    let skipped = 0;
    const newAlbumIds: string[] = []; // 本次新建专辑(AI 整理用)
    const uploadedIds: string[] = []; // 已上传到服务器临时文件夹的音频

    for (const item of items) {
      const title = item.title.trim() || item.fileName.replace(/\.[^.]+$/, "");
      const artistNames = splitArtists(item.artist); // 可能多个歌手
      const displayArtist = artistNames.join(" / "); // 展示用(如 "A / B")
      const albumName = item.album.trim();

      // 歌手或专辑信息缺失时跳过,杜绝生成"未知歌手/未命名专辑"占位数据
      if (artistNames.length === 0 || !albumName) {
        skipped++;
        continue;
      }

      // 匹配/创建每个歌手(各自独立建档,不合并成 "A/B")
      const artistRecs: Array<{ id: string; name: string }> = [];
      for (const name of artistNames) {
        let rec = store.artists.find((a) => a.name === name);
        if (!rec) {
          rec = {
            id: `artist-${Date.now()}-${imported}-${artistRecs.length}`,
            name,
            avatar: "",
            bio: "",
            fans: 0,
            albums: [],
          };
          addArtist(rec);
          newArtists++;
        }
        artistRecs.push(rec);
      }
      // 主歌手:取第一位,专辑归属主歌手
      const artistRec = artistRecs[0];

      // 匹配/创建专辑(同名同主歌手)
      let albumRec = store.albums.find((a) => a.name === albumName && a.artistId === artistRec!.id);
      if (!albumRec) {
        const now = new Date().toISOString().slice(0, 10);
        albumRec = {
          id: `album-${Date.now()}-${imported}`,
          name: albumName,
          artist: displayArtist,
          artistId: artistRec.id,
          cover: item.coverUrl || "",
          releaseDate: now,
          type: "full",
          tracks: [],
          description: "",
          isPublished: true,
          createdAt: now,
          popularity: 50,
        };
        addAlbum(albumRec);
        newAlbums++;
        newAlbumIds.push(albumRec.id);
        // 异步生成专辑简介(需 DeepSeek Key;失败则保持为空)
        if (getDeepSeekKey()) {
          generateAlbumDescription(albumName, displayArtist, getDeepSeekKey()).then((desc) => {
            if (desc) {
              useAlbumStore.getState().updateAlbum(albumRec!.id, { description: desc });
            }
          });
        }
      } else if (!albumRec.cover && item.coverUrl) {
        // 已有专辑但缺封面:补上
        useAlbumStore.getState().updateAlbum(albumRec.id, { cover: item.coverUrl });
      }

      const trackId = `track-${Date.now()}-${imported}`;
      const track: Track = {
        id: trackId,
        name: title,
        artist: displayArtist,
        artistId: artistRec.id,
        albumId: albumRec.id,
        albumName,
        duration: item.duration || 0,
        audioUrl: "",
        fileId: trackId,
        // 歌曲封面与所属专辑一致(专辑无封面时留空,由 store 组装时兜底)
        cover: albumRec.cover || "",
      };

      // 音频存入 IndexedDB,播放时按 fileId 取用
      try {
        await saveFile(trackId, item.file);
      } catch {
        // 存储失败则跳过该曲
        continue;
      }
      // 同步上传到服务器临时文件夹(先落 temp,AI 整理后 commit 转移正式)
      const uploadedOk = await uploadFileToServer(trackId, item.file);
      if (uploadedOk) {
        uploadedIds.push(trackId);
      } else {
        uploadFailed++;
      }

      const currentAlbum = useAlbumStore.getState().albums.find((a) => a.id === albumRec!.id);
      updateAlbum(albumRec.id, { tracks: [...(currentAlbum?.tracks || []), track] });
      imported++;
    }

    // ===== AI 整理(temp 上传之后,commit 之前):对本次新建专辑做专辑名/主题色封面整理 =====
    let commitFailed = 0;
    const aiKey = getDeepSeekKey();
    if (aiKey && newAlbumIds.length > 0) {
      const storeNow = useAlbumStore.getState();
      const newAlbumsForAI = storeNow.albums
        .filter((a) => newAlbumIds.includes(a.id))
        .map((a) => ({ id: a.id, name: a.name, artist: a.artist, tracks: a.tracks.map((t) => t.name) }));
      const ai = await organizeAlbumsWithAI(newAlbumsForAI, aiKey);
      if (ai) {
        for (const r of ai) {
          const album = storeNow.albums.find((a) => a.id === r.id);
          if (!album) continue;
          const newName = (r.name || album.name).trim();
          if (newName !== album.name) {
            updateAlbum(album.id, {
              name: newName,
              tracks: album.tracks.map((t) => ({ ...t, albumName: newName })),
            });
          }
          if (!album.cover) {
            updateAlbum(album.id, { cover: `grad:${r.colors[0]},${r.colors[1]}` });
          }
        }
      }
    }

    // ===== commit:临时文件转移进入正式目录(之后才可播放) =====
    if (uploadedIds.length > 0) {
      const commitResult = await commitAudioFiles(uploadedIds);
      commitFailed = commitResult.failed;
    }

    setResult({ imported, newAlbums, newArtists, uploadFailed, commitFailed, skipped });
    setStep("done");
  };

  const hasIncomplete = items.some((i) => !i.title.trim() || !i.artist.trim());

  return (
    <Modal isOpen={isOpen} onClose={close} title="批量导入歌曲" maxWidth="max-w-3xl">
      <div className="p-6 space-y-4">
        {/* ===== 步骤1:选择文件 ===== */}
        {step === "select" && (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles(e.dataTransfer.files);
              }}
              className={`border-2 border-dashed rounded-2xl p-10 text-center transition-colors ${
                dragging ? "border-primary-400 bg-primary-50" : "border-surface-300 hover:border-primary-300"
              }`}
            >
              <Upload className="w-12 h-12 text-surface-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-surface-700">拖拽 mp3 / flac 文件到此处,或点击选择</p>
              <p className="text-xs text-surface-400 mt-1">支持多选批量导入</p>
              <input
                id="import-files"
                type="file"
                accept={ACCEPT}
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button onClick={() => document.getElementById("import-files")?.click()} className="btn-primary mt-4 gap-2">
                <FileMusic className="w-4 h-4" />
                选择文件
              </button>
            </div>

            {items.length > 0 && (
              <div className="bg-surface-50 rounded-xl p-4">
                <p className="text-sm font-semibold text-surface-800 mb-2">已选择 {items.length} 个文件</p>
                <ul className="max-h-40 overflow-y-auto space-y-1">
                  {items.map((item) => (
                    <li key={item.key} className="flex items-center gap-2 text-xs text-surface-600">
                      <Music className="w-3.5 h-3.5 text-surface-400 flex-shrink-0" />
                      <span className="truncate">{item.fileName}</span>
                      <button onClick={() => removeItem(item.key)} className="ml-auto text-surface-300 hover:text-red-500">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* AI 开关 */}
            <label className="flex items-center justify-between bg-purple-50/60 rounded-xl px-4 py-3 cursor-pointer">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-500" />
                <div>
                  <p className="text-sm font-medium text-surface-800">使用 DeepSeek AI 补全识别</p>
                  <p className="text-xs text-surface-400">标签缺失时根据文件名推断歌名/歌手/专辑</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="w-4 h-4 accent-purple-600"
              />
            </label>
            {aiNotice && <p className="text-xs text-amber-600">{aiNotice}</p>}

            <div className="flex justify-end gap-3 pt-2 border-t border-surface-100">
              <button onClick={close} className="btn-ghost">
                取消
              </button>
              <button onClick={startRecognize} disabled={items.length === 0} className="btn-primary gap-2">
                <Sparkles className="w-4 h-4" />
                开始识别 ({items.length})
              </button>
            </div>
          </>
        )}

        {/* ===== 步骤2:识别中 ===== */}
        {step === "recognizing" && (
          <div className="py-14 text-center">
            <Loader2 className="w-10 h-10 text-primary-500 animate-spin mx-auto mb-4" />
            <p className="text-sm font-medium text-surface-800">正在解析音频标签{aiEnabled && getDeepSeekKey() ? "与 AI 识别" : ""}...</p>
            <p className="text-xs text-surface-400 mt-1">{progress}%</p>
            <div className="max-w-xs mx-auto mt-4 h-1.5 bg-surface-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-primary-400 to-primary-600 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {/* ===== 步骤3:审查 ===== */}
        {step === "review" && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-surface-800">待导入 {items.length} 首,请核对信息</p>
              {hasIncomplete && (
                <span className="flex items-center gap-1 text-xs text-amber-600">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  部分歌曲信息不完整
                </span>
              )}
            </div>
            <div className="max-h-[45vh] overflow-y-auto space-y-2">
              {items.map((item) => (
                <div key={item.key} className="bg-surface-50/70 rounded-xl p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <FileMusic className="w-4 h-4 text-surface-400 flex-shrink-0" />
                    <span className="text-xs text-surface-500 truncate flex-1">{item.fileName}</span>
                    {sourceBadge(item.source)}
                    <button onClick={() => removeItem(item.key)} className="text-surface-300 hover:text-red-500 flex-shrink-0">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => updateItem(item.key, { title: e.target.value })}
                      placeholder="歌名 *"
                      className="input"
                    />
                    <input
                      type="text"
                      value={item.artist}
                      onChange={(e) => updateItem(item.key, { artist: e.target.value })}
                      placeholder="歌手 *"
                      className="input"
                    />
                    <input
                      type="text"
                      value={item.album}
                      onChange={(e) => updateItem(item.key, { album: e.target.value })}
                      placeholder="专辑(可留空)"
                      className="input"
                    />
                  </div>
                  {item.source === "failed" && (
                    <div className="flex items-center justify-between mt-2">
                      <p className="text-xs text-amber-600">{item.note}</p>
                      <button
                        onClick={() => aiComplete(item.key)}
                        className="flex items-center gap-1 text-xs text-purple-600 hover:text-purple-700 font-medium"
                      >
                        <Sparkles className="w-3 h-3" />
                        AI 补全
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {aiNotice && <p className="text-xs text-amber-600">{aiNotice}</p>}
            <div className="flex justify-end gap-3 pt-2 border-t border-surface-100">
              <button onClick={() => setStep("select")} className="btn-ghost">
                返回
              </button>
              <button onClick={organizeWithAI} disabled={items.length === 0} className="btn-secondary gap-2">
                <Sparkles className="w-4 h-4" />
                AI 整理
              </button>
              <button onClick={confirmImport} disabled={items.length === 0} className="btn-primary gap-2">
                <Check className="w-4 h-4" />
                确认导入 {items.length} 首
              </button>
            </div>
          </>
        )}

        {/* ===== 步骤4:完成 ===== */}
        {step === "done" && result && (
          <div className="py-10 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4">
              <Check className="w-7 h-7 text-emerald-500" />
            </div>
            <p className="text-lg font-bold text-surface-900">导入完成</p>
            <div className="mt-4 space-y-1 text-sm text-surface-600">
              <p>成功导入 <b className="text-primary-600">{result.imported}</b> 首歌曲</p>
              <p>新建专辑 <b className="text-primary-600">{result.newAlbums}</b> 张,新歌手 <b className="text-primary-600">{result.newArtists}</b> 位</p>
              {result.uploadFailed > 0 && (
                <p className="text-amber-600">
                  ⚠ 音频上传服务器失败 {result.uploadFailed} 个,其他设备将无法播放(请检查服务器跨域配置)
                </p>
              )}
              {result.commitFailed > 0 && (
                <p className="text-amber-600">
                  ⚠ 临时音频转移正式目录失败 {result.commitFailed} 个,其他设备暂无法播放
                </p>
              )}
            </div>
            <p className="text-xs text-surface-400 mt-3">音频文件已存入本地浏览器存储,可在「专辑管理」中继续编辑</p>
            <div className="flex justify-center gap-3 mt-6">
              <button onClick={close} className="btn-secondary">
                完成
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
