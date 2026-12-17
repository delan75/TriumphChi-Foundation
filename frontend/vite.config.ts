import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';

// Same values as src/lib/site.ts and the API default in src/lib/api.ts.
const SITE_URL = 'https://triumphchi.org';
const DEFAULT_API_BASE_URL = 'https://api.triumphchi.org/api/v1';

/**
 * public/blog-share.php serves blog article pages with the article's own
 * preview tags. It reads the API and site addresses of this build from
 * blog-share.config.json.
 */
function blogShareConfig(apiBaseUrl: string): Plugin {
  return {
    name: 'blog-share-config',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'blog-share.config.json',
        source: `${JSON.stringify(
          {
            api: apiBaseUrl,
            site: SITE_URL,
            defaultImage: '/og/triumphchi-foundation.jpg',
            brand: { en: 'TriumphChi Foundation', fr: 'Fondation TriumphChi' },
          },
          null,
          2,
        )}\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  return {
    build: {
      sourcemap: true,
    },
    plugins: [
      react(),
      blogShareConfig(env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL),
      visualizer({
        open: false,
        gzipSize: true,
        brotliSize: true,
      }),
    ],
  };
});
