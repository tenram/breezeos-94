# Spotify companion implementation plan

> **For agentic workers:** Use the executing-plans skill to execute tasks inline with phase checkpoints.

**Goal:** Deliver the approved Spotify companion milestone with a classic Winamp-style interface.

**Architecture:** A provider above App owns one Spotify session and playback device.
The player and playlist window consume shared state and commands.
Native browser APIs implement PKCE and authenticated requests.

**Tech stack:** React 19, TypeScript, Vite, browser Web Crypto, Spotify Web Playback SDK, and Spotify Web API.

**Spec:** [Design.md](Design.md)

## Global constraints

- Add no production dependency.
- Never copy the Client Secret into the repository, browser bundle, logs, tests, or documents.
- Keep access tokens out of URLs and localStorage.
- Preserve playback and playlist selection in the provider.
- Honor SDK restrictions and unavailable tracks with disabled controls and explanatory text.
- Do not invent track names, stream quality, successful connections, or analyzer data.
- The user performs Spotify login directly in their browser.

## File responsibilities

| Path | Responsibility |
| --- | --- |
| src/spotify/auth.ts | PKCE transaction, token storage, refresh, and disconnect invalidation |
| src/spotify/api.ts | Authenticated requests, typed failures, and playlist pagination |
| src/spotify/SpotifyProvider.tsx | SDK lifecycle, playback state, library selection, and commands |
| src/spotify/types.ts | Narrow SDK types and shared state types |
| src/components/desktop/WinampPlayer.tsx | Main player and dockable playlist UI |
| src/components/desktop/winamp.css | Scoped classic-player styling and responsive layout |
| src/main.tsx | Mount persistent provider above App |
| src/App.tsx | Callback landing and initial player focus |
| src/components/desktop/BreezeDesktop.tsx | Player window integration without duplicate titlebars |
| src/audio/soundEngine.ts | Temporary session sound suppression, independent of saved mute preference |
| .gitignore, .env.example | Exclude local credentials and describe public Client ID configuration |
| package.json | Small runnable check commands using a development-only test tool if required |
| tests/spotify.test.ts | Authentication, request, lifecycle, and command regression checks |
| tests/spotify-browser.cjs | Browser acceptance checks with mocked Spotify endpoints and SDK |
| README.md | Accurate setup, features, limitations, and live validation steps |

## Task 1: Authentication and callback

**Delivery status:** Implemented. Unit and browser callback checks pass.

**Files:** auth.ts, api.ts, types.ts, main.tsx, App.tsx, .gitignore, .env.example, package.json, tests/spotify.test.ts.

**Interfaces:**

```ts
type TokenSession = { accessToken: string; refreshToken: string; expiresAt: number };
type SpotifyFailure = { kind: 'auth' | 'forbidden' | 'rate-limit' | 'network' | 'api'; message: string; retryAt?: number };
beginLogin(): Promise<void>;
completeLogin(url: URL): Promise<boolean>;
getAccessToken(): Promise<string>;
disconnectAuth(): void;
spotifyRequest<T>(path: string, init?: RequestInit): Promise<T>;
```

