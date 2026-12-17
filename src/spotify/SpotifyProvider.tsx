import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { allowedOrigins, createAuth, SpotifyError } from './auth.ts';
import { createApi } from './api.ts';
import { normalizeTrack } from './types.ts';
import type { Page, Playlist, PlaylistItem, SDK, SDKPlayer, SDKState, SpotifyTrack } from './types.ts';
import { sound } from '../audio/soundEngine';

const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID || '';
export const spotifyAuth = createAuth(clientId, { storage: sessionStorage, origin: location.origin, fetch, now: Date.now, crypto });
const api = createApi(spotifyAuth);
let sdkPromise: Promise<SDK> | null = null;
function loadSDK(): Promise<SDK> {
  if (window.Spotify) return Promise.resolve(window.Spotify);
  if (!sdkPromise) {
    sdkPromise = new Promise<SDK>((resolve, reject) => {
      const script = document.createElement('script');
      const timer = window.setTimeout(() => fail(), 15000);
      function fail() {
        clearTimeout(timer); script.remove(); sdkPromise = null;
        reject(new SpotifyError('api', 'Spotify player could not load. Check your connection or browser blocker, then retry.'));
      }
      window.onSpotifyWebPlaybackSDKReady = () => {
        clearTimeout(timer);
        if (window.Spotify) resolve(window.Spotify); else fail();
      };
      script.src = 'https://sdk.scdn.co/spotify-player.js'; script.async = true; script.onerror = fail;
      document.head.appendChild(script);
    });
  }
  return sdkPromise;
}
const emptyPage = <T,>(): Page<T> => ({ items: [], next: null, offset: 0 });

