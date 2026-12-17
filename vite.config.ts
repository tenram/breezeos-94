import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { syncBlenderAssets } from './scripts/blenderAssetSync.ts';

// O03: keep the Blender pipeline output servable at the loader URLs
// (/assets/blender/out). Vite serves anything under publicDir (public/) at the
// site root in dev and copies it verbatim into dist/ on build, so syncing the
// real assets/blender/out into public/assets/blender/out is the explicit
// public-asset boundary. Runs before the dev server starts and before build
// writes dist, so `vite preview` and the dev server both serve the loader URLs.
function blenderPublicAssets(): Plugin {
  return {
    name: 'breezeos94-blender-public-assets',
    buildStart() {
      syncBlenderAssets({
        sourceDir: 'assets/blender/out',
        targetDir: 'public/assets/blender/out',
        manifestFile: 'breezeos94-asset-manifest.json',
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), blenderPublicAssets()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true
  }
});
