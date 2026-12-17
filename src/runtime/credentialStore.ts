// Client-side credentials store for BreezeOS '94.
//
// Governed by BreezeOS-94-Master-Plan.md Section 4:
// - Decision 8: Keep service credentials outside frontend code and task packets.
// - Honest Failure Principle: Credentials are provided by the user and stored
//   strictly in browser localStorage on the client device.
// - Never committed to git, never sent to Hermes, never bundled into Vite assets.

import { useState, useEffect, useCallback } from 'react';

export type HomelabCredentials = {
  beszelToken?: string;        // PocketBase admin or user bearer token
  copypartyUser?: string;       // Copyparty HTTP Basic Auth username
  copypartyPass?: string;       // Copyparty HTTP Basic Auth password
  immichApiKey?: string;        // Immich personal API key (x-api-key)
  multicaPin?: string;          // Multica access PIN (e.g. 123456)
  multicaToken?: string;        // Multica session JWT token
  n8nApiKey?: string;           // n8n workflow API key
};

export const CREDENTIALS_STORAGE_KEY = 'breezeos_homelab_credentials';
export const CREDENTIALS_EVENT = 'breezeos:credentials-changed';
export const OPEN_CONTROL_PANEL_EVENT = 'breezeos:open-control-panel';

export function loadCredentials(): HomelabCredentials {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CREDENTIALS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return {
      beszelToken: typeof parsed.beszelToken === 'string' ? parsed.beszelToken.trim() : undefined,
      copypartyUser: typeof parsed.copypartyUser === 'string' ? parsed.copypartyUser.trim() : undefined,
      copypartyPass: typeof parsed.copypartyPass === 'string' ? parsed.copypartyPass : undefined,
      immichApiKey: typeof parsed.immichApiKey === 'string' ? parsed.immichApiKey.trim() : undefined,
      multicaPin: typeof parsed.multicaPin === 'string' ? parsed.multicaPin.trim() : undefined,
      multicaToken: typeof parsed.multicaToken === 'string' ? parsed.multicaToken.trim() : undefined,
      n8nApiKey: typeof parsed.n8nApiKey === 'string' ? parsed.n8nApiKey.trim() : undefined,
    };
  } catch {
    return {};
  }
}

export function saveCredentials(creds: HomelabCredentials): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const clean: HomelabCredentials = {};
    if (creds.beszelToken) clean.beszelToken = creds.beszelToken.trim();
    if (creds.copypartyUser) clean.copypartyUser = creds.copypartyUser.trim();
    if (creds.copypartyPass) clean.copypartyPass = creds.copypartyPass;
    if (creds.immichApiKey) clean.immichApiKey = creds.immichApiKey.trim();
    if (creds.multicaPin) clean.multicaPin = creds.multicaPin.trim();
    if (creds.multicaToken) clean.multicaToken = creds.multicaToken.trim();
    if (creds.n8nApiKey) clean.n8nApiKey = creds.n8nApiKey.trim();

    localStorage.setItem(CREDENTIALS_STORAGE_KEY, JSON.stringify(clean));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CREDENTIALS_EVENT, { detail: clean }));
    }
  } catch {
    // Storage quota or browser block: non-fatal best effort
  }
}

export function clearCredentials(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(CREDENTIALS_STORAGE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CREDENTIALS_EVENT, { detail: {} }));
    }
  } catch {
    // Ignore storage errors
  }
}

export function computeCopypartyAuth(creds: HomelabCredentials): string | undefined {
  if (!creds.copypartyUser || !creds.copypartyPass) return undefined;
  const raw = `${creds.copypartyUser}:${creds.copypartyPass}`;
  if (typeof btoa === 'function') {
    return `Basic ${btoa(raw)}`;
  }
  // Node.js test environment fallback
  if (typeof globalThis !== 'undefined' && 'Buffer' in globalThis) {
    const bufferModule = (globalThis as unknown as {
      Buffer: { from: (str: string, enc: string) => { toString: (enc: string) => string } };
    }).Buffer;
    return `Basic ${bufferModule.from(raw, 'utf-8').toString('base64')}`;
  }
  return undefined;
}

export function openControlPanel(tab?: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_CONTROL_PANEL_EVENT, { detail: { tab } }));
  }
}

export function useHomelabCredentials(): {
  credentials: HomelabCredentials;
  save: (creds: HomelabCredentials) => void;
  clear: () => void;
  copypartyAuth: string | undefined;
} {
  const [credentials, setCredentials] = useState<HomelabCredentials>(() => loadCredentials());

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<HomelabCredentials>;
      setCredentials(custom.detail || loadCredentials());
    };
    window.addEventListener(CREDENTIALS_EVENT, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(CREDENTIALS_EVENT, handler);
      window.removeEventListener('storage', handler);
    };
  }, []);

  const save = useCallback((creds: HomelabCredentials) => {
    saveCredentials(creds);
    setCredentials(creds);
  }, []);

  const clear = useCallback(() => {
    clearCredentials();
    setCredentials({});
  }, []);

  const copypartyAuth = computeCopypartyAuth(credentials);

  return { credentials, save, clear, copypartyAuth };
}
