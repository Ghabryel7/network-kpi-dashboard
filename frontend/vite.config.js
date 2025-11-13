import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  base: '/', // Força caminhos absolutos
  plugins: [react()],
  server: {
    host: true,
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        secure: false
      },
      '/health': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        secure: false
      }
    }
  },
  optimizeDeps: {
    include: [
      'chart.js', 
      'react-chartjs-2',
      'react-icons/hi',
      'react-icons/fa',
      'date-fns',
      'jwt-decode',
      '@mui/material',
      '@mui/icons-material',
      '@emotion/react',
      '@emotion/styled'
    ],
    exclude: ['@vitejs/plugin-react']
  },
  define: {
    global: 'globalThis',
    'process.env': {}
  },
  resolve: {
    alias: {
      buffer: 'buffer',
      process: 'process/browser'
    }
  },
  build: {
    // SIMPLIFIED BUILD CONFIGURATION for Material-UI compatibility - v2
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          // Material-UI core libraries - keep together to avoid initialization issues
          if (id.includes('@mui') || id.includes('@emotion')) {
            return 'vendor-mui';
          }
          // React core
          if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
            return 'vendor-react';
          }
          // Chart.js and related
          if (id.includes('chart.js') || id.includes('chartjs') || id.includes('date-fns')) {
            return 'vendor-charts';
          }
          // Other node_modules
          if (id.includes('node_modules')) {
            return 'vendor';
          }
        }
      }
    },
    
    // Increase chunk size warning limit
    chunkSizeWarningLimit: 1000,
    
    // Enable minification but with safer options
    minify: 'esbuild',
    
    // Enable source maps for debugging Material-UI issues
    sourcemap: true,
    
    // Target modern browsers
    target: 'es2020',
    
    // Optimize CSS - disable code splitting to avoid preload errors
    cssCodeSplit: false,
    cssMinify: true
  }
})