function useSpotifyController(initialMessage: string) {
  const [authenticated, setAuthenticated] = useState(spotifyAuth.hasSession);
  const [status, setStatus] = useState<'signed-out' | 'connecting' | 'ready' | 'playback-blocked' | 'unavailable' | 'error'>(authenticated ? 'unavailable' : 'signed-out');
  const [message, setMessage] = useState(initialMessage);
  const [state, setState] = useState<SDKState | null>(null);
  const [volume, setVolumeState] = useState(.75);
  const [position, setPosition] = useState(0);
  const [busy, setBusy] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [playlists, setPlaylists] = useState<Page<Playlist>>(emptyPage);
  const [selected, setSelected] = useState<Playlist | null>(null);
  const [tracks, setTracks] = useState<Page<PlaylistItem>>(emptyPage);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [tracksBusy, setTracksBusy] = useState(false);
  const player = useRef<SDKPlayer | null>(null);
  const device = useRef('');
  const epoch = useRef(0);
  const selection = useRef(0);
  const libraryRequest = useRef(0);
  const playlistAbort = useRef<AbortController | null>(null);
  const tracksAbort = useRef<AbortController | null>(null);
  const readyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearPlayback() {
    epoch.current++; selection.current++; libraryRequest.current++;
    if (readyTimer.current) clearTimeout(readyTimer.current);
    playlistAbort.current?.abort(); tracksAbort.current?.abort();
    player.current?.disconnect(); player.current = null; device.current = '';
    setState(null); setPosition(0); setSelected(null); setPlaylists(emptyPage()); setTracks(emptyPage());
    setBusy(false); setLibraryBusy(false); setTracksBusy(false);
  }
  function disconnect() {
    clearPlayback(); spotifyAuth.disconnect(); setAuthenticated(false); setStatus('signed-out'); setMessage('');
  }
  function report(error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    if (!spotifyAuth.hasSession()) { clearPlayback(); setAuthenticated(false); setStatus('signed-out'); }
    setMessage(error instanceof SpotifyError ? error.message : 'Spotify could not complete this action. Please retry.');
  }
  async function run(action: () => Promise<unknown>) {
    const version = epoch.current;
    setBusy(true); setMessage('');
    try { await action(); return true; } catch (error) { if (version === epoch.current) report(error); return false; }
    finally { if (version === epoch.current) setBusy(false); }
  }
  function update(next: SDKState | null, version: number) {
    if (version !== epoch.current) return;
    setState(next ? { ...next } : null); setPosition(next?.position || 0);
  }
  useEffect(() => {
    sound.setSpotifySuppressed(authenticated);
    if (authenticated) void loadSDK().catch(error => setMessage(error.message));
    return () => sound.setSpotifySuppressed(false);
  }, [authenticated]);
  useEffect(() => () => {
    epoch.current++; playlistAbort.current?.abort(); tracksAbort.current?.abort();
    if (readyTimer.current) clearTimeout(readyTimer.current);
    player.current?.disconnect(); player.current = null;
  }, []);
  useEffect(() => {
    const base = state?.position || 0, started = performance.now();
    setPosition(base);
    if (!state || state.paused) return;
    const timer = setInterval(() => setPosition(Math.min(state.duration, base + performance.now() - started)), 500);
    return () => clearInterval(timer);
  }, [state]);
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState !== 'visible' || !player.current) return;
      const version = epoch.current;
      void player.current.getCurrentState().then(next => update(next, version)).catch(error => { if (version === epoch.current) report(error); });
    };
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  async function transfer(id: string, version: number) {
    await api.request('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [id], play: false }) });
    if (version !== epoch.current || !player.current) return;
    const current = player.current;
    const [nextState, currentVolume] = await Promise.all([current.getCurrentState(), current.getVolume()]);
    if (version !== epoch.current) return;
    setStatus('ready'); update(nextState, version); setVolumeState(currentVolume);
  }
  async function connect() {
    const success = await run(async () => {
      const version = epoch.current;
      setStatus('connecting');
      const sdk = await loadSDK();
      if (version !== epoch.current) return;
      if (!player.current) {
        const instance = new sdk.Player({ name: "BreezeOS '94 · Winamp", volume,
          getOAuthToken: callback => { void spotifyAuth.getAccessToken().then(token => { if (version === epoch.current) callback(token); }).catch(report); },
        });
        player.current = instance;
        const live = () => version === epoch.current && player.current === instance;
        instance.addListener('ready', ({ device_id }: { device_id: string }) => {
          if (!live()) return; device.current = device_id;
          if (readyTimer.current) clearTimeout(readyTimer.current);
          void transfer(device_id, version).catch(error => { if (live()) { setStatus('unavailable'); report(error); } });
        });
        instance.addListener('not_ready', () => { if (live()) { if (readyTimer.current) clearTimeout(readyTimer.current); device.current = ''; setStatus('unavailable'); update(null, version); } });
        instance.addListener('player_state_changed', (next: SDKState | null) => { if (live()) update(next, version); });
        instance.addListener('autoplay_failed', () => { if (live()) { setStatus('playback-blocked'); setMessage('Your browser needs another click. Enable playback to continue.'); } });
        for (const event of ['initialization_error', 'authentication_error', 'account_error', 'playback_error']) {
          instance.addListener(event, () => {
            if (!live()) return;
            if (readyTimer.current) clearTimeout(readyTimer.current);
            setStatus('error');
            setMessage(event === 'account_error' ? 'Spotify Premium is required for this player.' : event === 'initialization_error' ? 'This browser cannot play protected Spotify audio. Try a supported browser.' : 'Spotify playback failed. Enable playback again or reconnect your account.');
          });
        }
        readyTimer.current = setTimeout(() => {
          if (live() && !device.current) { setStatus('unavailable'); setMessage('Spotify device did not become ready. Enable playback again.'); }
        }, 15000);
        await instance.activateElement();
        if (!live()) return;
        const connected = await instance.connect();
        if (!live()) { instance.disconnect(); return; }
        if (!connected) throw new SpotifyError('api', 'Spotify device did not connect. Enable playback again.');
      } else {
        const instance = player.current;
        await instance.activateElement();
        if (version !== epoch.current || player.current !== instance) return;
        if (device.current) await transfer(device.current, version);
        else {
          const connected = await instance.connect();
          if (version !== epoch.current) { instance.disconnect(); return; }
          if (!connected) throw new SpotifyError('api', 'Spotify device is unavailable. Retry or reconnect.');
        }
      }
    });
    // A failed SDK load must leave an actionable retry instead of a permanent connecting state.
    if (!success && readyTimer.current) clearTimeout(readyTimer.current);
    setStatus(previous => previous === 'connecting' && (!success || !player.current) ? 'unavailable' : previous);
  }
  async function login() {
    await run(async () => { location.assign(await spotifyAuth.beginLogin()); });
  }
  async function command(action: (p: SDKPlayer, version: number) => Promise<unknown>) {
    await run(async () => {
      if (!player.current || status !== 'ready') throw new SpotifyError('api', 'Enable playback first.');
      await action(player.current, epoch.current);
    });
  }
  async function loadPlaylists(next?: string) {
    playlistAbort.current?.abort(); const abort = new AbortController(); playlistAbort.current = abort;
    const version = ++libraryRequest.current, authVersion = epoch.current;
    setLibraryBusy(true); setMessage('');
    try {
      const page = await api.request<Page<{ id: string; name: string; uri: string }>>(next || '/me/playlists?limit=20', { signal: abort.signal });
      if (version !== libraryRequest.current || authVersion !== epoch.current) return;
      const items = page.items.filter(p => p && /^[a-zA-Z0-9]+$/.test(p.id)).map(p => ({ ...p, spotifyUrl: `https://open.spotify.com/playlist/${p.id}` }));
      setPlaylists(previous => ({ ...page, items: next ? [...previous.items, ...items] : items }));
    } catch (error) { if (version === libraryRequest.current && authVersion === epoch.current) report(error); }
    finally { if (version === libraryRequest.current && authVersion === epoch.current) setLibraryBusy(false); }
  }
  async function loadTracks(playlist: Playlist, next?: string, version = selection.current) {
    tracksAbort.current?.abort(); const abort = new AbortController(); tracksAbort.current = abort;
    const authVersion = epoch.current;
    setTracksBusy(true); setMessage('');
    try {
      const page = await api.request<Page<{ item?: SpotifyTrack | null; track?: SpotifyTrack | null; is_local?: boolean }>>(next || `/playlists/${encodeURIComponent(playlist.id)}/items?limit=20`, { signal: abort.signal });
      if (version !== selection.current || authVersion !== epoch.current) return;
      const items = page.items.map((entry, index) => {
        const raw = entry?.item ?? entry?.track, track = normalizeTrack(raw);
        const reason = entry?.is_local || raw?.is_local ? 'Local file' : !track ? 'Unavailable or unsupported item' : raw?.is_playable === false || raw?.restrictions ? 'Restricted by Spotify' : undefined;
        return { track, position: page.offset + index, playable: !reason, reason };
      });
      setTracks(previous => ({ ...page, items: next ? [...previous.items, ...items] : items }));
    } catch (error) { if (version === selection.current && authVersion === epoch.current) report(error); }
    finally { if (version === selection.current && authVersion === epoch.current) setTracksBusy(false); }
  }
  function selectPlaylist(playlist: Playlist) {
    selection.current++; setSelected(playlist); setTracks(emptyPage());
    void loadTracks(playlist);
  }
  return {
    authenticated, configured: Boolean(clientId), allowedOrigin: allowedOrigins.includes(location.origin), status, message, busy, controlsVisible, setControlsVisible,
    state, position, volume, track: normalizeTrack(state?.track_window.current_track), playlists, selected, tracks, libraryBusy, tracksBusy,
    login, connect, disconnect, loadPlaylists, selectPlaylist,
    loadMoreTracks: () => { if (selected && tracks.next) void loadTracks(selected, tracks.next); },
    togglePlay: () => command(p => p.togglePlay()), previous: () => command(p => p.previousTrack()), next: () => command(p => p.nextTrack()),
    seek: (ms: number) => command(p => p.seek(Math.max(0, Math.min(state?.duration || 0, ms)))),
    setVolume: (v: number) => command(async (p, version) => { await p.setVolume(v); const nextVolume = await p.getVolume(); if (version === epoch.current) setVolumeState(nextVolume); }),
    setShuffle: (value: boolean) => command(async (p, version) => { await api.request(`/me/player/shuffle?state=${value}&device_id=${encodeURIComponent(device.current)}`, { method: 'PUT' }); update(await p.getCurrentState(), version); }),
    setRepeat: (mode: 0 | 1 | 2) => command(async (p, version) => { await api.request(`/me/player/repeat?state=${['off', 'context', 'track'][mode]}&device_id=${encodeURIComponent(device.current)}`, { method: 'PUT' }); update(await p.getCurrentState(), version); }),
    playItem: (item: PlaylistItem) => command(async () => {
      if (!selected || !item.playable) return;
      if (state?.disallows.interrupting_playback) throw new SpotifyError('api', 'Spotify does not allow interrupting this item.');
      await api.request(`/me/player/play?device_id=${encodeURIComponent(device.current)}`, { method: 'PUT', body: JSON.stringify({ context_uri: selected.uri, offset: { position: item.position } }) });
    }),
  };
}
const SpotifyContext = createContext<ReturnType<typeof useSpotifyController> | null>(null);
export function SpotifyProvider({ children, initialMessage = '' }: { children: React.ReactNode; initialMessage?: string }) {
  const value = useSpotifyController(initialMessage);
  const track = value.track;
  return <SpotifyContext.Provider value={value}>{children}
    {track && value.state?.paused === false && !value.controlsVisible && <section className="wa-background" aria-label="Background Spotify playback">
      <a href={track.spotifyUrl} target="_blank" rel="noreferrer">{track.imageUrl && <img src={track.imageUrl} alt={`Artwork for ${track.name}`}/>}<span><strong>{track.name}</strong><span>{track.artists.join(', ')}</span><small>Playing from Spotify</small></span></a>
      <button aria-label="Pause background playback" disabled={value.busy || value.state.disallows.pausing} onClick={() => void value.togglePlay()}>Ⅱ</button>
    </section>}
  </SpotifyContext.Provider>;
}
export function useSpotify() {
  const value = useContext(SpotifyContext);
  if (!value) throw new Error('SpotifyProvider is missing');
  return value;
}
