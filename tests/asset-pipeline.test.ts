// Phase 1 Blender-to-browser asset pipeline contract tests.
//
// Contract under proof:
//   - Contract-Specification.md §9 Asset provenance and anchors (AssetManifest,
//     AssetEntry, Anchor, Vec arrays).
//   - Contract-Specification.md §11 Baked-lighting representation and bindings
//     (BakedMaterial / LiveMaterial machine checks).
//   - Master-Plan F01A/F01O and O03 (browser loading with real assets; a
//     missing or fabricated asset never enters as 'real').
//
// Pure data and math only: no THREE, no DOM, runnable under node --test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeLocator,
  parseAssetManifest,
  planAssetLoading,
  probePresentFiles,
  resolveAssetUrl,
  validateAssetManifest,
  type AssetEntry,
  type AssetManifest,
  type BakedMaterial,
  type LiveMaterial,
} from '../src/runtime/assetManifest.ts';

const LIVE: LiveMaterial = {
  materialName: 'CRT_Screen',
  binding: 'lit-live',
  textureSet: null,
  illumination: 'scene-lights',
};

const BAKED: BakedMaterial = {
  materialName: 'M_Floor',
  binding: 'unlit-baked',
  atlas: 'assets/blender/out/floor_atlas.png',
  atlasSize: { widthPx: 1024, heightPx: 1024 },
  textureSet: 'TEXCOORD_1',
  channels: { color: 'sRGB' },
  illumination: 'static-baked',
};

function renderEntry(over: Partial<AssetEntry>): AssetEntry {
  return {
    id: 'crt-focus-render',
    kind: 'texture',
    locator: 'assets/blender/out/render_crt_focus.png',
    provenance: 'BreezeOS-94 Blender scene, CAM_CRT_FOCUS, Cycles CPU',
    rights: 'project-internal procedural original',
    dimensions: [1280, 720],
    orientation: null,
    materials: [LIVE],
    dependencies: [],
    exportSettings: { engine: 'CYCLES', camera: 'CAM_CRT_FOCUS' },
    anchors: [],
    variants: ['proof-720p'],
    ...over,
  };
}

function manifest(entries: AssetEntry[] = [renderEntry()]): AssetManifest {
  return { assets: entries };
}

test('a well-formed §9 manifest with a live texture entry validates', () => {
  const result = validateAssetManifest(manifest());
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.manifest.assets.length, 1);
    assert.equal(result.manifest.assets[0].kind, 'texture');
    assert.deepEqual(result.manifest.assets[0].dimensions, [1280, 720]);
  }
});

test('an unlit-baked entry with sRGB atlas and static illumination validates (R02 §11)', () => {
  const result = validateAssetManifest(manifest([renderEntry({ materials: [BAKED] })]));
  assert.equal(result.ok, true);
});

test('non-object input and a missing assets array are rejected', () => {
  assert.equal(validateAssetManifest(null as unknown as AssetManifest).ok, false);
  assert.equal(validateAssetManifest({} as AssetManifest).ok, false);
  assert.equal(validateAssetManifest({ assets: 'nope' } as unknown as AssetManifest).ok, false);
});

test('an entry with an unknown kind is rejected', () => {
  const result = validateAssetManifest(
    manifest([renderEntry({ kind: 'gif' as AssetEntry['kind'] })])
  );
  assert.equal(result.ok, false);
});

test('each required provenance field is enforced and named in the reasons', () => {
  for (const field of ['id', 'kind', 'locator', 'provenance', 'rights'] as const) {
    const entry = renderEntry({ [field]: '' });
    const result = validateAssetManifest(manifest([entry]));
    assert.equal(result.ok, false, `should reject empty ${field}`);
    if (!result.ok) {
      assert.ok(
        result.errors.some((e) => e.includes(field)),
        `reason for missing ${field} named it: ${result.errors.join('; ')}`
      );
    }
  }
});

test('dimensions and orientation accept null or numeric three-vectors only', () => {
  const good = validateAssetManifest(
    manifest([renderEntry({ dimensions: [0.5, 0.3, 2.1], orientation: [0, 0, 0] })])
  );
  assert.equal(good.ok, true);
  const badDim = validateAssetManifest(
    manifest([renderEntry({ dimensions: [1, 'x'] as unknown as AssetEntry['dimensions'] })])
  );
  assert.equal(badDim.ok, false);
  const badOrient = validateAssetManifest(
    manifest([renderEntry({ orientation: [0] as unknown as AssetEntry['orientation'] })])
  );
  assert.equal(badOrient.ok, false);
});

test('anchors carry a stable id, a Vec3 local position and valid bindings', () => {
  const ok = validateAssetManifest(
    manifest([
      renderEntry({
        anchors: [
          { id: 'ANCHOR_CRT_MONITOR', hotspotId: null, localPosition: [-0.08, 0.24, 0.76], localRotation: null },
        ],
      }),
    ])
  );
  assert.equal(ok.ok, true);
  const badAnchor = validateAssetManifest(
    manifest([
      renderEntry({
        anchors: [
          { id: '', hotspotId: null, localPosition: [0, 0] as unknown as [number, number, number], localRotation: null },
        ],
      }),
    ])
  );
  assert.equal(badAnchor.ok, false);
});

