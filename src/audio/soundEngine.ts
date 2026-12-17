// Web Audio API Sound Synthesizer for BreezeOS '94
// Features: Mute toggle, classic Windows Ding, Win95 Chime, and mechanical SFX

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private spotifySuppressed = false;

  public setSpotifySuppressed(suppressed: boolean) {
    this.spotifySuppressed = suppressed;
    // Suspend existing nodes too, including a chime that began before connection.
    if (suppressed && this.ctx) void this.ctx.suspend();
  }

  constructor() {
    try {
      const saved = localStorage.getItem('breezeos_sound_muted');
      if (saved !== null) {
        this.muted = saved === 'true';
      }
    } catch (e) {}
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    try {
      localStorage.setItem('breezeos_sound_muted', String(mute));
    } catch (e) {}
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private initCtx() {
    if (this.muted || this.spotifySuppressed) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // 1. Classic Windows 95/98 Crystal "Ding"
  public playDing() {
    if (this.muted || this.spotifySuppressed) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;

      // Primary bell fundamental (A6 - 1760 Hz)
      const osc1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(1760, now);
      gain1.gain.setValueAtTime(0.0001, now);
      gain1.gain.linearRampToValueAtTime(0.24, now + 0.003);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc1.connect(gain1);
      gain1.connect(this.ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.4);

      // Warm octave harmonic (A5 - 880 Hz)
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now);
      gain2.gain.setValueAtTime(0.0001, now);
      gain2.gain.linearRampToValueAtTime(0.14, now + 0.004);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc2.connect(gain2);
      gain2.connect(this.ctx.destination);
      osc2.start(now);
      osc2.stop(now + 0.45);

      // Shimmering overtone (A7 - 3520 Hz)
      const osc3 = this.ctx.createOscillator();
      const gain3 = this.ctx.createGain();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(3520, now);
      gain3.gain.setValueAtTime(0.0001, now);
      gain3.gain.linearRampToValueAtTime(0.06, now + 0.002);
      gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc3.connect(gain3);
      gain3.connect(this.ctx.destination);
      osc3.start(now);
      osc3.stop(now + 0.25);
    } catch (e) {}
  }

  // 2. Windows 95 Style Harmonic Chime
  public playWin95Chime() {
    if (this.muted || this.spotifySuppressed) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const frequencies = [155.56, 233.08, 311.13, 392.0, 466.16, 523.25];

      frequencies.forEach((freq, idx) => {
        if (!this.ctx) return;
        const noteDelay = idx * 0.045;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + noteDelay);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2800, now + noteDelay);

        gain.gain.setValueAtTime(0.001, now + noteDelay);
        gain.gain.linearRampToValueAtTime(0.12 / (idx * 0.4 + 1), now + noteDelay + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + noteDelay + 1.8);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now + noteDelay);
        osc.stop(now + noteDelay + 1.9);
      });
    } catch (e) {}
  }

  // 3. Mechanical Alps Key Click
  public playKeyClick() {
    if (this.muted || this.spotifySuppressed) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400 + Math.random() * 200, now);
      osc.frequency.exponentialRampToValueAtTime(200, now + 0.025);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.03);
    } catch (e) {}
  }

  // 4. Default click handler -> maps to ding
  public playMouseClick() {
    this.playDing();
  }

  // 5. 3.5" Floppy Drive Seek Sound
  public playFloppySeek() {
    if (this.muted || this.spotifySuppressed) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      for (let i = 0; i < 6; i++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        filter.type = 'bandpass';
        filter.frequency.value = 1600 + (i % 2) * 500;
        filter.Q.value = 3.5;

        osc.type = 'square';
        osc.frequency.setValueAtTime(150 + i * 25, now + i * 0.04);

        gain.gain.setValueAtTime(0.12, now + i * 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.025);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now + i * 0.04);
        osc.stop(now + i * 0.04 + 0.03);
      }
    } catch (e) {}
  }

  // 6. Vintage DeskJet Line Feed Sound
  public playPrinterFeed() {
    if (this.muted || this.spotifySuppressed) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      for (let i = 0; i < 4; i++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(360 + i * 40, now + i * 0.08);

        gain.gain.setValueAtTime(0.09, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.05);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.06);
      }
    } catch (e) {}
  }

  // 7. CRT Degauss Sound
  public playDegauss() {
    if (this.muted || this.spotifySuppressed) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();

      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(80, now);
      subOsc.frequency.exponentialRampToValueAtTime(30, now + 0.7);

      subGain.gain.setValueAtTime(0.35, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

      subOsc.connect(subGain);
      subGain.connect(this.ctx.destination);
      subOsc.start(now);
      subOsc.stop(now + 0.75);
    } catch (e) {}
  }
}

export const sound = new SoundEngine();
