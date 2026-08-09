import { Link, NavLink, useNavigate } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import { Search, LogIn, LogOut, User as UserIcon, Heart, Music, LayoutDashboard } from "lucide-react";
import { useUserStore } from "@/stores";

const NAV_ITEMS = [
  { to: "/", label: "首页" },
  { to: "/album", label: "专辑" },
  { to: "/category", label: "分类" },
  { to: "/artist", label: "歌手" },
  { to: "/ranking", label: "排行榜" },
];

// AzappLogin 个人中心地址(用户资料/收藏/应用管理都在统一用户中心)
const AZAPP_PROFILE_URL = "https://azapplogin.azayu.top";

export function Header() {
  const { isLoggedIn, user, logout } = useUserStore();
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭下拉
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const kw = keyword.trim();
    if (kw) {
      navigate(`/search?q=${encodeURIComponent(kw)}`);
    }
  };

  const handleLogout = async () => {
    setShowDropdown(false);
    await logout();
    navigate("/");
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 glass border-b border-surface-200/60">
      <div className="max-w-[1800px] mx-auto px-6 h-16 flex items-center gap-6">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 flex-shrink-0 group">
          <img
            src="/favicon.svg"
            alt="AZMUSIC"
            className="w-9 h-9 rounded-xl group-hover:scale-105 transition-transform"
          />
          <span className="text-xl font-bold gradient-text tracking-tight brand-font">AZMUSIC</span>
        </Link>

        {/* 导航 */}
        <nav className="hidden md:flex items-center gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? "text-primary-600 bg-primary-50"
                    : "text-surface-600 hover:text-surface-900 hover:bg-surface-100"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          {/* 我的 - 站内用户中心(展示喜欢的音乐/收藏) */}
          <NavLink
            to="/user"
            end
            className={({ isActive }) =>
              `px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                isActive
                  ? "text-primary-600 bg-primary-50"
                  : "text-surface-600 hover:text-surface-900 hover:bg-surface-100"
              }`
            }
          >
            我的
          </NavLink>
        </nav>

        {/* 搜索(桌面端显示输入框) */}
        <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md ml-auto">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索歌曲、专辑、歌手..."
              className="w-full pl-9 pr-4 py-2 rounded-full bg-surface-100 border border-transparent text-sm placeholder:text-surface-400 focus:bg-white focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100 transition-all duration-200"
            />
          </div>
        </form>

        {/* 用户区 */}
        <div className="flex items-center gap-2 flex-shrink-0" ref={dropdownRef}>
          {/* 手机端搜索图标(在头像左侧,点击跳转搜索页) */}
          <button
            onClick={() => navigate("/search")}
            aria-label="搜索"
            className="md:hidden p-2 rounded-full text-surface-600 hover:text-primary-600 hover:bg-surface-100 transition-colors"
          >
            <Search className="w-5 h-5" />
          </button>
          {isLoggedIn && user ? (
            <div className="relative">
              <button
                onClick={() => setShowDropdown((v) => !v)}
                className="flex items-center gap-2 py-1.5 pl-1.5 pr-3 rounded-full hover:bg-surface-100 transition-colors"
              >
                <img
                  src={user.avatar || "/favicon.svg"}
                  alt={user.nickname}
                  className="w-8 h-8 rounded-full object-cover border-2 border-primary-200"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "/favicon.svg";
                  }}
                />
                <span className="text-sm font-medium text-surface-800 max-w-[80px] truncate hidden sm:block">
                  {user.nickname}
                </span>
              </button>

              {showDropdown && (
                <div className="absolute top-full right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-surface-200 z-50 animate-slide-down overflow-hidden">
                  <div className="px-4 py-3 border-b border-surface-100 bg-gradient-to-r from-primary-50 to-primary-100">
                    <p className="text-sm font-bold text-surface-900 truncate">{user.nickname}</p>
                    <p className="text-xs text-surface-500 mt-0.5">UID: {user.uid}</p>
                  </div>
                  <div className="p-1.5">
                    <a
                      href={AZAPP_PROFILE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowDropdown(false)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-surface-700 hover:bg-surface-50 transition-colors"
                    >
                      <UserIcon className="w-4 h-4" />
                      <span className="text-sm font-medium">个人中心</span>
                    </a>
                    <Link
                      to="/user?tab=favorites"
                      onClick={() => setShowDropdown(false)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-surface-700 hover:bg-surface-50 transition-colors"
                    >
                      <Heart className="w-4 h-4" />
                      <span className="text-sm font-medium">我的收藏</span>
                    </Link>
                    {/* 管理后台仅 uid=1 管理员可见 */}
                    {user.uid === "1" && (
                      <Link
                        to="/admin"
                        onClick={() => setShowDropdown(false)}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-surface-700 hover:bg-surface-50 transition-colors"
                      >
                        <LayoutDashboard className="w-4 h-4" />
                        <span className="text-sm font-medium">管理后台</span>
                      </Link>
                    )}
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      <span className="text-sm font-medium">退出登录</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 transition-all duration-200"
            >
              <LogIn className="w-4 h-4" />
              <span>登录</span>
            </Link>
          )}
        </div>
      </div>

      {/* 移动端导航 */}
      <nav className="md:hidden flex items-center gap-1 px-4 pb-2 overflow-x-auto scrollbar-hide">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                isActive
                  ? "text-primary-600 bg-primary-50"
                  : "text-surface-600"
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
        <NavLink
          to="/user"
          end
          className={({ isActive }) =>
            `px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              isActive ? "text-primary-600 bg-primary-50" : "text-surface-600"
            }`
          }
        >
          我的
        </NavLink>
        <Music className="w-3 h-3 text-surface-300 ml-auto" />
      </nav>
    </header>
  );
}
