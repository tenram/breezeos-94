import React, { useEffect } from 'react';
import { RoomScene } from './components/room/RoomScene';
import { BreezeDesktop } from './components/desktop/BreezeDesktop';
import { sound } from './audio/soundEngine';
import { useWindowManager } from './runtime/WindowProvider';

export function App({ initialSpotifyFocus = false }: { initialSpotifyFocus?: boolean }) {
  const wm = useWindowManager();
  const [printedAlert, setPrintedAlert] = React.useState<string | null>(null);

  // After a successful OAuth callback, open the player in the desktop view.
  useEffect(() => {
    if (initialSpotifyFocus) wm.launch('winamp');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unified launch routing: room hotspots/props/floppies and notifications all
  // enter through wm.launch, which opens the window and switches to the desktop.
  const handleFocusCRT = (appId?: string) => {
    sound.playWin95Chime();
    if (appId) wm.launch(appId);
    else wm.setView('desktop');
  };

  const handleBackToRoom = () => {
    sound.playDing();
    wm.setView('room');
  };

  const handleTriggerPrinter = (msg: string) => {
    setPrintedAlert(msg);
  };

  return (
    <div className="w-screen h-screen relative bg-[#070b12] overflow-hidden font-sans">
      {wm.view === 'room' ? (
        <RoomScene onFocusCRT={handleFocusCRT} printedAlertText={printedAlert} />
      ) : (
        <BreezeDesktop onBackToRoom={handleBackToRoom} onTriggerPrinter={handleTriggerPrinter} />
      )}
    </div>
  );
}

export default App;