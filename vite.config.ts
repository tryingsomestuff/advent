import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// BASE_PATH : préfixe d'URL du site (ex. « /advent/ » derrière Apache).
const base = `/${(process.env.BASE_PATH ?? '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/')
const apiPort = process.env.API_PORT ?? 3001

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [react()],
  server: {
    allowedHosts: ['home.x-ray.fr'],
    proxy: {
      [`${base}api`]: `http://localhost:${apiPort}`,
    },
  },
})
