import { GameSettings, PixelScalePreset } from '../types/game';

const STORAGE_KEY = 'the_unseen_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  muteAll: false,
  muteSfx: false,
  muteVoice: false,
  masterVolume: 0.85,
  sfxVolume: 0.85,
  voiceVolume: 0.95,
  sensitivity: 1.0,
  pixelScale: 'retro360',
  crtScanlines: true,
  subtitles: true,
};

type Listener = (settings: GameSettings) => void;

export class SettingsStore {
  private current: GameSettings;
  private listeners = new Set<Listener>();

  public constructor() {
    this.current = this.load();
    this.applyDomEffects();
  }

  private load(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Ignore private-mode storage errors
    }
  }

  public get(): GameSettings {
    return { ...this.current };
  }

  public update(patch: Partial<GameSettings>): void {
    this.current = { ...this.current, ...patch };
    this.save();
    this.applyDomEffects();
    for (const fn of this.listeners) {
      fn(this.get());
    }
  }

  public reset(): void {
    this.update({ ...DEFAULT_SETTINGS });
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public getEffectiveSfxGain(): number {
    if (this.current.muteAll || this.current.muteSfx) return 0;
    return this.current.masterVolume * this.current.sfxVolume;
  }

  public getEffectiveVoiceGain(): number {
    if (this.current.muteAll || this.current.muteVoice) return 0;
    return this.current.masterVolume * this.current.voiceVolume;
  }

  public getRenderScaleMultiplier(): number {
    const map: Record<PixelScalePreset, number> = {
      psx240: 0.38,
      retro360: 0.62,
      native: 1.0,
    };
    return map[this.current.pixelScale];
  }

  private applyDomEffects(): void {
    const scanlines = document.getElementById('crt-scanlines');
    if (scanlines) {
      scanlines.style.display = this.current.crtScanlines ? 'block' : 'none';
    }
  }
}
