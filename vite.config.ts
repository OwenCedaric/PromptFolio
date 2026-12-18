import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, existsSync } from 'fs';
import { resolve } from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      {
        name: 'ensure-favicon',
        closeBundle() {
          const root = process.cwd();
          const src = resolve(root, 'favicon.svg');
          const dest = resolve(root, 'dist/favicon.svg');
          if (existsSync(src) && existsSync(resolve(root, 'dist'))) {
            copyFileSync(src, dest);
          }
        },
      },
    ],
    build: {
      outDir: 'dist',
      minify: 'esbuild',
      sourcemap: false,
      rollupOptions: {
        output: {
          chunkFileNames: 'assets/js/[name]-[hash].js',
          entryFileNames: 'assets/js/[name]-[hash].js',
          assetFileNames: ({ name }) => {
            if (/\.(gif|jpe?g|png|svg)$/.test(name ?? '')) return 'assets/images/[name]-[hash][extname]';
            if (/\.css$/.test(name ?? '')) return 'assets/css/[name]-[hash][extname]';
            if (/\.(woff|woff2|eot|ttf|otf)$/.test(name ?? '')) return 'assets/fonts/[name]-[hash][extname]';
            return 'assets/[name]-[hash][extname]';
          },
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-markdown': ['react-markdown', 'remark-gfm'],
          },
        },
      },
    },
    // Expose only explicit public build-time keys; never serialize full env into client bundle
    define: {
      'process.env.SITE_NAME': JSON.stringify(env.SITE_NAME || ''),
      'process.env.SITE_URL': JSON.stringify(env.SITE_URL || ''),
    },
  };
});
