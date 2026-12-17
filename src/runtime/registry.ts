// O01: one application registry (Contract-Specification.md section 3).
// Pure data and types only: no React, no JSX, so it runs under node --test.
//
// Prototype phase note: every non-Spotify entry below is a labeled FIXTURE
// (integrationSource 'fixture', no capabilities). The registry carries the
// entry so the runtime can launch, bound, and describe each app honestly.
// Production registry entries await their S-ticket (R02 section 14).

export type IntegrationClass = 'native-launch' | 'read-only-summary' | 'embedded-native' | 'verified-action';
export type IntegrationSource = 'verified' | 'fixture' | 'unresolved';
export type AuthRequirement =
  | { kind: 'none' }
  | { kind: 'browser-login'; url: string }
  | { kind: 'gateway-credential' }
  | { kind: 'native-login' };
export type FailureBehavior = 'honest-state' | 'native-fallback';

export type WindowPolicy = {
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
};

export type AppRegistryEntry = {
  id: string;
  name: string;
  icon: string;                 // icon key, mapped to a component in appIcons.ts
  hotspotId: string | null;
  window: WindowPolicy;
  capabilities: string[];       // verified capability ids only
  integrationClass: IntegrationClass;
  integrationSource: IntegrationSource;
  nativeUrl: string | null;     // HTTPS fallback URL for browsers
  auth: AuthRequirement;
  onFailure: FailureBehavior;
};

// Apps opened when the desktop is created fresh (session start / reload).
// Registry order controls stacking: winamp is last so it is front-most,
// matching the original shell.
export const DEFAULT_OPEN: readonly string[] = ['beszel', 'winamp'];

export const APP_REGISTRY: readonly AppRegistryEntry[] = [
  {
    id: 'beszel',
    name: 'Beszel HW Monitor & Hermes SRE',
    icon: 'activity',
    hotspotId: null,
    window: { defaultWidth: 680, defaultHeight: 440, minWidth: 400, minHeight: 300, resizable: true },
    capabilities: [],
    integrationClass: 'read-only-summary',
    integrationSource: 'fixture',
    nativeUrl: 'https://beszel.tenagarcia.es',
    auth: { kind: 'none' },
    onFailure: 'honest-state',
  },
  {
    id: 'compass',
    name: 'Compass Service Directory',
    icon: 'users',
    hotspotId: null,
    window: { defaultWidth: 640, defaultHeight: 420, minWidth: 480, minHeight: 320, resizable: true },
    capabilities: [],
    integrationClass: 'read-only-summary',
    integrationSource: 'fixture',
    nativeUrl: 'https://compass.tenagarcia.es/',
    auth: { kind: 'none' },
    onFailure: 'native-fallback',
  },
  {
    id: 'copyparty',
    name: 'Copyparty Storage Server - /shares/storage',
    icon: 'hard-drive',
    hotspotId: null,
    window: { defaultWidth: 640, defaultHeight: 420, minWidth: 480, minHeight: 320, resizable: true },
    capabilities: [],
    integrationClass: 'read-only-summary',
    integrationSource: 'fixture',
    nativeUrl: 'https://maletin.tenagarcia.es',
    auth: { kind: 'native-login' },
    onFailure: 'native-fallback',
  },
  {
    id: 'immich',
    name: 'Immich Caribbean Media Vault',
    icon: 'image',
    hotspotId: null,
    window: { defaultWidth: 680, defaultHeight: 450, minWidth: 480, minHeight: 320, resizable: true },
    capabilities: [],
    integrationClass: 'read-only-summary',
    integrationSource: 'fixture',
    nativeUrl: 'https://immich.tenagarcia.es',
    auth: { kind: 'native-login' },
    onFailure: 'native-fallback',
  },
  {
    id: 'munder',
    name: 'Munder-Difflin Multi-Agent Office Floor',
    icon: 'users',
    hotspotId: null,
    window: { defaultWidth: 720, defaultHeight: 460, minWidth: 480, minHeight: 360, resizable: true },
    capabilities: [],
    integrationClass: 'read-only-summary',
    integrationSource: 'fixture',
    nativeUrl: null,
    auth: { kind: 'none' },
    onFailure: 'honest-state',
  },
  {
    id: 'studio',
    name: 'The Studio: n8n Producer & Multica Musicians',
    icon: 'sliders',
    hotspotId: null,
    window: { defaultWidth: 680, defaultHeight: 440, minWidth: 480, minHeight: 320, resizable: true },
    capabilities: [],
    integrationClass: 'read-only-summary',
    integrationSource: 'fixture',
    nativeUrl: null,
    auth: { kind: 'none' },
    onFailure: 'honest-state',
  },
  {
    id: 'terminal',
    name: 'Terminal - agy / opencode (x86_64)',
    icon: 'terminal',
    hotspotId: null,
    window: { defaultWidth: 600, defaultHeight: 380, minWidth: 420, minHeight: 280, resizable: true },
    capabilities: [],
    integrationClass: 'read-only-summary',
    integrationSource: 'fixture',
    nativeUrl: null,
    auth: { kind: 'none' },
    onFailure: 'honest-state',
  },
  {
    id: 'winamp',
    name: 'Spotify',
    icon: 'music',
    hotspotId: null,
    window: { defaultWidth: 344, defaultHeight: 460, minWidth: 344, minHeight: 344, resizable: false },
    capabilities: ['spotify.playback', 'spotify.playlists'],
    integrationClass: 'verified-action',
    integrationSource: 'verified',
    nativeUrl: 'https://breezy.tenagarcia.es',
    auth: { kind: 'browser-login', url: '/auth/spotify/callback' },
    onFailure: 'honest-state',
  },
];

export function appById(id: string): AppRegistryEntry | undefined {
  return APP_REGISTRY.find((app) => app.id === id);
}

export function isFixture(id: string): boolean {
  return appById(id)?.integrationSource === 'fixture';
}