import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

const basePath = process.env.VITE_BASE_PATH || '/'
const defaultOrigin =
  basePath === '/'
    ? (process.env.VITE_COMP_ORIGIN || 'https://comp.imumedab.com').replace(/\/+$/, '')
    : 'https://alphenllc.github.io'
const ogImageUrl = `${(process.env.VITE_SITE_ORIGIN || defaultOrigin).replace(/\/+$/, '')}${basePath}og-preview.png`

export default defineConfig({
  base: basePath,
  plugins: [
    vue(),
    {
      name: 'inject-og-image-url',
      transformIndexHtml(html) {
        return html.replaceAll('__OG_IMAGE_URL__', ogImageUrl)
      }
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'og-preview.png', 'push-sw.js', 'staff-manifest.webmanifest'],
      manifest: {
        id: basePath,
        name: 'MedAB Companion',
        short_name: 'MedAB',
        description: 'MedAB etkinlik günü eşlik uygulaması',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: basePath,
        scope: basePath,
        lang: 'tr',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3}'],
        importScripts: ['push-sw.js'],
        navigateFallback: `${basePath}index.html`,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler'
      }
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@supabase/supabase-js')) {
            return 'supabase'
          }
          if (id.includes('node_modules/vue') || id.includes('node_modules/pinia') || id.includes('node_modules/@vue')) {
            return 'vendor-vue'
          }
        }
      }
    }
  }
})
