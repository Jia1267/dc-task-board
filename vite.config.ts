import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// base: './' 让构建产物在 GitHub Pages 子路径下也能直接打开
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