test('material bindings must be lit-live or unlit-baked with R02 fields', () => {
  const badLit = validateAssetManifest(
    manifest([renderEntry({ materials: [{ ...LIVE, illumination: 'static-baked' }] })])
  );
  assert.equal(badLit.ok, false);
  const badBakedMissingAtlas = validateAssetManifest(
    manifest([
      renderEntry({ materials: [{ ...BAKED, atlas: '' }] }),
    ])
  );
  assert.equal(badBakedMissingAtlas.ok, false);
  const badChannels = validateAssetManifest(
    manifest([
      renderEntry({ materials: [{ ...BAKED, channels: { color: 'linear' as 'sRGB' } }] }),
    ])
  );
  assert.equal(badChannels.ok, false);
});

test('locator safety rejects absolute paths, parent traversal, and URL schemes', () => {
  assert.equal(isSafeLocator('assets/blender/out/render.png'), true);
  assert.equal(isSafeLocator('textures/wood_desk.jpg'), true);
  assert.equal(isSafeLocator('/etc/passwd'), false);
  assert.equal(isSafeLocator('../secrets.json'), false);
  assert.equal(isSafeLocator('assets/../manifest.json'), false);
  assert.equal(isSafeLocator('https://evil.example/file.png'), false);
  assert.equal(isSafeLocator('file:///etc/passwd'), false);
  assert.equal(isSafeLocator(''), false);
});

test('baked atlases must also be locator-safe', () => {
  const bad = validateAssetManifest(
    manifest([renderEntry({ materials: [{ ...BAKED, atlas: '../../outside.png' }] })])
  );
  assert.equal(bad.ok, false);
});

test('parseAssetManifest returns a typed manifest or named parse errors', () => {
  const json = JSON.stringify(manifest());
  const ok = parseAssetManifest(json);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.manifest.assets[0].id, 'crt-focus-render');
  const bad = parseAssetManifest('{not json');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.ok(bad.errors.every((e) => typeof e === 'string' && e.length > 0));
});

test('loading plan marks present files real and missing files fallback', () => {
  const m = manifest([
    renderEntry({ id: 'crt', locator: 'out/crt.png' }),
    renderEntry({ id: 'miss', locator: 'out/miss.png' }),
  ]);
  const plan = planAssetLoading(m, new Set(['out/crt.png']));
  assert.equal(plan.length, 2);
  assert.equal(plan[0].state, 'real');
  assert.equal(plan[1].locator, 'out/miss.png');
  assert.equal((plan[1] as { state: 'fallback' }).state, 'fallback');
});

test('a manifest-claimed asset is never real when its file is absent (no fabrication)', () => {
  const m = manifest([renderEntry({ locator: 'out/fabricated.png' })]);
  const plan = planAssetLoading(m, new Set(['out/real.png']));
  const entry = plan[0];
  assert.notEqual(entry.state, 'real');
  assert.equal(entry.state, 'fallback');
  if (entry.state === 'fallback') assert.equal(entry.reason, 'missing-file');
});

test('an unlit-baked entry is fallback when its atlas file is absent despite a present model', () => {
  const m = manifest([renderEntry({ materials: [BAKED], locator: 'out/floor.glb' })]);
  const plan = planAssetLoading(m, new Set(['out/floor.glb']));
  assert.equal(plan[0].state, 'fallback');
  if (plan[0].state === 'fallback') assert.equal(plan[0].reason, 'missing-atlas');
});

test('probePresentFiles collects locators and baked atlases that the probe confirms', async () => {
  const m = manifest([
    renderEntry({ id: 'a', locator: 'out/a.png', materials: [BAKED] }),
    renderEntry({ id: 'b', locator: 'out/b.png' }),
    renderEntry({ id: 'c', locator: 'out/c.png' }),
  ]);
  const present = await probePresentFiles(m, async (loc) => loc === 'out/a.png' || loc === BAKED.atlas || loc === 'out/c.png');
  assert.ok(present.has('out/a.png'));
  assert.ok(present.has('out/c.png'));
  assert.ok(!present.has('out/b.png'));
});

test('probe-driven plan never marks a file the probe did not confirm as real', async () => {
  const m = manifest([renderEntry({ locator: 'out/b.png', materials: [BAKED] })]);
  const present = await probePresentFiles(m, async (loc) => loc === 'out/floor.png');
  const plan = planAssetLoading(m, present);
  assert.equal(plan[0].state, 'fallback');
  if (plan[0].state === 'fallback') assert.equal(plan[0].reason, 'missing-file');
});

test('resolveAssetUrl joins a loot prefix and a safe manifest locator', () => {
  assert.equal(resolveAssetUrl('/assets/blender/out', 'render_overview.png'), '/assets/blender/out/render_overview.png');
  assert.equal(resolveAssetUrl('/assets/blender/out/', 'a/b.png'), '/assets/blender/out/a/b.png');
  assert.equal(resolveAssetUrl('', 'x.png'), '/x.png');
});