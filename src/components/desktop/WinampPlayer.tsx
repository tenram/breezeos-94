import React, { useEffect, useState } from 'react';
import { useSpotify } from '../../spotify/SpotifyProvider';
import './winamp.css';

function SpotifyMark() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-label="Spotify" role="img"><circle cx="12" cy="12" r="12" fill="#1ed760"/><g fill="none" stroke="#101510" strokeWidth="1.5" strokeLinecap="round"><path d="M5 9c5-2 9-1 14 1M6 12c4-1.5 8-1 12 1M7 15c3-1 6-.5 10 1"/></g></svg>;
}
const clock = (ms: number) => `${Math.floor(ms / 60000).toString().padStart(2, '0')}:${Math.floor(ms / 1000 % 60).toString().padStart(2, '0')}`;

export function WinampPlayer({ onClose, onMinimize, onTitlePointerDown }: {
  onClose?: () => void; onMinimize?: () => void; onTitlePointerDown?: (event: React.PointerEvent) => void;
}) {
  const s = useSpotify();
  useEffect(() => { s.setControlsVisible(true); return () => s.setControlsVisible(false); }, [s.setControlsVisible]);
  const [enlarged, setEnlarged] = useState(false);
  const [docked, setDocked] = useState(true);
  const [playlistOpen, setPlaylistOpen] = useState(true);
  const ready = s.status === 'ready' && !s.busy;
  const restrictions = s.state?.disallows || {};
  const transport = ready && Boolean(s.track);
  const title = s.track ? `${s.track.artists.join(', ')} — ${s.track.name}` : "BREEZEOS '94 · YOUR MUSIC, ISLAND TIME";
  const statusText = !s.authenticated ? 'NOT CONNECTED' : s.status === 'connecting' ? 'CONNECTING' : s.status === 'ready' ? s.state?.paused === false ? 'PLAYING' : 'PAUSED' : 'ENABLE PLAYBACK';
  return (
    <section aria-label="Breezeamp Spotify player" className={`wa-workspace ${enlarged ? 'wa-enlarged' : ''} ${docked ? '' : 'wa-undocked'}`}>
      <div className="wa-chassis">
        <header className="wa-titlebar" onPointerDown={onTitlePointerDown}>
          <span className="wa-bolt" aria-hidden="true">ϟ</span><span className="wa-title-rule"/><span>BREEZEAMP</span><span className="wa-title-rule"/>
          <div className="wa-window-buttons" onPointerDown={e => e.stopPropagation()}>
            <button aria-label="Minimize player" onClick={onMinimize}>_</button>
            <button aria-label={enlarged ? 'Compact player' : 'Enlarge player'} onClick={() => setEnlarged(!enlarged)}>▤</button>
            <button aria-label="Close player" onClick={onClose}>×</button>
          </div>
        </header>
        <div className="wa-body">
          <div className="wa-display">
            <div className="wa-digits"><span className="wa-play-light" aria-hidden="true">{s.state?.paused === false ? '▶' : 'Ⅱ'}</span><time aria-label="Elapsed time">{clock(s.position)}</time></div>
            <div className="wa-indicator"><span className={s.state?.paused === false ? 'wa-led wa-led-on' : 'wa-led'}/><span>{statusText}</span><small>SPOTIFY CONNECT</small></div>
          </div>
          <div className="wa-ticker" title={title}><span>{title}</span></div>
          <div className="wa-seek-row">
            <input aria-label="Seek" type="range" min="0" max={Math.max(1, s.state?.duration || 1)} step="1000" value={s.position} disabled={!transport || restrictions.seeking} onChange={e => void s.seek(Number(e.target.value))}/>
            <span>{clock(s.state?.duration || 0)}</span>
          </div>
          <div className="wa-controls">
            <div className="wa-transport">
              <button aria-label="Previous track" disabled={!transport || restrictions.skipping_prev} onClick={() => void s.previous()}>⏮</button>
              <button aria-label={s.state?.paused === false ? 'Pause' : 'Play'} disabled={!transport || (s.state?.paused === false ? restrictions.pausing : restrictions.resuming)} onClick={() => void s.togglePlay()}>{s.state?.paused === false ? 'Ⅱ' : '▶'}</button>
              <button aria-label="Next track" disabled={!transport || restrictions.skipping_next} onClick={() => void s.next()}>⏭</button>
            </div>
            <div className="wa-modes">
              <button aria-label="Shuffle" aria-pressed={s.state?.shuffle || false} disabled={!transport || restrictions.toggling_shuffle} onClick={() => void s.setShuffle(!s.state?.shuffle)}>SHUF</button>
              <button aria-label="Repeat" aria-pressed={Boolean(s.state?.repeat_mode)} disabled={!transport || restrictions.toggling_repeat_context || restrictions.toggling_repeat_track} onClick={() => void s.setRepeat(((s.state?.repeat_mode || 0) + 1) % 3 as 0 | 1 | 2)}>REP{s.state?.repeat_mode === 2 ? ' 1' : ''}</button>
            </div>
          </div>
          <div className="wa-volume-row"><span>VOL</span><input aria-label="Spotify volume" type="range" min="0" max="100" value={Math.round(s.volume * 100)} disabled={!ready} onChange={e => void s.setVolume(Number(e.target.value) / 100)}/><span>{Math.round(s.volume * 100)}%</span><button aria-label="Show playlist" aria-pressed={playlistOpen} onClick={() => setPlaylistOpen(!playlistOpen)}>PL</button></div>
          <div className="wa-now-playing">
            {s.track?.imageUrl ? <a href={s.track.spotifyUrl} target="_blank" rel="noreferrer"><img src={s.track.imageUrl} alt={`Artwork for ${s.track.name}`}/></a> : <span className="wa-art-placeholder" aria-hidden="true">♫</span>}
            <div>{s.track ? <><a href={s.track.spotifyUrl} target="_blank" rel="noreferrer">{s.track.name}</a><span>{s.track.artists.join(', ')}</span></> : <><strong>A little closer to 1994.</strong><span>Your playlists. A familiar place.</span></>}</div>
          </div>
          {s.message && <p className="wa-message" role="alert">{s.message}</p>}
          {!s.configured ? <p className="wa-message">Spotify Client ID is missing. Configure VITE_SPOTIFY_CLIENT_ID.</p> : !s.allowedOrigin ? <p className="wa-message"><a href="https://breezy.tenagarcia.es">Open BreezeOS over HTTPS to connect Spotify.</a></p> : !s.authenticated ? <button className="wa-connect" disabled={s.busy} onClick={() => void s.login()}>Connect Spotify</button> : s.status !== 'ready' ? <button className="wa-connect" disabled={s.busy || s.status === 'connecting'} onClick={() => void s.connect()}>{s.status === 'connecting' ? 'Connecting…' : 'Enable playback'}</button> : null}
          {Object.values(restrictions).some(Boolean) && <p className="wa-hint">Spotify restricts some controls for this item.</p>}
          <footer className="wa-footer"><a href="https://open.spotify.com" target="_blank" rel="noreferrer"><SpotifyMark/> Spotify</a><span>CARIBBEAN EDITION</span></footer>
        </div>
      </div>
      {playlistOpen && <section className="wa-chassis wa-playlist" aria-label="Spotify playlist window">
        <header className="wa-titlebar"><span className="wa-title-rule"/><span>PLAYLIST EDITOR</span><span className="wa-title-rule"/><button aria-label={docked ? 'Undock playlist' : 'Dock playlist'} onClick={() => setDocked(!docked)}>{docked ? '↗' : '↙'}</button></header>
        <div className="wa-library-toolbar"><button disabled={!s.authenticated || s.libraryBusy} onClick={() => void s.loadPlaylists()}>{s.libraryBusy ? 'Loading…' : 'Load playlists'}</button><span>{s.playlists.items.length} loaded</span></div>
        <div className="wa-library-grid">
          <nav aria-label="Your Spotify playlists" className="wa-playlists-list">
            {!s.playlists.items.length && <p>{s.authenticated ? 'Load your playlists to begin.' : 'Connect Spotify to browse.'}</p>}
            {s.playlists.items.map((p, i) => <button key={`${p.id}-${i}`} aria-pressed={s.selected?.id === p.id} onClick={() => s.selectPlaylist(p)}>{p.name}</button>)}
            {s.playlists.next && <button disabled={s.libraryBusy} onClick={() => void s.loadPlaylists(s.playlists.next!)}>Load more playlists</button>}
          </nav>
          <div className="wa-tracks-list" aria-label="Playlist tracks" aria-busy={s.tracksBusy}>
            {s.selected ? <a className="wa-selected" href={s.selected.spotifyUrl} target="_blank" rel="noreferrer">{s.selected.name} ↗</a> : <p>Choose a playlist.</p>}
            {s.tracksBusy && <p role="status">Loading tracks…</p>}
            {!s.tracksBusy && s.selected && !s.tracks.items.length && <p>No tracks loaded. Spotify permits contents for owned or collaborative playlists.</p>}
            {s.tracks.items.map(item => <button key={item.position} disabled={!item.playable || !ready || restrictions.interrupting_playback} title={item.reason || (restrictions.interrupting_playback ? 'Spotify does not allow interrupting this item.' : 'Play on BreezeOS')} aria-label={`${item.playable ? 'Play' : item.reason}: ${item.track?.name || 'Unavailable item'}`.replace('Play:', 'Play')} onClick={() => void s.playItem(item)}><span className="wa-track-number">{String(item.position + 1).padStart(2, '0')}.</span><span>{item.track?.name || 'Unavailable item'}{item.reason && <small>{item.reason}</small>}</span></button>)}
            {s.tracks.next && <button disabled={s.tracksBusy} onClick={s.loadMoreTracks}>Load more tracks</button>}
          </div>
        </div>
        <div className="wa-library-note">Spotify library · owned & collaborative playlists</div>
      </section>}
      {s.authenticated && <details className="wa-account"><summary>Spotify connection</summary><p>Disconnect ends this app's session. It does not revoke Spotify's account grant.</p><button onClick={s.disconnect}>Disconnect Spotify</button><a href="https://www.spotify.com/account/apps/" target="_blank" rel="noreferrer">Manage account access ↗</a></details>}
    </section>
  );
}
