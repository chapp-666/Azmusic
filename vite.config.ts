import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

// AzappLogin 统一用户中心服务地址(登录/注册/会话对接)
const LOGIN_TARGET = process.env.VITE_LOGIN_URL || 'http://localhost:8000'

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      // 将认证请求代理到 AzappLogin 服务
      '/api': {
        target: LOGIN_TARGET,
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: ['azmusic.azayu.top'],
  },
})
