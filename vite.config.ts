import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { authDirectoryPlugin } from './server/authDirectoryPlugin.mjs'
import { platformApiPlugin } from './server/platformApiPlugin.mjs'

export default defineConfig({
  clearScreen: false,
  plugins: [react(), tailwindcss(), authDirectoryPlugin(), platformApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
})
