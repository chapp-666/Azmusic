import { Outlet } from "react-router-dom";
import { useEffect } from "react";
import { Header } from "./Header";
import { PlayerBar } from "@/components/player/PlayerBar";
import { useUserStore } from "@/stores";

export function Layout() {
  const { authChecked, checkAuth } = useUserStore();

  useEffect(() => {
    if (!authChecked) {
      checkAuth();
    }
  }, [authChecked, checkAuth]);

  return (
    <div className="min-h-screen bg-surface-50">
      <Header />
      {/* 移动端 Header 有两行(主行+导航),需要更多顶部留白;底部为迷你播放栏预留 80px */}
      <div className="pt-28 md:pt-16 pb-20">
        <main className="max-w-[1800px] mx-auto px-6">
          <Outlet />
        </main>
      </div>
      <PlayerBar />
    </div>
  );
}
