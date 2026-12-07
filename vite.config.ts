/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'webllm',
              test: /node_modules[\\/]@mlc-ai[\\/]/,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'omit-bundled-ort-wasm',
      generateBundle(_options, bundle) {
        // ORT WASM is self-hosted under /onnx/; drop the copy Vite emits from onnxruntime-web.
        for (const fileName of Object.keys(bundle)) {
          if (/ort-wasm.*\.wasm$/i.test(fileName)) {
            delete bundle[fileName];
          }
        }
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'pwa-192x192.png', 'pwa-512x512.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
        // Keep OCR + on-device AI + WebLLM out of the main precache; cache after first use.
        globIgnores: [
          '**/tesseract/**',
          '**/models/**',
          '**/onnx/**',
          '**/worker-*.js',
          '**/webllm*.js',
          '**/ort-wasm*.wasm',
        ],
        navigateFallbackDenylist: [/^\/tesseract\//, /^\/models\//, /^\/onnx\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/tesseract/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'tesseract-ocr',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/models/') || url.pathname.startsWith('/onnx/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'on-device-ai',
              rangeRequests: true,
              expiration: {
                maxEntries: 40,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: ({ url }) => /webllm/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ask-finvik',
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      manifest: {
        name: 'FinVik — Personal Finance Manager',
        short_name: 'FinVik',
        description: 'A modern, privacy-first personal finance and expense management dashboard. Track your spending with the 50/30/20 budget rule.',
        theme_color: '#863bff',
        background_color: '#080d1a',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
