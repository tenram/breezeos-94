// BreezeOS-94 Phase 1: Blender-to-browser asset manifest contract.
//
// Pure data and math only: no THREE, no DOM, no fetch — runnable under
// node --test. Implements:
//   - Contract-Specification.md §9 types (AssetManifest, AssetEntry, Anchor).
//   - Contract-Specification.md §11 baked-lighting binding machine checks
//     (KHR_materials_unlit atlases, sRGB, TEXCOORD, static illumination).
//   - Master-Plan F01A/F01O loading honesty: an asset is 'real' only when its
//     file (and every referenced baked atlas) is actually present. A missing
//     asset is a documented fallback, never a fabricated 'real'.

export type Vec2Array = [number, number];
export type Vec3Array = [number, number, number];

export type AssetKind = 'model' | 'texture' | 'hdri' | 'exterior-media';

export type BakedMaterial = {
  materialName: string;
  binding: 'unlit-baked';
  atlas: string; // manifest-relative atlas file
  atlasSize: { widthPx: number; heightPx: number };
  textureSet: string; // e.g. 'TEXCOORD_1'
  channels: { color: 'sRGB' };
  illumination: 'static-baked';
};

export type LiveMaterial = {
  materialName: string;
  binding: 'lit-live';
  textureSet: string | null;
  illumination: 'scene-lights';
};

export type MaterialBinding = BakedMaterial | LiveMaterial;

export type Anchor = {
  id: string;
  hotspotId: string | null;
  localPosition: Vec3Array;
  localRotation: Vec3Array | null;
};

export type AssetEntry = {
  id: string;
  kind: AssetKind;
  locator: string; // manifest-relative file path
  provenance: string;
  rights: string;
  dimensions: Vec2Array | Vec3Array | null;
  orientation: Vec3Array | null;
  materials: MaterialBinding[];
  dependencies: string[];
  exportSettings: Record<string, string>;
  anchors: Anchor[];
  variants: string[];
};

export type AssetManifest = { assets: AssetEntry[] };

export type ManifestValidation =
  | { ok: true; manifest: AssetManifest }
  | { ok: false; errors: string[] };

export type AssetLoadStatus =
  | { id: string; locator: string; state: 'real' }
  | { id: string; locator: string; state: 'fallback'; reason: 'missing-file' | 'missing-atlas' };

// R02 §11.1/§11.2 browser loader-path contract for an unlit-baked material:
// the browser consumes the ATLAS the material references (not the entry's own
// locator), interprets it as sRGB, in the recorded texture-coordinate set.
// 'real' only when the atlas file is actually present — an absent atlas is a
// fallback, never promoted to 'real'.
export type BakedAtlasLoadStatus = {
  id: string; // owning asset id
  materialName: string;
  atlas: string; // manifest-relative atlas file the loader fetches
  textureSet: string;
  colorSpace: 'sRGB';
  state: 'real' | 'fallback';
  reason?: 'missing-atlas';
};

const ASSET_KINDS: readonly AssetKind[] = ['model', 'texture', 'hdri', 'exterior-media'];

