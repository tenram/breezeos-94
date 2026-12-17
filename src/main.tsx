import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './breeze.css';
import { SpotifyProvider, spotifyAuth } from './spotify/SpotifyProvider';
import { SpotifyError } from './spotify/auth';
import { WindowProvider } from './runtime/WindowProvider';

async function start() {
  const url = new URL(location.href);
  const callback = url.pathname === '/auth/spotify/callback';
  let message = '';
  let connected = false;
  if (callback) {
    // Capture the callback once and scrub its code before rendering or loading the room.
    history.replaceState(null, '', '/');
    try { connected = await spotifyAuth.completeLogin(url); }
    catch (error) { message = error instanceof SpotifyError ? error.message : 'Spotify login failed. Please reconnect.'; }
  }
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <WindowProvider initialView={callback ? 'desktop' : 'room'}>
        <SpotifyProvider initialMessage={message}><App initialSpotifyFocus={connected}/></SpotifyProvider>
      </WindowProvider>
    </React.StrictMode>,
  );
}
void start();