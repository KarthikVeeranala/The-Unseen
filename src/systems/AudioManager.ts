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
  private settings: SettingsStore;
  private hud: PsycheHud;

  private titleActive = true;
  private titleDaisySrc: AudioBufferSourceNode | null = null;
  private titleDaisyGain: GainNode | null = null;
  private titleDroneOsc: OscillatorNode | null = null;
  private titleDroneGain: GainNode | null = null;

  private roomDaisySrc: AudioBufferSourceNode | null = null;
  private roomDaisyGain: GainNode | null = null;
  private roomDaisyFilter: BiquadFilterNode | null = null;

  private activeVoiceSrc: AudioBufferSourceNode | null = null;
  private activeVoiceStaticSrc: AudioBufferSourceNode | null = null;
  private activeVoiceDone: (() => void) | null = null;
  private activeVoiceTimer: number | null = null;
  private stepToggle = false;
  private unlocked = false;

  public constructor(settings: SettingsStore, hud: PsycheHud) {
    this.settings = settings;
    this.hud = hud;
    this.settings.subscribe(() => this.applyVolumes());

    const unlock = () => {
      void this.ensureUnlocked();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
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

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    await this.ensureUnlocked();
    if (!this.ctx) return null;
    const cached = this.buffers.get(url);
    if (cached) return cached;
    try {
      // Route via extensionless /api/audio-asset endpoint so download managers (like IDM)
      // do not hijack .ogg, .mp3, or .wav fetches as external file downloads
      const apiUrl = `/api/audio-asset?path=${encodeURIComponent(url)}`;
      let res: Response;
      try {
        res = await fetch(apiUrl, {
          headers: { 'X-Requested-With': 'XMLHttpRequest' }
        });
        if (!res.ok) throw new Error('API route fallback');
      } catch {
        res = await fetch(url, {
          headers: { 'X-Requested-With': 'XMLHttpRequest' }
        });
      }
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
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
    if (!this.titleActive || !this.ctx || !this.voiceGain || !this.sfxGain) return;

    if (daisy) {
      const src = this.ctx.createBufferSource();
      src.buffer = daisy;
      src.loop = true;

      // Distant classroom-muffled music box feel
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.18, this.ctx.currentTime + 1.4);

      src.connect(lp);
      lp.connect(g);
      g.connect(this.voiceGain);
      src.start();

      this.titleDaisySrc = src;
      this.titleDaisyGain = g;
    }

    // Subtle deep fluorescent/room sub-drone
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 54;
    const dg = this.ctx.createGain();
    dg.gain.value = 0.045;
    osc.connect(dg);
    dg.connect(this.sfxGain);
    osc.start();
    this.titleDroneOsc = osc;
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

  public skipActiveVoice(): void {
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
    this.hud.showSubtitle('', '', false);
    const done = this.activeVoiceDone;
    this.activeVoiceDone = null;
    done?.();
  }

  public async playVoice(
    url: string,
    speaker: 'GUY' | 'GIRL' | 'ANTAGONIST' | 'ECHO',
    subtitle: string,
    fallbackDurationMs = 4500
  ): Promise<void> {
    this.skipActiveVoice();

    if (this.settings.get().subtitles) {
      this.hud.showSubtitle(speaker, subtitle, true);
    }

    const buf = await this.loadBuffer(url);
    return new Promise<void>((resolve) => {
      const finish = () => {
        if (this.activeVoiceTimer !== null) {
          window.clearTimeout(this.activeVoiceTimer);
          this.activeVoiceTimer = null;
        }
        if (this.activeVoiceStaticSrc) {
          try { this.activeVoiceStaticSrc.stop(); } catch { /* ignore */ }
          this.activeVoiceStaticSrc = null;
        }
        this.activeVoiceSrc = null;
        this.activeVoiceDone = null;
        this.hud.showSubtitle('', '', false);
        resolve();
      };
      this.activeVoiceDone = finish;

      if (buf && this.ctx && this.voiceGain && this.ctx.state === 'running') {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        if (speaker === 'ANTAGONIST') {
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1150;
          bp.Q.value = 1.6;
          src.connect(bp);
          bp.connect(this.voiceGain);

          void this.loadBuffer('/assets/audio/oga_static_ScatterNoise1.mp3').then((stBuf) => {
            if (!stBuf || !this.ctx || !this.voiceGain || this.activeVoiceSrc !== src) return;
            const st = this.ctx.createBufferSource();
            st.buffer = stBuf;
            st.loop = true;
            const sg = this.ctx.createGain();
            sg.gain.value = 0.08;
            st.connect(sg);
            sg.connect(this.voiceGain);
            st.start();
            this.activeVoiceStaticSrc = st;
          });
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
}
