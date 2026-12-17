// Visual-reset slice: coherent late-1990s computer surface copy.
//
// Pure text/framing only — no DOM, no THREE, no Math.random — so the CRT
// screen and the DeskJet paper read as ONE deterministic product surface:
// a stable boot screen, one-step ENTER DESKTOP / RETURN TO ROOM, no launcher
// menu, no fake desktop preview, and no synthetic telemetry. Runs under
// node --test like the rest of the runtime contracts.

import { crtFocusLabel } from './crtFocus.ts';

export interface CrtScreenText {
  title: string;
  status: string;
  hint: string;
}

export const CRT_SCREEN_TITLE: string = "BREEZEOS '94";
export const CRT_SCREEN_HINT: string = 'CLICK MONITOR OR FLOPPY TO ENTER';

// The idle/procedural CRT screen is a stable boot screen, not a fake desktop
// preview. A live floppy boot shows the pending disk; idle shows SYSTEM READY.
export function crtScreenText(
  activeFloppy: string | null | undefined,
  labels: Record<string, string>
): CrtScreenText {
  const label = crtFocusLabel(activeFloppy, labels);
  return {
    title: CRT_SCREEN_TITLE,
    status: label ? `BOOTING ${label}` : 'SYSTEM READY',
    hint: CRT_SCREEN_HINT,
  };
}

// Room badge subtitle: the one-step entry action and the return path, with no
// fixture/telemetry wording on the product surface.
export const ROOM_BADGE_SUBTITLE: string =
  'ENTER DESKTOP to start BreezeOS · 3D ROOM in the taskbar returns here';

// DeskJet tractor-feed paper header: coherent printer framing, no fixture
// telemetry dispatch copy.
export const DESKJET_PAPER_HEADER: string = 'BREEZEOS-94 · DESKJET 500';
export const DESKJET_PAPER_SUBHEADER: string = 'PRINTER READY · TRACTOR FEED';