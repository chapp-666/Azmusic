const { app, BrowserWindow, shell, Tray, Menu, dialog, nativeImage } = require('electron');
const path = require('path');

// 桌面端加载线上平台页面,API/登录/OAuth 全部与浏览器一致,无跨域与 Cookie 问题
const APP_URL = process.env.AZMUSIC_URL || 'https://azmusic.azayu.top';
const APP_TITLE = 'AZMUSIC - 大众音乐平台';

// 退出标志:为 true 时关闭窗口不再拦截,直接退出
let isQuitting = false;
let tray = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    title: APP_TITLE,
    autoHideMenuBar: true,
    backgroundColor: '#fafafa',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // 隐藏菜单栏(Alt 可临时唤起)
  win.setMenuBarVisibility(false);

  // 关闭窗口时询问:最小化到后台(托盘)还是退出程序
  win.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      title: APP_TITLE,
      message: '关闭窗口后要做什么?',
      detail: '最小化到后台会继续在系统托盘运行,音乐可继续播放。',
      buttons: ['最小化到后台', '退出程序'],
      defaultId: 0,
      cancelId: 1,
    });
    if (choice === 0) {
      win.hide();
    } else {
      isQuitting = true;
      app.quit();
    }
  });

  // 新窗口(如 target=_blank)一律用系统浏览器打开
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // 阻止页面内跳转到非平台域名的导航(如被钓鱼/误跳),允许平台与登录服务域名
  win.webContents.on('will-navigate', (event, url) => {
    try {
      const host = new URL(url).hostname;
      const allowed = [
        'azmusic.azayu.top',
        'azapplogin.azayu.top',
        'loginservice.azayu.top',
        'azmusicservice.azayu.top',
      ];
      if (!allowed.includes(host)) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  win.loadURL(APP_URL);
  return win;
}

// 系统托盘:最小化到后台后可通过托盘恢复窗口
function createTray(win) {
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'icon.png'));
  tray = new Tray(icon);
  tray.setToolTip(APP_TITLE);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '显示主窗口', click: () => showWindow(win) },
      { type: 'separator' },
      { label: '退出', click: () => quitApp() },
    ]),
  );
  tray.on('click', () => showWindow(win));
}

function showWindow(win) {
  win.show();
  win.focus();
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

// 处理 azmusic:// 协议唤起(浏览器 OAuth 授权完成后跳回应用)
function handleProtocolUrl(url) {
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) return;
  if (url.startsWith('azmusic://oauth/callback')) {
    try {
      const u = new URL(url);
      const code = u.searchParams.get('code');
      if (code) {
        showWindow(win);
        // 在应用会话内加载回调页,完成 code 交换与登录
        win.loadURL(`https://azmusic.azayu.top/oauth/callback?code=${encodeURIComponent(code)}`);
      }
    } catch {
      /* ignore */
    }
  }
}

// 单实例锁:防止重复启动,同时用于接收 azmusic:// 协议唤起参数
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    // 再次启动时唤起已有窗口
    const win = BrowserWindow.getAllWindows()[0];
    if (win) showWindow(win);
    // 若通过 azmusic:// 协议唤起,处理 OAuth 回调
    const protoUrl = argv.find((a) => a.startsWith('azmusic://'));
    if (protoUrl) handleProtocolUrl(protoUrl);
  });

  app.whenReady().then(() => {
    // 注册 azmusic:// 自定义协议(浏览器 OAuth 授权后跳回应用)
    if (process.defaultApp) {
      if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient('azmusic', process.execPath, [path.resolve(process.argv[1])]);
      }
    } else {
      app.setAsDefaultProtocolClient('azmusic');
    }

    // macOS:通过 open-url 接收协议唤起
    app.on('open-url', (event, url) => {
      event.preventDefault();
      handleProtocolUrl(url);
    });

    const win = createWindow();
    createTray(win);

    // 首次从协议唤起启动时处理 argv
    const startupUrl = process.argv.find((a) => a.startsWith('azmusic://'));
    if (startupUrl) handleProtocolUrl(startupUrl);

    app.on('activate', () => {
      // macOS 点击 Dock 图标时若无窗口则重建
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  // 窗口隐藏属于后台运行,不触发退出;仅 macOS 习惯保留
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