// Locator safety (loadBoundary trust rule): a manifest locator must stay
// inside the manifest tree — no absolute paths, no parent traversal, no
// URL scheme. Rejects empty and whitespace-only values.
export function isSafeLocator(locator: string): boolean {
  if (typeof locator !== 'string' || locator.trim() === '') return false;
  if (locator.includes('\\')) return false;
  if (locator.startsWith('/')) return false;
  if (/^[a-z]+:\/\//i.test(locator)) return false;
  if (locator === '.' || locator === '..') return false;
  const segments = locator.split('/');
  if (segments.some((s) => s === '..')) return false;
  return true;
}

function isNumberArray(v: unknown, length: number): v is number[] {
  return (
    Array.isArray(v) && v.length === length && v.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function isVec3(v: unknown): v is Vec3Array {
  return isNumberArray(v, 3);
}

function validateMaterial(material: unknown, errors: string[]): void {
  if (typeof material !== 'object' || material === null) {
    errors.push('material must be an object');
    return;
  }
  const m = material as Record<string, unknown>;
  const binding = m.binding;
  if (binding === 'lit-live') {
    if (m.illumination !== 'scene-lights') {
      errors.push('lit-live material must declare illumination scene-lights');
    }
    return;
  }
  if (binding === 'unlit-baked') {
    const b = m as BakedMaterial;
    if (typeof b.atlas !== 'string' || !isSafeLocator(b.atlas)) {
      errors.push(`unlit-baked material ${b.materialName ?? ''} must declare a safe atlas locator`);
    }
    if (
      typeof b.atlasSize !== 'object' ||
      b.atlasSize === null ||
      !Number.isInteger(b.atlasSize.widthPx) ||
      b.atlasSize.widthPx <= 0 ||
      !Number.isInteger(b.atlasSize.heightPx) ||
      b.atlasSize.heightPx <= 0
    ) {
      errors.push(`unlit-baked material ${b.materialName ?? ''} must declare positive integer atlas dimensions`);
    }
    if (typeof b.textureSet !== 'string' || b.textureSet.trim() === '') {
      errors.push(`unlit-baked material ${b.materialName ?? ''} must declare a texture set`);
    }
    if (b.channels?.color !== 'sRGB') {
      errors.push(`unlit-baked material ${b.materialName ?? ''} must store color as sRGB`);
    }
    if (b.illumination !== 'static-baked') {
      errors.push(`unlit-baked material ${b.materialName ?? ''} must declare static-baked illumination`);
    }
    return;
  }
  errors.push(`material binding must be lit-live or unlit-baked, got ${String(binding)}`);
}

function validateAnchor(anchor: unknown, errors: string[]): void {
  if (typeof anchor !== 'object' || anchor === null) {
    errors.push('anchor must be an object');
    return;
  }
  const a = anchor as Record<string, unknown>;
  if (typeof a.id !== 'string' || a.id.trim() === '') {
    errors.push('anchor id must be a non-empty string');
  }
  if (a.hotspotId !== null && typeof a.hotspotId !== 'string') {
    errors.push(`anchor ${a.id} hotspotId must be a string or null`);
  }
  if (!isVec3(a.localPosition)) {
    errors.push(`anchor ${a.id} localPosition must be a Vec3 of numbers`);
  }
  if (a.localRotation !== null && !isVec3(a.localRotation)) {
    errors.push(`anchor ${a.id} localRotation must be a Vec3 of numbers or null`);
  }
}

function validateEntry(entry: unknown, index: number, errors: string[]): void {
  if (typeof entry !== 'object' || entry === null) {
    errors.push(`assets[${index}] must be an object`);
    return;
  }
  const e = entry as Record<string, unknown>;
  for (const field of ['id', 'kind', 'locator', 'provenance', 'rights'] as const) {
    if (typeof e[field] !== 'string' || (e[field] as string).trim() === '') {
      errors.push(`assets[${index}].${field} must be a non-empty string`);
    }
  }
  if (typeof e.kind === 'string' && !ASSET_KINDS.includes(e.kind as AssetKind)) {
    errors.push(`assets[${index}].kind must be one of ${ASSET_KINDS.join(', ')}`);
  }
  if (typeof e.locator === 'string' && !isSafeLocator(e.locator)) {
    errors.push(`assets[${index}].locator must stay inside the manifest tree`);
  }
  if (e.dimensions !== null && !isNumberArray(e.dimensions, 2) && !isVec3(e.dimensions)) {
    errors.push(`assets[${index}].dimensions must be a Vec2, a Vec3, or null`);
  }
  if (e.orientation !== null && !isVec3(e.orientation)) {
    errors.push(`assets[${index}].orientation must be a Vec3 or null`);
  }
  if (!Array.isArray(e.materials)) {
    errors.push(`assets[${index}].materials must be an array`);
  } else {
    e.materials.forEach((m) => validateMaterial(m, errors));
  }
  if (
    !Array.isArray(e.dependencies) ||
    e.dependencies.some((d) => typeof d !== 'string' || d.trim() === '')
  ) {
    errors.push(`assets[${index}].dependencies must be an array of strings`);
  }
  if (
    typeof e.exportSettings !== 'object' ||
    e.exportSettings === null ||
    !Object.values(e.exportSettings).every((v) => typeof v === 'string')
  ) {
    errors.push(`assets[${index}].exportSettings must map string keys to string values`);
  }
  if (!Array.isArray(e.anchors)) {
    errors.push(`assets[${index}].anchors must be an array`);
  } else {
    e.anchors.forEach((a) => validateAnchor(a, errors));
  }
  if (!Array.isArray(e.variants) || e.variants.some((v) => typeof v !== 'string')) {
    errors.push(`assets[${index}].variants must be an array of strings`);
  }
}

export function validateAssetManifest(input: unknown): ManifestValidation {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null) {
    errors.push('manifest must be an object');
    return { ok: false, errors };
  }
  const manifest = input as Record<string, unknown>;
  if (!Array.isArray(manifest.assets) || manifest.assets.length === 0) {
    errors.push('manifest.assets must be a non-empty array');
    return { ok: false, errors };
  }
  manifest.assets.forEach((entry, i) => validateEntry(entry, i, errors));
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, manifest: input as AssetManifest };
}

export function parseAssetManifest(text: string): ManifestValidation {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, errors: ['manifest is not valid JSON'] };
  }
  return validateAssetManifest(raw);
}

