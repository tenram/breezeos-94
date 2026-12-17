// O03 — Blender-to-Vite public-asset boundary sync.
//
// The browser loader serves the Phase 1 Blender artifacts from
// ASSET_BASE = /assets/blender/out (see src/components/room/roomAssetLoader.ts).
// Vite serves any file under its publicDir (public/) at the site root and
// copies it verbatim into dist/ on build, which is what makes `vite preview`
// serve the loader URLs. This module syncs the REAL pipeline output
// (assets/blender/out) into that public boundary.
//
// Honesty contract (no fabricated real state):
//   - The runtime manifest is copied byte-identical and validated against the
//     shared contract (src/runtime/assetManifest.ts) before anything is served.
//   - Only files that actually exist in the source pipeline output are copied.
//     A manifest-claimed locator whose file is absent is NEVER created here —
//     it is reported in `absent` so the browser probe honestly falls back.
//   - Locator safety is preserved: entries already passed isSafeLocator during
//     validation, so the copied set can never escape the boundary tree.
//
// Pure fs logic (no THREE/DOM/fetch), runnable under node --test.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { validateAssetManifest } from '../src/runtime/assetManifest.ts';

export interface SyncBlenderAssetsOptions {
  sourceDir: string; // e.g. 'assets/blender/out' (real pipeline output)
  targetDir: string; // e.g. 'public/assets/blender/out' (Vite public boundary)
  manifestFile: string; // e.g. 'breezeos94-asset-manifest.json'
}

export interface SyncBlenderAssetsResult {
  copied: string[];
  absent: string[];
}

// Copy the real manifest plus every referenced locator (and any baked atlas)
// into the target boundary. Copies only files that exist; missing files are
// reported in `absent` and never fabricated into the boundary.
export function syncBlenderAssets(opts: SyncBlenderAssetsOptions): SyncBlenderAssetsResult {
  const source = resolve(opts.sourceDir);
  const target = resolve(opts.targetDir);
  const manifestPath = join(source, opts.manifestFile);

  if (!existsSync(manifestPath)) {
    throw new Error(`O03 sync: no runtime manifest at ${manifestPath}`);
  }
  const parsed = validateAssetManifest(JSON.parse(readFileSync(manifestPath, 'utf8')));
  if (!parsed.ok) {
    throw new Error(`O03 sync: runtime manifest invalid: ${parsed.errors.join('; ')}`);
  }

  // Files to serve: the manifest itself plus every asset locator and baked
  // atlas the manifest references. All have passed isSafeLocator during
  // validation, so they stay inside the boundary tree by construction.
  const files = new Set<string>([opts.manifestFile]);
  for (const entry of parsed.manifest.assets) {
    files.add(entry.locator);
    for (const material of entry.materials) {
      if (material.binding === 'unlit-baked') files.add(material.atlas);
    }
  }

  const copied: string[] = [];
  const absent: string[] = [];
  for (const rel of files) {
    const src = join(source, rel);
    const dst = join(target, rel);
    if (!existsSync(src)) {
      absent.push(rel);
      continue;
    }
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    copied.push(rel);
  }
  return { copied, absent };
}
