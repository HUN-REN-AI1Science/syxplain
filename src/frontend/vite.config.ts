import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  ssr: {
    // The build-time prerender runs its server bundle in plain Node, which
    // cannot resolve extensionless CJS-style directory imports from these
    // packages (e.g. primereact/api), so bundle them into that build.
    // The React family and everything else stay external (Node runtime).
    noExternal: [
      'primereact',
      'primeicons',
      'lucide-react',
      'react-oidc-context',
      'oidc-client-ts',
      'axios',
      'dompurify',
      'react-transition-group',
    ],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@pages': path.resolve(__dirname, './src/pages'),
      '@services': path.resolve(__dirname, './src/services'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@utils': path.resolve(__dirname, './src/utils'),
      '@contexts': path.resolve(__dirname, './src/contexts'),
      '@assets': path.resolve(__dirname, './src/assets'),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/mcp': {
        target: process.env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/docs': {
        target: process.env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/redoc': {
        target: process.env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
      },
      '/openapi.json': {
        target: process.env.VITE_API_URL || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    // Increase limit since PrimeReact is unavoidably large. Manual vendor
    // chunking was removed: it made the landing entry chunk statically
    // preload the charts/PDF chunks (shared CJS helpers) even though only
    // lazy-loaded app views use them. Natural code splitting with the lazy
    // views in App.tsx keeps the signed-out landing entry minimal.
    chunkSizeWarningLimit: 700,
  },
});
