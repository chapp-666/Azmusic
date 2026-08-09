import { DEEPSEEK_API_URL, DEEPSEEK_MODEL } from "./musicMetadata";

/** 参与 AI 整理的专辑输入 */
export interface AlbumOrganizeInput {
  id: string;
  name: string;
  artist: string;
  tracks: string[]; // 歌名列表
}

/** AI 返回的单张专辑整理结果 */
export interface AlbumOrganizeResult {
  id: string;
  name: string; // AI 修正后的专辑名(严禁占位名)
  colors: [string, string]; // 封面主题渐变色(#RRGGBB)
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_COLORS: [string, string] = ["#8B5CF6", "#EC4899"];

/**
 * 批量调用 DeepSeek 整理专辑:推断正确专辑名(杜绝"未命名专辑") + 推荐封面主题色。
 * 返回 null 表示调用失败(无 key / 网络错误 / 解析失败)。
 */
export async function organizeAlbumsWithAI(
  albums: AlbumOrganizeInput[],
  apiKey: string,
): Promise<AlbumOrganizeResult[] | null> {
  if (albums.length === 0 || !apiKey) return null;
  try {
    const res = await fetch(DEEPSEEK_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages: [
          {
            role: "system",
            content:
              "你是音乐专辑数据整理助手。根据专辑内的歌曲名和歌手,推断正确的专辑名称(严禁使用'未命名专辑''未知专辑'等占位名),并为每张专辑推荐两个十六进制颜色(#RRGGBB)作为封面渐变色。只返回 JSON,格式: {\"results\":[{\"id\":\"专辑id\",\"name\":\"专辑名\",\"colors\":[\"#xxxxxx\",\"#xxxxxx\"]}]},与输入专辑一一对应,不要遗漏任何一张。",
          },
          { role: "user", content: JSON.stringify({ albums }) },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
        max_tokens: 3000,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    const results = parsed.results || parsed.albums || [];
    if (!Array.isArray(results)) return null;
    return results
      .filter((r: any) => r && r.id)
      .map((r: any) => ({
        id: String(r.id),
        name: String(r.name || "").trim(),
        colors: [
          HEX_RE.test(String(r.colors?.[0] || "")) ? String(r.colors[0]) : DEFAULT_COLORS[0],
          HEX_RE.test(String(r.colors?.[1] || "")) ? String(r.colors[1]) : DEFAULT_COLORS[1],
        ] as [string, string],
      }));
  } catch {
    return null;
  }
}
