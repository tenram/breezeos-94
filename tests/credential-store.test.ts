import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadCredentials,
  saveCredentials,
  clearCredentials,
  computeCopypartyAuth,
  CREDENTIALS_STORAGE_KEY,
  CREDENTIALS_EVENT,
  type HomelabCredentials,
} from '../src/runtime/credentialStore.ts';

// Mock localStorage for node test runner
class MockStorage {
  private store: Record<string, string> = {};
  getItem(key: string): string | null {
    return this.store[key] ?? null;
  }
  setItem(key: string, value: string): void {
    this.store[key] = value;
  }
  removeItem(key: string): void {
    delete this.store[key];
  }
  clear(): void {
    this.store = {};
  }
}

test('credentialStore: loadCredentials returns empty object when storage is empty', () => {
  const orig = globalThis.localStorage;
  (globalThis as unknown as { localStorage: MockStorage }).localStorage = new MockStorage();
  try {
    const creds = loadCredentials();
    assert.deepEqual(creds, {});
  } finally {
    globalThis.localStorage = orig;
  }
});

test('credentialStore: saveCredentials persists trimmed fields and loadCredentials restores them', () => {
  const orig = globalThis.localStorage;
  const mock = new MockStorage();
  (globalThis as unknown as { localStorage: MockStorage }).localStorage = mock;
  try {
    const input: HomelabCredentials = {
      beszelToken: '  test-token-123  ',
      copypartyUser: '  brainiac  ',
      copypartyPass: 'secret-pass-456',
      immichApiKey: '  immich-key-789  ',
      multicaPin: ' 123456 ',
    };
    saveCredentials(input);

    const storedRaw = mock.getItem(CREDENTIALS_STORAGE_KEY);
    assert.ok(storedRaw);
    assert.equal(storedRaw.includes('test-token-123'), true);

    const loaded = loadCredentials();
    assert.equal(loaded.beszelToken, 'test-token-123');
    assert.equal(loaded.copypartyUser, 'brainiac');
    assert.equal(loaded.copypartyPass, 'secret-pass-456');
    assert.equal(loaded.immichApiKey, 'immich-key-789');
    assert.equal(loaded.multicaPin, '123456');
  } finally {
    globalThis.localStorage = orig;
  }
});

test('credentialStore: computeCopypartyAuth computes valid HTTP Basic authorization header', () => {
  const creds: HomelabCredentials = {
    copypartyUser: 'brainiac',
    copypartyPass: 'supersecret',
  };
  const auth = computeCopypartyAuth(creds);
  assert.ok(auth);
  assert.ok(auth.startsWith('Basic '));

  const base64 = auth.slice('Basic '.length);
  const decoded = Buffer.from(base64, 'base64').toString('utf-8');
  assert.equal(decoded, 'brainiac:supersecret');
});

test('credentialStore: computeCopypartyAuth returns undefined if username or password is missing', () => {
  assert.equal(computeCopypartyAuth({ copypartyUser: 'brainiac' }), undefined);
  assert.equal(computeCopypartyAuth({ copypartyPass: 'password' }), undefined);
  assert.equal(computeCopypartyAuth({}), undefined);
});

test('credentialStore: clearCredentials removes stored credentials from storage', () => {
  const orig = globalThis.localStorage;
  const mock = new MockStorage();
  (globalThis as unknown as { localStorage: MockStorage }).localStorage = mock;
  try {
    saveCredentials({ beszelToken: 'token-abc' });
    assert.ok(mock.getItem(CREDENTIALS_STORAGE_KEY));

    clearCredentials();
    assert.equal(mock.getItem(CREDENTIALS_STORAGE_KEY), null);
    assert.deepEqual(loadCredentials(), {});
  } finally {
    globalThis.localStorage = orig;
  }
});