- [ ] Add failing checks for mismatched state, a ten-minute expiry, and duplicate callback consumption.
- [ ] Generate state and verifier with crypto.getRandomValues, and generate the challenge with SHA-256.
- [ ] Store state, verifier, redirect URI, and creation time in the pending sessionStorage transaction.
- [ ] Reject missing state before token exchange and check that failure with an automated assertion.
- [ ] Add failing checks for concurrent refresh and retention of an omitted replacement refresh token.
- [ ] Use Node's test runner with a TypeScript-capable runtime, or a small development-only runner if the installed Node cannot execute TypeScript.
- [ ] Implement the interfaces using injected fetch, storage, clock, and crypto where deterministic checks require them.
- [ ] Check the two allowed origins before constructing the callback URI.
- [ ] Implement authorization-denial, network-failure, HTTP 401, HTTP 403, and Retry-After handling.
- [ ] Share one in-flight refresh before expiry and check concurrent callers issue exactly one refresh request.
- [ ] Clear credentials only for invalid refresh credentials, retaining them after transient network failures.
- [ ] Retry HTTP 401 once after refresh and check that a second HTTP 401 returns an authentication error.
- [ ] Block automatic requests until Retry-After expires and check that no request occurs during this interval.
- [ ] Never automatically retry a playback mutation after an ambiguous network failure.
- [ ] Add disconnect generation checks so late exchange or refresh results cannot restore cleared credentials.
- [ ] Remove callback parameters before mounting normal views on success, denial, and exchange failure.
- [ ] Focus the player only after a successful exchange.
- [ ] Check all three callback outcomes for URL cleanup and visible success or retry states.
- [ ] Configure only VITE_SPOTIFY_CLIENT_ID in ignored .env.local from the named external Spotify section.
- [ ] Create .env.example with VITE_SPOTIFY_CLIENT_ID= and no credential value.
- [ ] Show a visible configuration message when the Client ID is missing.
- [ ] Run the authentication checks and npm run build.
- [ ] Check npm run build without credentials and again with only the public Client ID configured.
- [ ] Check no secret value occurs in build artifacts without printing either the secret or artifact contents.

**Check examples:**

```ts
assert.rejects(() => completeLogin(new URL('https://breezy.tenagarcia.es/auth/spotify/callback?code=x&state=wrong')));
assert.equal(tokenExchangeRequests.length, 0);
await Promise.all([getAccessToken(), getAccessToken()]);
assert.equal(refreshRequests.length, 1);
disconnectAuth();
resolvePendingRefresh();
assert.equal(sessionStorage.getItem('breezeos.spotify.session'), null);
```

**Pass condition:** Invalid callbacks never exchange a code, and disconnected sessions cannot return through pending requests.

## Task 2: Persistent playback device

**Delivery status:** Implemented. Browser lifecycle and disconnect-race checks pass.

**Files:** SpotifyProvider.tsx, types.ts, main.tsx, App.tsx, soundEngine.ts, tests/spotify.test.ts, tests/spotify-browser.cjs.

**Interfaces:**

```ts
type Playback = { paused: boolean; position: number; duration: number; track: Track | null; shuffle: boolean; repeat: 0 | 1 | 2 };
type Track = { uri: string; name: string; artists: string[]; imageUrl: string | null; spotifyUrl: string };
type PlayerStatus = 'signed-out' | 'connecting' | 'ready' | 'playback-blocked' | 'unavailable' | 'error';
connect(): Promise<void>;
togglePlay(): Promise<void>;
previous(): Promise<void>;
next(): Promise<void>;
seek(positionMs: number): Promise<void>;
setVolume(volume: number): Promise<void>;
setShuffle(enabled: boolean): Promise<void>;
setRepeat(mode: 0 | 1 | 2): Promise<void>;
disconnect(): void;
```

- [ ] Add a mocked SDK that records constructor calls, listeners, device IDs, commands, and disconnects.
- [ ] Add failing checks for navigation, player closure, StrictMode cleanup, and disconnect during SDK loading.
- [ ] Load the SDK once and clean up instance listeners, timers, and pending operations correctly.
- [ ] Abort outstanding requests on disconnect and invalidate pending playlist results before clearing credentials.
- [ ] Check that a late playlist response after disconnect cannot restore library or playback state.
- [ ] Explain that disconnect ends this app's session without revoking Spotify's account-level grant.
- [ ] Provide https://www.spotify.com/account/apps/ beside the disconnect explanation.
- [ ] Activate playback from a user action and transfer only after the ready event supplies the device ID.
- [ ] Map SDK events and restriction flags into shared state.
- [ ] Implement SDK transport and Web API shuffle/repeat commands for the local device.
- [ ] Interpolate progress from authoritative events and resynchronize on visibility changes.
- [ ] Suppress synthesized application sounds during connection without overwriting saved mute preferences.
- [ ] Run lifecycle and command checks, then npm run build.

**Check examples:**

```ts
await enterDesktop();
await connectMockPlayer();
const device = mockSdk.currentDevice;
await returnToRoom();
await enterDesktop();
assert.equal(mockSdk.currentDevice, device);
assert.equal(mockSdk.activePlayers.length, 1);
await closeAndReopenPlayer();
assert.equal(mockSdk.currentDevice, device);
```

