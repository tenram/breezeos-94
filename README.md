# BreezeOS '94

A retro Caribbean home-office prototype with a Spotify companion styled after classic Winamp.

## Open BreezeOS

- Canonical address: https://breezy.tenagarcia.es
- Local development: http://127.0.0.1:5173

## Spotify companion

Breezeamp replaces the previous Spotify iframe wrapper.
It uses the official Web Playback SDK for browser playback and the Web API for playlist access.
PKCE means Proof Key for Code Exchange, the browser login flow that needs no Client Secret.

Implemented controls include play/pause, previous/next, seeking, volume, shuffle, repeat, and playlist selection.
The playlist panel provides docking and a compact or enlarged player layout.
The Spotify session survives room navigation and closing or minimizing the player.
A background badge keeps track information visible when the player is hidden.
Synthesized application sounds remain suppressed during the Spotify connection.

**Status:** Automated checks pass. Real Premium-account playback still requires user validation.

### Configure Spotify

1. Create a Spotify developer app with Web API and Web Playback SDK access.
2. Register `https://breezy.tenagarcia.es/auth/spotify/callback` as a redirect URI.
3. Register `http://127.0.0.1:5173/auth/spotify/callback` for local development.
4. Set `VITE_SPOTIFY_CLIENT_ID` in ignored `.env.local` to the app's public Client ID.
5. Add permitted accounts to the developer app's user allowlist where required.

Use `.env.example` as the configuration template.
Never put a Client Secret in a `VITE_` variable.
Tokens remain in sessionStorage for the browser tab.
Disconnect clears this app's credentials and stops its local playback session.
Remove the account-level grant separately at https://www.spotify.com/account/apps/.

### Validate real playback

1. Open the canonical HTTPS address.
2. Enter the desktop.
3. Select Connect Spotify.
4. Complete Spotify's login and consent screen.
5. Select Enable playback after returning to BreezeOS.
6. Load your playlists.
7. Select a playlist that you own or collaborate on.
8. Select a playable track.
9. Check transport, seeking, volume, shuffle, and repeat.
10. Return to the room to check continuous playback.
11. Reopen the player to check preserved playback and playlist selection.
12. Disconnect to check session cleanup.

Spotify Premium and a browser supporting protected playback are required.
The API currently restricts playlist contents to playlists you own or collaborate on.
Restricted items and operations appear disabled, with explanatory messages.
The SDK does not expose raw audio for spectrum analysis or equalization.
Breezeamp therefore shows a playback indicator, not a simulated audio analyzer.
Offline downloads and complete Spotify-client feature parity are outside this milestone.
Some mobile browsers require additional playback gestures or control volume through the device.

## Existing room and desktop

The prototype includes a 3D desk, CRT, tower, printer, trackball, window, books, and cassette props.
Floppy selection provides an animated service-launch interaction.
The desktop includes draggable windows and optional scanlines.
Mechanical sound effects use the Web Audio API.

Beszel, Copyparty, Immich, agent views, the studio, terminal, and printer feed remain demonstration interfaces.
Their displayed metrics, files, command responses, and connection claims do not prove real service integration.
Their integrations and the room's visual reconstruction follow the Spotify milestone.

## Development checks

Use Node.js 24 or later for the TypeScript checks.

```sh
npm install
npm run dev
npm run check
```

Browser checks require an existing Playwright installation with Chromium.
Set `NODE_PATH` to that installation's `node_modules` directory, then run `npm run test:browser`.
Set `TARGET_URL` to check another running instance.
The default is `http://127.0.0.1:5173`.
Checks mock Spotify's external services and write screenshots to ignored `test-results/`.
They never request a real user's password or access tokens.

The production build retains the existing large-bundle warning.
See [Design.md](Design.md), [Plan.md](Plan.md), and [Progress.md](Progress.md) for scope and delivery status.