// Resolve a manifest-relative locator against a serving prefix. Safe by
// construction: the locator already passed isSafeLocator during validation.
export function resolveAssetUrl(baseUrl: string, locator: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : locator === '' ? baseUrl : `${baseUrl}/`;
  return `${base}${locator}`;
}

// Ask the caller's probe which candidate files really exist. Candidates are
// every entry locator plus every referenced baked atlas. The probe decides
// actual presence (HTTP HEAD in the browser, fs stat in tests); only files it
// confirms enter the present set. This is the no-fabrication boundary kept
// close to the loader, with the side-effecting probe injected so the rest of
// the pipeline stays pure and testable.
export async function probePresentFiles(
  manifest: AssetManifest,
  probe: (locator: string) => Promise<boolean>
): Promise<Set<string>> {
  const candidates = new Set<string>();
  for (const entry of manifest.assets) {
    candidates.add(entry.locator);
    for (const material of entry.materials) {
      if (material.binding === 'unlit-baked') candidates.add(material.atlas);
    }
  }
  const present = new Set<string>();
  await Promise.all(
    [...candidates].map(async (locator) => {
      if (await probe(locator)) present.add(locator);
    })
  );
  return present;
}

// Plan which assets the browser can really load. 'real' requires the asset's
// own locator file AND every referenced baked texture atlas to be present.
// Absence is never promoted to 'real': a missing asset is a documented
// procedural fallback.
export function planAssetLoading(manifest: AssetManifest, presentFiles: ReadonlySet<string>): AssetLoadStatus[] {
  return manifest.assets.map((entry) => {
    if (!presentFiles.has(entry.locator)) {
      return { id: entry.id, locator: entry.locator, state: 'fallback', reason: 'missing-file' };
    }
    for (const material of entry.materials) {
      if (material.binding === 'unlit-baked' && !presentFiles.has(material.atlas)) {
        return { id: entry.id, locator: entry.locator, state: 'fallback', reason: 'missing-atlas' };
      }
    }
    return { id: entry.id, locator: entry.locator, state: 'real' };
  });
}

// Per-material baked-atlas loader plan. One entry per unlit-baked material,
// carrying the exact atlas the loader must fetch and the sRGB/texcoord-set
// interpretation the R02 §11 contract requires. Lit-live materials never
// appear here (they stay on the scene-lights path, §11.3).
export function planBakedAtlasLoading(
  manifest: AssetManifest,
  presentFiles: ReadonlySet<string>
): BakedAtlasLoadStatus[] {
  const out: BakedAtlasLoadStatus[] = [];
  for (const entry of manifest.assets) {
    for (const material of entry.materials) {
      if (material.binding !== 'unlit-baked') continue;
      const present = presentFiles.has(material.atlas);
      out.push({
        id: entry.id,
        materialName: material.materialName,
        atlas: material.atlas,
        textureSet: material.textureSet,
        colorSpace: material.channels.color,
        state: present ? 'real' : 'fallback',
        ...(present ? {} : { reason: 'missing-atlas' as const }),
      });
    }
  }
  return out;
}