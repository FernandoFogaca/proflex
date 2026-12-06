
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
   VitePWA({
  registerType: 'autoUpdate',

  workbox: {
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
  },

  manifest: {
        name: 'ProFlex',
        short_name: 'ProFlex',
        description: 'Sistema de gestão para profissionais de saúde',
        theme_color: '#087f8c',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setupTests.js',
  },
})
