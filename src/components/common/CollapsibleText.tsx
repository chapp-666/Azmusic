import { useMemo, useState, useEffect } from "react";

/**
 * 可折叠文本组件:简介超过阈值时默认折叠,底部显示「展开全部」,点击展开全文并变为「收起」。
 * 阈值按"视觉宽度单位"计算:汉字/全角字符 = 2 单位,英文/数字/半角 = 1 单位。
 * 移动端与 PC 端可设置不同阈值(如歌手简介:移动 80 字=160 单位,PC 150 字=300 单位)。
 */
interface CollapsibleTextProps {
  text: string;
  /** 移动端阈值(视觉宽度单位) */
  mobileThreshold: number;
  /** PC 端阈值(视觉宽度单位) */
  desktopThreshold: number;
  className?: string;
}

/** 计算字符串的视觉宽度单位:汉字/全角 = 2,半角 = 1 */
function visualWidth(s: string): number {
  let w = 0;
  for (const ch of s) {
    // 中日韩统一表意文字、全角标点、全角字母数字等
    if (/[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch)) {
      w += 2;
    } else {
      w += 1;
    }
  }
  return w;
}

/** 按视觉宽度截断字符串,返回不超过 maxWidth 单位的字符串 */
function truncateByWidth(s: string, maxWidth: number): { text: string; width: number } {
  let w = 0;
  let out = "";
  for (const ch of s) {
    const cw = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 2 : 1;
    if (w + cw > maxWidth) break;
    out += ch;
    w += cw;
  }
  return { text: out, width: w };
}

export function CollapsibleText({ text, mobileThreshold, desktopThreshold, className }: CollapsibleTextProps) {
  const [expanded, setExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // 监听视口宽度:小于 768 视为移动端
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const threshold = isMobile ? mobileThreshold : desktopThreshold;
  const totalWidth = useMemo(() => visualWidth(text || ""), [text]);
  const needsCollapse = totalWidth > threshold;

  // 折叠时按阈值截断(略微留一点余量给省略观感)
  const truncated = useMemo(
    () => (needsCollapse && !expanded ? truncateByWidth(text, Math.max(threshold - 2, 0)).text : text),
    [text, needsCollapse, expanded, threshold],
  );

  if (!text) return null;

  return (
    <div className={className}>
      <p className="text-sm text-surface-500 leading-relaxed whitespace-pre-wrap break-words">{truncated}</p>
      {needsCollapse && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-1.5 text-xs font-medium text-primary-600 hover:text-primary-700 transition-colors"
        >
          {expanded ? "收起" : "展开全部"}
        </button>
      )}
    </div>
  );
}
