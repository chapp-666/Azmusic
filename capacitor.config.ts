import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.azayu.azmusic',
  appName: 'Azmusic',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // 本地加载打包资源,API 通过构建时注入的 VITE_LOGIN_URL/VITE_DATA_URL 指向 azmusicservice.azayu.top
  },
};

export default config;
