import React, { useState, useRef, useEffect } from 'react';
import { sound } from '../../../audio/soundEngine';
import { FixtureBadge } from '../FixtureBadge';
import { TERMINAL_RECORD, reduceTerminalSession, terminalCommandReport, terminalSummary } from '../../../services/terminals';

export const TerminalView: React.FC = () => {
  const [history, setHistory] = useState<Array<{ text: string; type?: 'input' | 'output' | 'error' | 'success' }>>([
    { text: 'BreezeOS 94 Kernel v4.14.0 (x86_64-pc-caribbean)', type: 'output' },
    { text: 'Type "help" for a list of available homelab commands.\n', type: 'output' }
  ]);
  const [inputVal, setInputVal] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const lane = terminalSummary();
  const opencodeAttach = reduceTerminalSession(
    { phase: 'none', agent: 'opencode' },
    { type: 'attach' },
    { bridgeVerified: TERMINAL_RECORD.opencode.bridgeVerified, authenticated: true },
  );
  const agyAttach = reduceTerminalSession(
    { phase: 'none', agent: 'agy' },
    { type: 'attach' },
    { bridgeVerified: TERMINAL_RECORD.agy.bridgeVerified, authenticated: true },
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history]);

  const handleCommand = (cmdStr: string) => {
    const trimmed = cmdStr.trim();
    if (!trimmed) return;

    sound.playKeyClick();
    const newHist = [...history, { text: `brainiac@breezeos:~$ ${trimmed}`, type: 'input' as const }];
    const parts = trimmed.split(' ');
    const cmd = parts[0].toLowerCase();

    switch (cmd) {
      case 'help':
        newHist.push({
          text: `AVAILABLE COMMANDS:
  agy           - Show AGY terminal attach status (secure attach)
  opencode      - Show OpenCode terminal attach status (secure attach)
  attach        - attach <agy|opencode>: request a session (refused until a verified bridge exists)
  killmonger    - Show Hermes SRE Agent attach status (unresolved)
  beszel        - Show Beszel cluster telemetry attach status (unresolved)
  copyparty     - Display Copyparty file server mounts & LAN URL
  immich        - Show Immich photo library vault status
  neofetch      - Display 1994 Caribbean hardware system profile
  chime         - Play iconic Windows 95 startup chime
  degauss       - Trigger CRT monitor electromagnetic degauss coil
  clear         - Clear terminal screen`,
          type: 'output'
        });
        break;

      case 'neofetch':
        newHist.push({
          text: `
    .---.      brainiac@breezeos-94
   /     \\     --------------------
  | () () |    OS: BreezeOS '94 (Caribbean Edition)
   \\  -  /     Host: 486 DX2-66 MHz (Turbo Engaged)
    \`---\`      Kernel: Linux 6.12-caribbean-sre
               Uptime: 42 days, 16 hours
               Packages: 1994 (apt), 6 (docker)
               Shell: zsh 5.9
               Terminal: 15" Trinitron CRT (800x600 @ 75Hz)
               CPU: Intel 486 DX2 @ 66MHz (Overclocked)
               GPU: S3 Trio64 V+ (2MB VRAM)
               Memory: 32MB FPM RAM / 64GB ECC Host
               Disk: 12TB ZFS RAID-Z2 (Copyparty pool)
               Audio: Sound Blaster 16 + Winamp 2.x (Spotify)
          `,
          type: 'success'
        });
        break;

      case 'agy':
        newHist.push({
          text: `[ANTIGRAVITY CLI] Secure attach UNRESOLVED: no verified authenticated AGY bridge exists.
This terminal is a labeled fixture. No real session is open.`,
          type: 'error'
        });
        break;

      case 'opencode':
        newHist.push({
          text: `[OPENCODE] Secure attach UNRESOLVED: no verified authenticated OpenCode bridge exists.
This terminal is a labeled fixture. No real session is open.`,
          type: 'error'
        });
        break;

      case 'attach':
        {
          const agent = parts[1] === 'agy' ? 'agy' : parts[1] === 'opencode' ? 'opencode' : null;
          if (!agent) {
            newHist.push({ text: `usage: attach <agy|opencode>. No agent is attached until a verified bridge exists for it.`, type: 'error' });
            break;
          }
          const ctx = { bridgeVerified: agent === 'agy' ? TERMINAL_RECORD.agy.bridgeVerified : TERMINAL_RECORD.opencode.bridgeVerified, authenticated: true };
          const result = reduceTerminalSession({ phase: 'none', agent }, { type: 'attach' }, ctx);
          if (result.phase === 'unavailable') {
            newHist.push({ text: `attach ${agent}: refused (${result.error.code}). ${result.error.message}`, type: 'error' });
          } else if (result.phase === 'unauthorized') {
            newHist.push({ text: `attach ${agent}: requires an authenticated user.`, type: 'error' });
          } else if (result.phase === 'active') {
            newHist.push({ text: `attach ${agent}: session attached (viewAttached=${result.viewAttached}, jobAlive=${result.jobAlive}).`, type: 'success' });
          }
        }
        break;

      case 'killmonger':
        newHist.push({ text: terminalCommandReport('killmonger'), type: 'error' });
        break;

      case 'beszel':
        newHist.push({ text: terminalCommandReport('beszel'), type: 'error' });
        break;

      case 'degauss':
        sound.playDegauss();
        newHist.push({ text: '*** CRT DEGAUSS TRIGGERED! Electromagnetic coil firing... ***', type: 'error' });
        break;

      case 'chime':
      case 'synth':
        sound.playWin95Chime();
        newHist.push({
          text: '🌴 Windows 95 Harmonic Startup Chime triggered.',
          type: 'success'
        });
        break;

      case 'clear':
        setHistory([]);
        setInputVal('');
        return;

      default:
        newHist.push({
          text: `breezeos: command not found: ${cmd}. Type "help" for available commands.`,
          type: 'error'
        });
        break;
    }

    setHistory(newHist);
    setInputVal('');
  };

  return (
    <div className="flex flex-col h-full bg-[#0a0f0d] text-[#00ff44] font-mono text-xs p-3 select-text overflow-hidden">
      <FixtureBadge appId="terminal" />
      <div className="flex items-center justify-between gap-2 border border-[#003311] bg-[#06140c] px-2 py-1 mb-2">
        <span className="text-cyan-300 font-bold">
          CLI ATTACH: UNRESOLVED
        </span>
        <span className="text-[#00ff44]/80">
          opencode {opencodeAttach.phase !== 'active' ? '(no verified bridge)' : '(bridge)'} · agy {agyAttach.phase !== 'active' ? '(no verified bridge)' : '(bridge)'}
        </span>
        <span className="text-[#00ff44]/60">status: {lane.envelope.status}</span>
      </div>
      <div className="flex-1 overflow-y-auto space-y-1 pr-1 font-mono leading-relaxed">
        {history.map((line, idx) => (
          <div
            key={idx}
            className={`whitespace-pre-wrap ${
              line.type === 'input'
                ? 'text-cyan-300 font-bold'
                : line.type === 'error'
                ? 'text-rose-400'
                : line.type === 'success'
                ? 'text-emerald-300'
                : 'text-[#00ff44]'
            }`}
          >
            {line.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleCommand(inputVal);
        }}
        className="flex items-center gap-1.5 pt-2 border-t border-[#003311] mt-1"
      >
        <span className="text-cyan-400 font-bold">brainiac@breezeos:~$</span>
        <input
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          autoFocus
          className="flex-1 bg-transparent border-none text-[#00ff44] focus:outline-none font-mono text-xs"
          placeholder="type 'help', 'neofetch', 'chime', 'degauss'..."
        />
      </form>
    </div>
  );
};
