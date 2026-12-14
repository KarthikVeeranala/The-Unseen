import { SettingsStore } from './SettingsStore';
import { PsycheHud } from '../ui/PsycheHud';

const DOOR_OPEN_URLS = Array.from(
  { length: 8 },
  (_, i) => `/assets/audio/oga_doors_qubodup-DoorSet/qubodup-DoorSet/ogg/qubodup-DoorOpen0${i + 1}.ogg`
);
const DOOR_CLOSE_URLS = Array.from(
  { length: 10 },
  (_, i) =>
    `/assets/audio/oga_doors_qubodup-DoorSet/qubodup-DoorSet/ogg/qubodup-DoorClose${String(i + 1).padStart(2, '0')}.ogg`
);
const FOOTSTEP_LEFT = [
  '/assets/audio/oga_footsteps_Fantozzi-footsteps/Fantozzi-footsteps/ogg/Fantozzi-StoneL1.ogg',
  '/assets/audio/oga_footsteps_Fantozzi-footsteps/Fantozzi-footsteps/ogg/Fantozzi-StoneL2.ogg',
  '/assets/audio/oga_footsteps_Fantozzi-footsteps/Fantozzi-footsteps/ogg/Fantozzi-StoneL3.ogg',
];
const FOOTSTEP_RIGHT = [
  '/assets/audio/oga_footsteps_Fantozzi-footsteps/Fantozzi-footsteps/ogg/Fantozzi-StoneR1.ogg',
  '/assets/audio/oga_footsteps_Fantozzi-footsteps/Fantozzi-footsteps/ogg/Fantozzi-StoneR2.ogg',
  '/assets/audio/oga_footsteps_Fantozzi-footsteps/Fantozzi-footsteps/ogg/Fantozzi-StoneR3.ogg',
];
const PAPER_URLS = [
  '/assets/audio/oga_paper_sounds_6/MP3/Paper Sound - 1.mp3',
  '/assets/audio/oga_paper_sounds_6/MP3/Paper Sound - 2.mp3',
  '/assets/audio/oga_paper_sounds_6/MP3/Paper Sound - 3.mp3',
  '/assets/audio/oga_paper_sounds_6/MP3/Paper Sound - 4.mp3',
];

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private rawCache = new Map<string, ArrayBuffer>();
  private inflightRaw = new Map<string, Promise<ArrayBuffer | null>>();
  private settings: SettingsStore;
  private hud: PsycheHud;

  private titleActive = true;
  private titleDaisySrc: AudioBufferSourceNode | null = null;
  private titleDaisyGain: GainNode | null = null;
  private titleDroneOsc: OscillatorNode | null = null;
  private titleDroneHarmonic: OscillatorNode | null = null;
  private titleDroneGain: GainNode | null = null;

  private roomDaisySrc: AudioBufferSourceNode | null = null;
  private roomDaisyGain: GainNode | null = null;
  private roomDaisyFilter: BiquadFilterNode | null = null;

  private dialStaticSrc: AudioBufferSourceNode | null = null;
  private dialStaticGain: GainNode | null = null;

  private activeVoiceSrc: AudioBufferSourceNode | null = null;
  private activeVoiceStaticSrc: AudioBufferSourceNode | null = null;
  private activeAntagRumbleOsc: OscillatorNode | null = null;
  private activeAntagRumbleGain: GainNode | null = null;
  private activeVoiceDone: (() => void) | null = null;
  private activeVoiceTimer: number | null = null;
  private stepToggle = false;
  private unlocked = false;
  public antagonistSpeaking = false;
  public onUnlockChange?: (unlocked: boolean) => void;

  public constructor(settings: SettingsStore, hud: PsycheHud) {
    this.settings = settings;
    this.hud = hud;
    this.settings.subscribe(() => this.applyVolumes());

    // Pre-fetch title song immediately (doesn't require AudioContext user gesture)
    void this.prefetch('/assets/audio/daisy_bell.ogg');

    const unlock = () => {
      void this.ensureUnlocked();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    // Attempt immediate title music playback on load (browsers with autoplay allowed start instantly)
    void this.ensureUnlocked();
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public setPaused(paused: boolean): void {
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!paused && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public async ensureUnlocked(): Promise<void> {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.voiceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return;
      }
    }
    if (!this.unlocked && this.ctx.state === 'running') {
      this.unlocked = true;
      this.onUnlockChange?.(true);
      if (this.titleActive) {
        void this.startTitleAmbience();
      }
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.voiceGain) return;
    const s = this.settings.get();
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(s.muteAll ? 0 : s.masterVolume, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(s.muteSfx ? 0 : s.sfxVolume, now, 0.04);
    this.voiceGain.gain.setTargetAtTime(s.muteVoice ? 0 : s.voiceVolume, now, 0.04);
  }

  public prefetch(url: string): Promise<ArrayBuffer | null> {
    const existing = this.rawCache.get(url);
    if (existing) return Promise.resolve(existing);
    const pending = this.inflightRaw.get(url);
    if (pending) return pending;

    const task = (async () => {
      try {
        let res: Response | null = null;
        const isLocalDev =
          typeof window !== 'undefined' &&
          (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
        if (isLocalDev) {
          const apiUrl = `/api/audio-asset?path=${encodeURIComponent(url)}`;
          try {
            const devRes = await fetch(apiUrl);
            if (devRes.ok) res = devRes;
          } catch {
            res = null;
          }
        }
        if (!res) {
          res = await fetch(url);
        }
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        this.rawCache.set(url, arr);
        return arr;
      } catch {
        return null;
      } finally {
        this.inflightRaw.delete(url);
      }
    })();

    this.inflightRaw.set(url, task);
    return task;
  }

  public prefetchCoreGameplay(): void {
    const urls = [
      '/assets/audio/voices/guy_01_wake1.wav',
      '/assets/audio/voices/guy_02_wake2.wav',
      '/assets/audio/oga_static_ScatterNoise1.mp3',
      ...FOOTSTEP_LEFT,
      ...FOOTSTEP_RIGHT,
      PAPER_URLS[0],
      DOOR_OPEN_URLS[0],
    ];
    for (const u of urls) {
      void this.prefetch(u);
    }
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    await this.ensureUnlocked();
    if (!this.ctx) return null;
    const cached = this.buffers.get(url);
    if (cached) return cached;
    try {
      const raw = await this.prefetch(url);
      if (!raw) return null;
      // Clone slice so decodeAudioData never detaches cached ArrayBuffer if decoded twice concurrently
      const copy = raw.slice(0);
      const decoded = await this.ctx.decodeAudioData(copy);
      this.buffers.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  public setTitleMode(active: boolean): void {
    this.titleActive = active;
    if (active) {
      if (this.unlocked) void this.startTitleAmbience();
    } else {
      this.stopTitleAmbience();
    }
  }

  private async startTitleAmbience(): Promise<void> {
    if (!this.ctx || !this.voiceGain || !this.sfxGain || this.titleDaisySrc) return;
    const daisy = await this.loadBuffer('/assets/audio/daisy_bell.ogg');
    if (!this.titleActive || !this.ctx || !this.voiceGain || !this.sfxGain || this.titleDaisySrc) return;

    if (daisy) {
      const src = this.ctx.createBufferSource();
      src.buffer = daisy;
      src.loop = true;

      // Distant classroom intercom / music-box warmth (audible without sounding harsh)
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 160;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1550;
      lp.Q.value = 0.75;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.24, this.ctx.currentTime + 0.9);

      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(this.voiceGain);
      src.start();

      this.titleDaisySrc = src;
      this.titleDaisyGain = g;
    }

    // Subtle classroom ballast hum audible on normal speakers
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 84;
    const harm = this.ctx.createOscillator();
    harm.type = 'triangle';
    harm.frequency.value = 168;
    const dg = this.ctx.createGain();
    dg.gain.value = 0.02;
    const hg = this.ctx.createGain();
    hg.gain.value = 0.35;
    osc.connect(dg);
    harm.connect(hg);
    hg.connect(dg);
    dg.connect(this.sfxGain);
    osc.start();
    harm.start();
    this.titleDroneOsc = osc;
    this.titleDroneHarmonic = harm;
    this.titleDroneGain = dg;
  }

  private stopTitleAmbience(): void {
    if (this.titleDaisySrc) {
      try { this.titleDaisySrc.stop(); } catch { /* ignore */ }
      this.titleDaisySrc = null;
    }
    this.titleDaisyGain?.disconnect();
    this.titleDaisyGain = null;
    if (this.titleDroneOsc) {
      try { this.titleDroneOsc.stop(); } catch { /* ignore */ }
      this.titleDroneOsc = null;
    }
    if (this.titleDroneHarmonic) {
      try { this.titleDroneHarmonic.stop(); } catch { /* ignore */ }
      this.titleDroneHarmonic = null;
    }
    this.titleDroneGain?.disconnect();
    this.titleDroneGain = null;
  }

  public async playSfx(url: string, volume = 0.65, playbackRate = 1.0): Promise<void> {
    const buf = await this.loadBuffer(url);
    if (!buf || !this.ctx || !this.sfxGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  public playPaperSfx(): void {
    const url = PAPER_URLS[Math.floor(Math.random() * PAPER_URLS.length)];
    void this.playSfx(url, 0.36, 0.94 + Math.random() * 0.12);
  }

  /** Three sharp eerie taps on corridor glass when lines mention someone outside the glass. */
  public playGlassTap(): void {
    if (!this.ctx || !this.sfxGain) return;
    [0, 220, 480].forEach((delay, idx) => {
      window.setTimeout(() => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1480 - idx * 90, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(420, this.ctx.currentTime + 0.055);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, this.ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.28, this.ctx.currentTime + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.075);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.085);
      }, delay);
    });
  }

  public playFootstep(sprinting: boolean): void {
    const bank = this.stepToggle ? FOOTSTEP_LEFT : FOOTSTEP_RIGHT;
    this.stepToggle = !this.stepToggle;
    const url = bank[Math.floor(Math.random() * bank.length)];
    void this.playSfx(url, sprinting ? 0.38 : 0.24, sprinting ? 1.12 : 0.95 + Math.random() * 0.08);
  }

  public playDoorSound(opening: boolean): void {
    const bank = opening ? DOOR_OPEN_URLS : DOOR_CLOSE_URLS;
    const url = bank[Math.floor(Math.random() * bank.length)];
    void this.playSfx(url, 0.58, 0.95 + Math.random() * 0.1);
  }

  public playDoorRattle(): void {
    void this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 - i * 16, now + i * 0.075);
      osc.frequency.exponentialRampToValueAtTime(62, now + i * 0.075 + 0.055);
      g.gain.setValueAtTime(0.24, now + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.06);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.065);
    }
  }

  public playFlashlightClick(): void {
    void this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playLockerSlam(): void {
    void this.ensureUnlocked();
    void this.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect1.wav', 0.45, 1.0);
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    g.gain.setValueAtTime(0.46, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playCollapseTinnitus(durationSec = 2.6): void {
    void this.ensureUnlocked();
    void this.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect2.wav', 0.52, 0.92);
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3420, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.05);
  }

  public async startRoomDaisyLoop(): Promise<void> {
    if (this.roomDaisySrc) return;
    const buf = await this.loadBuffer('/assets/audio/daisy_bell.ogg');
    if (!buf || !this.ctx || !this.voiceGain || this.roomDaisySrc) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;

    const g = this.ctx.createGain();
    g.gain.value = 0.25;

    src.connect(filter);
    filter.connect(g);
    g.connect(this.voiceGain);
    src.start();

    this.roomDaisySrc = src;
    this.roomDaisyFilter = filter;
    this.roomDaisyGain = g;
  }

  public updateDaisyProximity(distMeters: number): void {
    if (!this.ctx || !this.roomDaisyGain || !this.roomDaisyFilter) return;
    const near = Math.max(0, Math.min(1, 1 - (distMeters - 1.2) / 10));
    const gainVal = 0.05 + near * 0.34;
    const freqVal = 550 + near * 2400;
    this.roomDaisyGain.gain.setTargetAtTime(gainVal, this.ctx.currentTime, 0.08);
    this.roomDaisyFilter.frequency.setTargetAtTime(freqVal, this.ctx.currentTime, 0.08);
  }

  public stopDaisyLoop(): void {
    if (this.roomDaisySrc) {
      try { this.roomDaisySrc.stop(); } catch { /* ignore */ }
      this.roomDaisySrc = null;
    }
    this.roomDaisyFilter?.disconnect();
    this.roomDaisyGain?.disconnect();
    this.roomDaisyFilter = null;
    this.roomDaisyGain = null;
  }

  public updateDialProximity(strength: number): void {
    if (!this.ctx || !this.dialStaticGain) return;
    const vol = Math.max(0.04, 0.24 - strength * 0.16);
    this.dialStaticGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.05);
  }

  public async startDialStatic(): Promise<void> {
    if (this.dialStaticSrc) return;
    const buf = await this.loadBuffer('/assets/audio/oga_static_ScatterNoise1.mp3');
    if (!buf || !this.ctx || !this.sfxGain || this.dialStaticSrc) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0.22;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
    this.dialStaticSrc = src;
    this.dialStaticGain = g;
  }

  public setDialStaticProximity(distMHz: number): void {
    if (!this.ctx || !this.dialStaticGain) return;
    // Lower static hiss sharply near target frequency 87.3 MHz
    const clarity = Math.max(0, 1 - distMHz / 1.5);
    const vol = Math.max(0.03, 0.28 - clarity * 0.23);
    this.dialStaticGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.05);
  }

  public stopDialStatic(): void {
    if (this.dialStaticSrc) {
      try { this.dialStaticSrc.stop(); } catch { /* ignore */ }
      this.dialStaticSrc = null;
    }
    this.dialStaticGain?.disconnect();
    this.dialStaticGain = null;
  }

  /** Three slow muffled footsteps creeping behind the listener's shoulders, stopping dead. */
  public async playPhantomStepsBehind(boost = 1.0): Promise<void> {
    await this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain) return;
    const steps = [
      { url: FOOTSTEP_LEFT[0], delayMs: 0, pan: -0.55, vol: 0.28 * boost },
      { url: FOOTSTEP_RIGHT[1], delayMs: 560, pan: 0.45, vol: 0.40 * boost },
      { url: FOOTSTEP_LEFT[2], delayMs: 1120, pan: -0.22, vol: 0.54 * boost },
    ];
    for (const s of steps) {
      window.setTimeout(async () => {
        const buf = await this.loadBuffer(s.url);
        if (!buf || !this.ctx || !this.sfxGain) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.78;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 540;
        const pan = this.ctx.createStereoPanner();
        pan.pan.value = s.pan;
        const g = this.ctx.createGain();
        g.gain.value = s.vol;
        src.connect(lp);
        lp.connect(pan);
        pan.connect(g);
        g.connect(this.sfxGain);
        src.start();
      }, s.delayMs);
    }
  }

  public skipActiveVoice(): void {
    this.antagonistSpeaking = false;
    if (this.activeVoiceTimer !== null) {
      window.clearTimeout(this.activeVoiceTimer);
      this.activeVoiceTimer = null;
    }
    if (this.activeVoiceSrc) {
      try { this.activeVoiceSrc.stop(); } catch { /* ignore */ }
      this.activeVoiceSrc = null;
    }
    if (this.activeVoiceStaticSrc) {
      try { this.activeVoiceStaticSrc.stop(); } catch { /* ignore */ }
      this.activeVoiceStaticSrc = null;
    }
    if (this.activeAntagRumbleOsc) {
      try { this.activeAntagRumbleOsc.stop(); } catch { /* ignore */ }
      this.activeAntagRumbleOsc = null;
    }
    this.activeAntagRumbleGain?.disconnect();
    this.activeAntagRumbleGain = null;
    this.hud.showSubtitle('', '', false);
    const done = this.activeVoiceDone;
    this.activeVoiceDone = null;
    done?.();
  }

  public async playVoice(
    url: string,
    speaker: 'GUY' | 'GIRL' | 'ANTAGONIST' | 'UNKNOWN' | 'ECHO',
    subtitle: string,
    fallbackDurationMs = 4500
  ): Promise<void> {
    this.skipActiveVoice();

    const isUnknown = speaker === 'ANTAGONIST' || speaker === 'UNKNOWN';
    const displaySpeaker = isUnknown ? 'UNKNOWN' : speaker;

    if (isUnknown) {
      this.antagonistSpeaking = true;
    }

    if (this.settings.get().subtitles) {
      this.hud.showSubtitle(displaySpeaker, subtitle, true);
    }

    const buf = await this.loadBuffer(url);
    return new Promise<void>((resolve) => {
      const finish = () => {
        if (isUnknown) {
          this.antagonistSpeaking = false;
        }
        if (this.activeVoiceTimer !== null) {
          window.clearTimeout(this.activeVoiceTimer);
          this.activeVoiceTimer = null;
        }
        if (this.activeVoiceStaticSrc) {
          try { this.activeVoiceStaticSrc.stop(); } catch { /* ignore */ }
          this.activeVoiceStaticSrc = null;
        }
        if (this.activeAntagRumbleOsc) {
          try { this.activeAntagRumbleOsc.stop(); } catch { /* ignore */ }
          this.activeAntagRumbleOsc = null;
        }
        this.activeAntagRumbleGain?.disconnect();
        this.activeAntagRumbleGain = null;
        this.activeVoiceSrc = null;
        this.activeVoiceDone = null;
        this.hud.showSubtitle('', '', false);
        resolve();
      };
      this.activeVoiceDone = finish;

      if (buf && this.ctx && this.voiceGain && this.ctx.state === 'running') {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        if (isUnknown) {
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1280;
          bp.Q.value = 0.82;
          const unknownBoost = this.ctx.createGain();
          unknownBoost.gain.value = 1.95;
          const dryGain = this.ctx.createGain();
          dryGain.gain.value = 0.85;
          src.connect(bp);
          bp.connect(unknownBoost);
          unknownBoost.connect(this.voiceGain);
          src.connect(dryGain);
          dryGain.connect(this.voiceGain);

          // Oppressive sub-bass dread rumble whenever THE UNMARKED speaks
          if (this.sfxGain) {
            const osc = this.ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.value = 46;
            const subLp = this.ctx.createBiquadFilter();
            subLp.type = 'lowpass';
            subLp.frequency.value = 115;
            const rg = this.ctx.createGain();
            rg.gain.setValueAtTime(0.001, this.ctx.currentTime);
            rg.gain.linearRampToValueAtTime(0.14, this.ctx.currentTime + 0.35);
            osc.connect(subLp);
            subLp.connect(rg);
            rg.connect(this.sfxGain);
            osc.start();
            this.activeAntagRumbleOsc = osc;
            this.activeAntagRumbleGain = rg;
          }

          void this.loadBuffer('/assets/audio/oga_static_ScatterNoise1.mp3').then((stBuf) => {
            if (!stBuf || !this.ctx || !this.voiceGain || this.activeVoiceSrc !== src) return;
            const st = this.ctx.createBufferSource();
            st.buffer = stBuf;
            st.loop = true;
            const sg = this.ctx.createGain();
            sg.gain.value = 0.05;
            st.connect(sg);
            sg.connect(this.voiceGain);
            st.start();
            this.activeVoiceStaticSrc = st;
          });
        } else if (speaker === 'ECHO') {
          const echoGain = this.ctx.createGain();
          echoGain.gain.value = 1.85;
          src.connect(echoGain);
          echoGain.connect(this.voiceGain);
        } else {
          src.connect(this.voiceGain);
        }

        src.onended = () => {
          if (this.activeVoiceDone === finish) finish();
        };
        this.activeVoiceSrc = src;
        src.start();
        // Safety ceiling slightly past buffer duration
        this.activeVoiceTimer = window.setTimeout(finish, Math.round(buf.duration * 1000) + 400);
      } else {
        // Fallback duration if muted/un-unlocked in headless testing
        this.activeVoiceTimer = window.setTimeout(finish, fallbackDurationMs);
      }
    });
  }

  public playJumpscareShriek(): void {
    void this.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect2.wav', 1.0, 1.18);
    void this.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect1.wav', 0.88, 1.32);
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.68);
  }
}
