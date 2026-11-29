import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { platformApiPlugin } from '../../packages/shared/server/platformApiPlugin.mjs'

export default defineConfig({
  clearScreen: false,
  envDir: '../../',
  publicDir: '../web/public',
  plugins: [react(), tailwindcss(), platformApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5174,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4174,
    allowedHosts: true,
  },
})
