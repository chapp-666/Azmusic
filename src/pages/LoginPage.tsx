import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useUserStore } from "@/stores";

// 授权页必须走 azapplogin 域名,才能带上 azapplogin 的 session cookie,已登录可直接授权
const OAUTH_AUTHORIZE_BASE = "https://azapplogin.azayu.top";
// AZMUSIC 在 AzappLogin 注册的 OAuth 客户端
const OAUTH_CLIENT_ID = "azmusic";
// Electron 桌面端使用自定义协议回调,浏览器使用 https 回调
const IS_ELECTRON = typeof navigator !== "undefined" && navigator.userAgent.includes("Electron");
// Capacitor 原生应用(安卓/iOS):应用内 WebView 直接导航,授权后回跳 https://localhost 由本地服务器接管
const IS_CAPACITOR =
  typeof window !== "undefined" && !!(window as any).Capacitor?.isNativePlatform?.();
// 授权完成后回调地址:桌面端 azmusic:// 唤起应用,浏览器 https 回调
const OAUTH_REDIRECT_URI = IS_ELECTRON
  ? "azmusic://oauth/callback"
  : `${window.location.origin}/oauth/callback`;
// AzappLogin 授权页地址
const OAUTH_AUTHORIZE_URL = `${OAUTH_AUTHORIZE_BASE}/api/oauth/authorize?response_type=code&client_id=${OAUTH_CLIENT_ID}&redirect_uri=${encodeURIComponent(
  OAUTH_REDIRECT_URI,
)}&scope=read`;

export function LoginPage() {
  const navigate = useNavigate();
  const { isLoggedIn } = useUserStore();

  useEffect(() => {
    if (isLoggedIn) {
      navigate("/", { replace: true });
    }
  }, [isLoggedIn, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <img src="/favicon.svg" alt="AZMUSIC" className="h-24 mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-surface-900 tracking-tight brand-font">AZMUSIC</h1>
          <p className="text-sm text-surface-500 mt-1">大众音乐平台 · 统一账号登录</p>
        </div>

        <div className="bg-white rounded-2xl shadow-card p-8">
          {/* Azapp 统一账号授权登录 */}
          <a
            href={OAUTH_AUTHORIZE_URL}
            onClick={(e) => {
              e.preventDefault();
              if (IS_CAPACITOR) {
                // 应用内 WebView 直接导航到授权页,授权完成后 302 回跳 https://localhost/oauth/callback
                // 由 Capacitor 本地服务器接管并加载 OAuthCallback 页面,避免系统浏览器无法访问 localhost
                window.location.href = OAUTH_AUTHORIZE_URL;
              } else {
                // 桌面端在系统浏览器打开授权页(浏览器登录),Web 端打开新标签
                window.open(OAUTH_AUTHORIZE_URL, "_blank", "noopener");
              }
            }}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-full bg-primary-500 hover:bg-primary-600 text-white text-sm font-semibold transition-colors"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" y1="12" x2="3" y2="12" />
            </svg>
            通过 Azapp 账号授权登录
          </a>
          <p className="text-xs text-surface-400 text-center mt-4 leading-relaxed">
            使用 Azapp 统一用户中心账号登录,一处登录,全平台通用
          </p>
        </div>

        <p className="text-center text-xs text-surface-400 mt-6">
          账号由 Azapp 统一用户中心提供 · 一处登录,全平台通用
        </p>
      </div>
    </div>
  );
}
