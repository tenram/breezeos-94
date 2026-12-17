# Spotify companion design

## Goal

Make Spotify playback feel like classic Winamp inside BreezeOS.
The music session must survive room navigation and player-window closure.
The user approved this milestone on 2026-10-16.
Implementation requires approval of the written plan.

## Experience

The main player uses a compact graphite chassis, beveled controls, green digits, and a scrolling track title.
Its proportions reference the classic 275-pixel-wide player.
A readable enlarged mode preserves those proportions.
A dockable playlist window provides the user's playlists and track selection.
Artwork, artist, title, Spotify attribution, and a content link remain visible during playback.

The player provides play/pause, previous, next, seek, volume, shuffle, and repeat.
Closing or minimizing a window hides its controls without stopping music.
Returning to the room preserves the same Spotify device and playback session.
The existing desktop shortcut reopens the player.
Disconnect explicitly stops this local SDK session and removes this app's stored credentials.
Disconnect does not revoke Spotify's account-level grant.
Provide https://www.spotify.com/account/apps/ for revocation.

## Architecture

Use the installed React, Three.js, and browser APIs.
Add no production dependency.
Spotify's Web Playback SDK creates the browser playback device.
Spotify's Web API provides playlists, track selection, shuffle, repeat, and transfer to that device.
PKCE means Proof Key for Code Exchange, the browser login flow that does not require a Client Secret.

A Spotify provider wraps App in main.tsx.
It owns authentication, the SDK instance, playback state, request cancellation, and commands.
It remains mounted while App switches between room and desktop.
WinampPlayer consumes provider state rather than owning playback.
Desktop mount changes must not create additional SDK instances.
The SDK loader and effects must tolerate React StrictMode setup and cleanup.

Keep the existing room/desktop switch for this milestone.
Do not preserve the entire desktop by running it invisibly behind the room.
Preserve playback and playlist selection in the provider.
Full desktop-window persistence and the camera transition belong to the next milestone.

## Authentication and configuration

The canonical origin is https://breezy.tenagarcia.es.
The registered callback is https://breezy.tenagarcia.es/auth/spotify/callback.
Local development uses http://127.0.0.1:5173/auth/spotify/callback.
Only these origins may start this implementation's login flow.
For other origins, offer a link to the canonical origin.
Derive the redirect URI from the permitted current origin and the fixed callback path.

Read only the Client ID from the designated Spotify section of the external credentials file during setup.
Write only that public identifier to ignored .env.local as VITE_SPOTIFY_CLIENT_ID.
Never copy the Client Secret into the repository, browser bundle, logs, tests, or documents.
Provide .env.example with an empty Client ID field.
The build must show a configuration message when the Client ID is missing.

Request streaming, user-read-private, user-read-email, user-read-playback-state, and user-modify-playback-state.
Also request playlist-read-private and playlist-read-collaborative for the playlist browser.
Use crypto.getRandomValues for state and verifier, and SHA-256 for the PKCE challenge.
Store the pending state, verifier, and redirect URI in sessionStorage before redirecting.
Reject missing, mismatched, expired, or already consumed state before exchanging the code.
Pending authorization expires after ten minutes.
Consume the authorization transaction once, including under StrictMode.
Remove callback query parameters with history.replaceState before mounting normal application views.
Route successful login to the desktop with the player open.
Route denial or exchange failure to a visible retry message without logging tokens or authorization codes.

Store tokens and expiry in sessionStorage for this browser tab.
Keep access tokens out of URLs and localStorage.
Refresh through one shared in-flight promise before expiry.
Preserve the existing refresh token when Spotify omits a replacement.
On disconnect, abort requests and invalidate pending responses before clearing storage.
On invalid refresh credentials, clear the session and offer reconnect.
On transient network failure, retain the session and offer retry.

## Playback behavior

Provide a deliberate Connect or Enable playback action for browser autoplay requirements.
Wait for SDK readiness before transferring playback to the local device.
Use the SDK for local transport, seek, and volume.
Use Web API requests for shuffle, repeat, and playing a selected playlist item on the local device.
Honor SDK restrictions and unavailable tracks with disabled controls and explanatory text.
Use SDK position and duration as authoritative state.
Interpolate the clock only during playback and resynchronize on SDK events.
Clamp shown progress to track duration.
Refresh state when the tab becomes visible.

Render signed-out, connecting, ready, playback-blocked, unavailable, and error states explicitly.
Handle Premium rejection, token expiry, unsupported protected playback, offline devices, and API denial.
Handle HTTP 429 using Retry-After.
Do not start repeated automatic requests during the wait.
Permit one authentication refresh and retry after HTTP 401.
Never retry playback mutations automatically after ambiguous network failure.
Do not invent track names, stream quality, successful connections, or analyzer data.

Spotify's SDK does not expose raw audio for a spectrum analyzer or equalizer.
Show a neutral playback indicator instead of claiming an audio-reactive spectrum.
Do not implement audio processing, ambient mixing, or music-synchronized room animation.

## Playlist window

Fetch the authenticated user's playlists only after login.
Use explicit Load more controls for paginated playlists and track lists.
Cancel or ignore stale results when switching playlists or disconnecting.
Use endpoint names and response shapes from current Spotify documentation during implementation.
Treat HTTP 403 as an access restriction, not an empty library.
Keep artwork unmodified and provide Spotify links.
Disable missing, local, restricted, or unsupported items with an explanation.
Selecting a playable item starts its playlist context at the matching position.
Account API access may restrict playlists.
Live validation must report these limits explicitly.

## Accessibility and layout

Use semantic buttons and labeled sliders with visible keyboard focus.
Expose elapsed time without announcing every clock tick to screen readers.
Provide keyboard-accessible controls for docking and enlarged mode.
Dragging is optional and cannot be the only way to access either window.
At 375 pixels wide, keep both windows reachable without clipping controls.
Use a stacked layout on small screens and a docked layout when space permits.
Respect reduced motion for the scrolling title.
Keep control sounds silent in Spotify mode to avoid mixing them with the music.
Suppress existing synthesized room/desktop sounds while the Spotify session is connected.
Restore the user's prior mute preference when disconnecting.

## Boundaries

This phase may change the Spotify UI, authentication, player lifecycle, sound suppression, and related configuration.
It may add automated checks and update project documentation.
It must not change Caddy, DNS, service authentication, or other homelab applications.
It must not expose terminals or strip framing protections.
The user performs Spotify login directly in their browser.
No automation receives the user's Spotify password.

## Definition of done

Automated checks cover rejected OAuth state, expired authorization, refresh concurrency, disconnect races, and API failure states.
Browser checks prove one SDK instance survives room navigation and closing/reopening the player.
Browser checks prove transport actions dispatch correct commands and stale playlist results cannot replace current selection.
The build passes without credentials and with the public Client ID configured.
At desktop and 375-pixel widths, all player controls remain reachable by keyboard.
An independent reviewer approves the implementation against this document.
The user completes a real Premium-account playback check on the canonical HTTPS origin.
Until that live check passes, report the milestone as awaiting account validation.

## Sources

- Playback: https://developer.spotify.com/documentation/web-playback-sdk
- Authorization: https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
- Redirects: https://developer.spotify.com/documentation/web-api/concepts/redirect_uri
- Access limits: https://developer.spotify.com/documentation/web-api/concepts/quota-modes
- Policy: https://developer.spotify.com/policy
