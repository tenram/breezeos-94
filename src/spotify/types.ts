export type Track = {
  uri: string; name: string; artists: string[]; imageUrl: string | null; spotifyUrl: string;
};
export type Playlist = { id: string; uri: string; name: string; spotifyUrl: string };
export type PlaylistItem = { track: Track | null; position: number; playable: boolean; reason?: string };
export type Page<T> = { items: T[]; next: string | null; offset: number };
export type SpotifyTrack = {
  id?: string; uri: string; name: string; type: string; media_type?: string;
  artists?: Array<{ name: string }>; album?: { images: Array<{ url: string }> };
  external_urls?: { spotify?: string }; is_local?: boolean; is_playable?: boolean;
  restrictions?: { reason?: string };
};
export type SDKState = {
  paused: boolean; position: number; duration: number; shuffle: boolean; repeat_mode: 0 | 1 | 2;
  disallows: Record<string, boolean>; track_window: { current_track: SpotifyTrack };
};
export type SDKPlayer = {
  addListener(name: string, callback: (data: any) => void): boolean;
  removeListener(name: string): boolean;
  connect(): Promise<boolean>; disconnect(): void; activateElement(): Promise<void>;
  getCurrentState(): Promise<SDKState | null>; getVolume(): Promise<number>;
  togglePlay(): Promise<void>; previousTrack(): Promise<void>; nextTrack(): Promise<void>;
  seek(ms: number): Promise<void>; setVolume(volume: number): Promise<void>;
};
export type SDK = { Player: new (options: { name: string; volume: number; getOAuthToken: (callback: (token: string) => void) => void }) => SDKPlayer };
declare global {
  interface Window { Spotify?: SDK; onSpotifyWebPlaybackSDKReady?: () => void }
}

export function normalizeTrack(track: SpotifyTrack | null | undefined): Track | null {
  if (!track?.uri || !track.name || track.type !== 'track') return null;
  const id = track.uri.match(/^spotify:track:([a-zA-Z0-9]+)$/)?.[1];
  if (!id) return null;
  const image = track.album?.images?.[0]?.url;
  return {
    uri: track.uri, name: track.name, artists: track.artists?.map(a => a.name) || [],
    imageUrl: image?.startsWith('https://') ? image : null,
    spotifyUrl: `https://open.spotify.com/track/${id}`,
  };
}
