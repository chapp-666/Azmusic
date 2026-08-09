import { cn } from "@/lib/utils";

// 渐变占位封面配色(类名需完整写出,便于 Tailwind 扫描)
const GRADIENTS = [
  "from-purple-500 to-indigo-500",
  "from-pink-500 to-rose-500",
  "from-cyan-500 to-blue-500",
  "from-amber-500 to-orange-500",
  "from-emerald-500 to-teal-500",
  "from-fuchsia-500 to-purple-500",
  "from-red-500 to-pink-500",
  "from-blue-500 to-violet-500",
];

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

interface CoverArtProps {
  src?: string;
  title: string;
  className?: string;
  textClassName?: string;
}

/**
 * 封面组件:有封面图时显示图片;AI 主题色封面(grad:#c1,#c2)显示内联渐变;
 * 否则按标题哈希生成渐变占位封面
 */
export function CoverArt({ src, title, className, textClassName }: CoverArtProps) {
  // AI 主题色封面: grad:#c1,#c2 格式
  if (src && src.startsWith("grad:")) {
    const colors = src.slice(5).split(",").map((s) => s.trim());
    return (
      <div
        className={cn("w-full h-full flex items-center justify-center", className)}
        style={{ background: `linear-gradient(135deg, ${colors[0] || "#8B5CF6"}, ${colors[1] || "#EC4899"})` }}
      >
        <span
          className={cn(
            "text-white font-bold select-none drop-shadow-lg",
            textClassName || "text-4xl",
          )}
        >
          {title.slice(0, 1)}
        </span>
      </div>
    );
  }
  if (src) {
    return (
      <img
        src={src}
        alt={title}
        className={cn("w-full h-full object-cover", className)}
        loading="lazy"
      />
    );
  }
  const gradient = GRADIENTS[hashCode(title) % GRADIENTS.length];
  return (
    <div
      className={cn(
        "w-full h-full flex items-center justify-center bg-gradient-to-br",
        gradient,
        className,
      )}
    >
      <span
        className={cn(
          "text-white font-bold select-none drop-shadow-lg",
          textClassName || "text-4xl",
        )}
      >
        {title.slice(0, 1)}
      </span>
    </div>
  );
}
