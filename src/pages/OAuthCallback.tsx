import { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_LOGIN_URL || "";

// Electron 桌面端回调使用 azmusic:// 协议(与授权时一致),浏览器使用 https 回调
const IS_ELECTRON = typeof navigator !== "undefined" && navigator.userAgent.includes("Electron");
const OAUTH_REDIRECT_URI = IS_ELECTRON
  ? "azmusic://oauth/callback"
  : `${window.location.origin}/oauth/callback`;

/** 将 AzappLogin 返回的用户数据适配为前端 User 结构 */
function adaptUser(data: any) {
  return {
    id: data.id,
    uid: data.id,
    nickname: data.nickname || data.account || "用户",
    avatar: data.avatarUrl || data.avatar_url || "",
    tags: [],
    isMember: false,
    favorites: { tracks: [], albums: [], artists: [] },
  };
}

export function OAuthCallback() {
  const [status, setStatus] = useState("正在处理登录...");

  useEffect(() => {
    async function handleCallback() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const error = params.get("error");

      if (error || !code) {
        setStatus("登录失败: " + (error || "缺少授权码"));
        return;
      }

      try {
        // 通过 AzappLogin 第一方简化端点消费授权码并签发会话
        const res = await fetch(
          `${API_BASE}/api/auth/oauth/login?code=${encodeURIComponent(code)}` +
            `&client_id=azmusic&redirect_uri=${encodeURIComponent(OAUTH_REDIRECT_URI)}`,
        );
        const data = await res.json();

        if (data.success && data.data?.user) {
          const user = adaptUser(data.data.user);
          localStorage.setItem("azmusic_user", JSON.stringify(user));
          if (data.data.token) {
            localStorage.setItem("azmusic_token", data.data.token);
          }
          if (data.data.refreshToken) {
            localStorage.setItem("azmusic_refresh_token", data.data.refreshToken);
          }
          setStatus("登录成功！正在跳转...");
          window.location.href = "/";
        } else {
          setStatus("登录失败: " + (data.message || "未知错误"));
        }
      } catch {
        setStatus("网络错误,无法完成登录");
      }
    }

    handleCallback();
  }, []);

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        height: "100vh",
        fontFamily: "system-ui",
        fontSize: "18px",
      }}
    >
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: "48px", marginBottom: "16px" }}>🔐</div>
        <div>{status}</div>
      </div>
    </div>
  );
}