**Pass condition:** One active playback device survives navigation and window closure without authentication or playback reset.

## Task 3: Classic player and playlist window

**Delivery status:** Implemented. Browser interaction, pagination, restriction, and layout checks pass.

**Files:** WinampPlayer.tsx, winamp.css, BreezeDesktop.tsx, SpotifyProvider.tsx, api.ts, tests/spotify-browser.cjs.

**Interfaces:**

```ts
type Page<T> = { items: T[]; next: string | null };
type Playlist = { id: string; uri: string; name: string; spotifyUrl: string };
type PlaylistItem = { track: Track | null; position: number; playable: boolean; reason?: string };
loadPlaylists(next?: string): Promise<void>;
selectPlaylist(playlist: Playlist): Promise<void>;
loadMoreTracks(): Promise<void>;
playItem(item: PlaylistItem): Promise<void>;
```

- [ ] Check current playlist endpoint contracts against Spotify documentation before coding requests.
- [ ] Add failing browser checks for playlist pagination, unavailable items, and delayed results after a selection change.
- [ ] Implement paginated requests with cancellation and allowlisted Spotify API pagination URLs.
- [ ] Play the selected playlist context at the item's original position on the local device.
- [ ] Replace the existing iframe and local animation controls with provider-backed UI.
- [ ] Render the classic chassis, transport, seek slider, clock, title, artwork, attribution, and content link.
- [ ] Provide a neutral playback indicator and remove invented bitrate and sample-rate labels.
- [ ] Add a dockable playlist panel, enlarged mode, and stacked layout at narrow widths.
- [ ] Integrate the player into desktop dragging and taskbar behavior without a second titlebar.
- [ ] Add semantic labels, keyboard focus, readable failure states, and reduced-motion styling.
- [ ] Make docking and enlargement operable with buttons and keyboard, independently of dragging.
- [ ] Check keyboard access to both windows and every player control at desktop and 375-pixel widths.
- [ ] Run browser checks at 1440 by 900 and 375 by 812 pixels.
- [ ] Run npm run build.

**Check examples:**

```ts
await page.getByRole('button', { name: 'Next track', exact: true }).click();
assert.equal(mockSdk.calls.at(-1).name, 'nextTrack');
await selectPlaylistAThenB();
await resolvePlaylistAAfterB();
assert.equal(await selectedPlaylistTitle(), 'Playlist B');
await page.emulateMedia({ reducedMotion: 'reduce' });
```

**Pass condition:** Every enabled control dispatches its real command, and the UI never represents an unconfirmed operation as successful.

## Task 4: Delivery validation

**Delivery status:** Automated checks and independent review pass. User account validation remains pending.

**Files:** README.md, Progress.md, Decisions.md, tests/spotify-browser.cjs.

- [ ] Run the automated checks and npm run build.
- [ ] Check for a repository make check target and run it if present.
- [ ] Capture signed-out, connected, error, narrow-layout, and reduced-motion screenshots.
- [ ] Review screenshots outside automated assertions for resemblance, hierarchy, and readable controls.
- [ ] Request independent implementation review using Design.md, Plan.md, and the implementation diff.
- [ ] Record review findings and correct implementation defects before requesting account validation.
- [ ] Ask the user to log in on the canonical HTTPS origin.
- [ ] Check real playback, previous/next, seeking, volume, shuffle, repeat, playlist selection, navigation, and disconnect.
- [ ] Record actual API restrictions and any unsupported browser behavior.
- [ ] Update README feature claims to match verified behavior.
- [ ] Record the completed task's diff size and rework count in the existing repository metric ledger.

**Pass condition:** Automated and independent checks pass, and the user's Premium account completes the live playback checklist.

## Execution boundaries

Stop after the planning phase for approval.
Execute approved implementation tasks inline, with independent review at the phase boundary.
Do not create commits, push changes, restart services, or change infrastructure without explicit authorization.
The project currently belongs to a parent repository and appears as an untracked directory.
Preserve existing files and installations throughout execution.
