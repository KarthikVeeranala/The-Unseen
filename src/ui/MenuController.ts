import {
  ArrowLeft,
  Film,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
  createElement,
} from 'lucide';
import { SettingsStore } from '../systems/SettingsStore';
import { PixelScalePreset } from '../types/game';

function iconSvg(iconNode: Parameters<typeof createElement>[0]): string {
  return createElement(iconNode).outerHTML;
}

export class MenuController {
  private root: HTMLElement;
  private titleEl!: HTMLDivElement;
  private modalEl!: HTMLDivElement;
  private modalTitleEl!: HTMLHeadingElement;
  private modalBodyEl!: HTMLDivElement;
  private modalFootEl!: HTMLDivElement;
  private creditsEl!: HTMLDivElement;
  private creditsTrackEl!: HTMLDivElement;
  private creditsFast = false;
  private creditsPaused = false;
  private audioCtx: AudioContext | null = null;
  private activeView: 'none' | 'settings' | 'credits' = 'none';

  public constructor(
    private settings: SettingsStore,
    private onPlay: () => void,
    private onReturnToTitle?: () => void,
    private onPauseMenuClosed?: () => void
  ) {
    this.root = document.getElementById('menu-root') ?? document.body;
    this.renderShell();
  }

  private playUiClick(freq = 540): void {
    const gainLevel = this.settings.getEffectiveSfxGain();
    if (gainLevel <= 0) return;
    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioContext();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, this.audioCtx.currentTime + 0.055);
      gain.gain.setValueAtTime(0.06 * gainLevel, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.065);
    } catch {
      // Ignore prior to first user gesture
    }
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="title-screen" id="title-screen">
        <div class="title-top-meta">
          <span>CASE FILE // SECTOR 101–204</span>
          <span>OUT OF BOUNDS BUILD</span>
        </div>

        <div class="title-center">
          <p class="title-kicker">FIRST CONTACT</p>
          <h1 class="title-heading">THE UNSEEN</h1>
          <p class="title-sub">ABANDONMENT &amp; ATTACHMENT</p>
          <p class="title-tagline">
            Two strangers remain after everyone vanishes. Something inside the school feeds on how easily they pull apart.
          </p>

          <nav class="title-nav">
            <button class="nav-item" id="btn-play" aria-label="Play Game">
              ${iconSvg(Play)}<span>Play Game</span>
            </button>
            <button class="nav-item" id="btn-settings" aria-label="Settings">
              ${iconSvg(SlidersHorizontal)}<span>Settings</span>
            </button>
            <button class="nav-item" id="btn-credits" aria-label="Credits">
              ${iconSvg(Film)}<span>Credits</span>
            </button>
          </nav>
        </div>

        <div class="title-footer">
          <span>HEADPHONES RECOMMENDED</span>
          <span>DEVELOPED BY KARTHIK V</span>
        </div>
      </div>

      <div class="modal-backdrop hidden" id="menu-modal">
        <div class="modal-card settings-card unseen-panel">
          <div class="modal-head">
            <h2 id="modal-title">SETTINGS</h2>
            <button class="action-btn" id="modal-close">${iconSvg(X)}<span>Close</span></button>
          </div>
          <div class="settings-grid" id="modal-body"></div>
          <div class="modal-foot" id="modal-foot"></div>
        </div>
      </div>

      <div class="credits-roll-screen hidden" id="credits-screen">
        <div class="credits-viewport">
          <div class="credits-track" id="credits-track">
            <div class="credits-lead-block">
              <h1>Developed by Karthik V</h1>
              <p>THE UNSEEN: FIRST CONTACT — OUT OF BOUNDS HACKATHON (29 NOV 2026)</p>
            </div>

            <div class="credits-section">
              <h2>DIRECTION, SCRIPT &amp; ARCHITECTURE</h2>
              <div class="credits-line"><span>Game Design, Narrative &amp; Engineering</span><span>Karthik V</span></div>
              <div class="credits-line"><span>3D WebGL Engine &amp; Build Stack</span><span>Three.js, TypeScript &amp; Vite</span></div>
            </div>

            <div class="credits-section">
              <h2>ENVIRONMENT &amp; PROPS</h2>
              <div class="credits-line"><span>School Layout, Lockers, Flashlight, Key &amp; Bell</span><span>The Last Class - School Kit by Jerico</span></div>
              <div class="credits-line"><span>Portable Radio (small_radio.glb)</span><span>Small Radio by AlienKat (CC BY 4.0)</span></div>
              <div class="credits-line"><span>Resonance Tuning Fork (fork.glb)</span><span>Tuning Fork 3D Asset (CC Attribution)</span></div>
            </div>

            <div class="credits-section">
              <h2>CHARACTERS, ENTITY &amp; MOTION</h2>
              <div class="credits-line"><span>GUY Figure (guy.glb)</span><span>90s Survival Horror Protagonist by Jim Wing (CC BY 4.0)</span></div>
              <div class="credits-line"><span>GIRL Figure (girl.glb)</span><span>[PS1/PSX/Retro] Female Base (v2) by Firewarden3D (CC BY 4.0)</span></div>
              <div class="credits-line"><span>THE UNMARKED Entity (curse.glb)</span><span>Creature 3D Model by The_Vague_Dragon (CC BY 4.0)</span></div>
              <div class="credits-line"><span>Rigging &amp; Motion Clips</span><span>Adobe Mixamo + Blender 5.2.5 LTS</span></div>
            </div>

            <div class="credits-section">
              <h2>AUDIO, VOICES &amp; SOUND DESIGN</h2>
              <div class="credits-line"><span>Daisy Bell (daisy_bell.ogg)</span><span>Public Domain / Wikimedia Commons</span></div>
              <div class="credits-line"><span>Door Creaks &amp; Slams (DoorSet)</span><span>Iwan "qubodup" Gabovitch / OpenGameArt (CC BY 3.0)</span></div>
              <div class="credits-line"><span>Footsteps Sound Set</span><span>Fantozzi's Footsteps / OpenGameArt (CC BY 3.0)</span></div>
              <div class="credits-line"><span>Paper Foley, Static (ScatterNoise1) &amp; Horror SFX</span><span>OpenGameArt Contributors (CC0 / CC BY)</span></div>
              <div class="credits-line"><span>Voice Performances &amp; Radio DSP</span><span>ElevenLabs (eleven_v3) + FFmpeg / NumPy Custom DSP</span></div>
            </div>

            <div class="credits-section">
              <h2>VISUALS, ICONS &amp; TYPOGRAPHY</h2>
              <div class="credits-line"><span>Typography</span><span>Special Elite &amp; IBM Plex Mono (OFL)</span></div>
              <div class="credits-line"><span>Minimalist Interface Icons</span><span>Lucide Icons (MIT License)</span></div>
              <div class="credits-line"><span>Document &amp; Talisman Textures</span><span>Google Gemini / Antigravity Media Suite</span></div>
            </div>

            <div class="credits-lead-block" style="margin-top: 24px;">
              <h1 style="font-size: 34px;">FIRST CONTACT AWAITS</h1>
              <p>THANK YOU FOR PLAYING</p>
            </div>
          </div>
        </div>
        <span class="credits-hint">SPACE OR PAUSE TO HOLD • BACK TO RETURN</span>
        <div class="credits-controls">
          <button class="action-btn" id="btn-credits-pause">${iconSvg(Pause)}<span>Pause</span></button>
          <button class="action-btn" id="btn-credits-speed"><span>2x Speed</span></button>
          <button class="action-btn" id="btn-credits-back">${iconSvg(ArrowLeft)}<span>Back</span></button>
        </div>
      </div>
    `;

    this.titleEl = this.root.querySelector('#title-screen') as HTMLDivElement;
    this.modalEl = this.root.querySelector('#menu-modal') as HTMLDivElement;
    this.modalTitleEl = this.root.querySelector('#modal-title') as HTMLHeadingElement;
    this.modalBodyEl = this.root.querySelector('#modal-body') as HTMLDivElement;
    this.modalFootEl = this.root.querySelector('#modal-foot') as HTMLDivElement;
    this.creditsEl = this.root.querySelector('#credits-screen') as HTMLDivElement;
    this.creditsTrackEl = this.root.querySelector('#credits-track') as HTMLDivElement;

    const btnPlay = this.root.querySelector('#btn-play') as HTMLButtonElement;
    const btnSettings = this.root.querySelector('#btn-settings') as HTMLButtonElement;
    const btnCredits = this.root.querySelector('#btn-credits') as HTMLButtonElement;
    const btnClose = this.root.querySelector('#modal-close') as HTMLButtonElement;
    const btnCreditsBack = this.root.querySelector('#btn-credits-back') as HTMLButtonElement;
    const btnCreditsSpeed = this.root.querySelector('#btn-credits-speed') as HTMLButtonElement;
    const btnCreditsPause = this.root.querySelector('#btn-credits-pause') as HTMLButtonElement;

    for (const btn of [btnPlay, btnSettings, btnCredits, btnClose, btnCreditsBack, btnCreditsSpeed, btnCreditsPause]) {
      btn.addEventListener('mouseenter', () => this.playUiClick(340));
    }

    btnPlay.addEventListener('click', () => {
      this.playUiClick(620);
      this.hideTitle();
      this.closeModal();
      this.onPlay();
    });

    btnSettings.addEventListener('click', () => {
      this.playUiClick(520);
      this.openSettings();
    });

    btnCredits.addEventListener('click', () => {
      this.playUiClick(520);
      this.openCredits();
    });

    btnClose.addEventListener('click', () => {
      this.playUiClick(410);
      this.closeModal();
    });

    btnCreditsBack.addEventListener('click', () => {
      this.playUiClick(410);
      this.closeModal();
    });

    btnCreditsSpeed.addEventListener('click', () => {
      this.creditsFast = !this.creditsFast;
      this.creditsTrackEl.style.animationDuration = this.creditsFast ? '16s' : '36s';
      btnCreditsSpeed.innerHTML = `<span>${this.creditsFast ? '1x Speed' : '2x Speed'}</span>`;
      this.playUiClick(480);
    });

    btnCreditsPause.addEventListener('click', () => {
      this.creditsPaused = !this.creditsPaused;
      this.creditsTrackEl.classList.toggle('paused', this.creditsPaused);
      this.creditsTrackEl.style.animationPlayState = this.creditsPaused ? 'paused' : 'running';
      btnCreditsPause.innerHTML = `${iconSvg(this.creditsPaused ? Play : Pause)}<span>${this.creditsPaused ? 'Resume' : 'Pause'}</span>`;
      this.playUiClick(460);
    });

    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) {
        this.playUiClick(410);
        this.closeModal();
      }
    });
  }

  public showTitle(): void {
    this.titleEl.classList.remove('hidden');
    this.onReturnToTitle?.();
  }

  public hideTitle(): void {
    this.titleEl.classList.add('hidden');
  }

  public isTitleVisible(): boolean {
    return !this.titleEl.classList.contains('hidden');
  }

  public isModalOpen(): boolean {
    return this.activeView !== 'none';
  }

  public closeModal(): void {
    this.activeView = 'none';
    this.modalEl.classList.add('hidden');
    this.creditsEl.classList.add('hidden');
    if (this.onPauseMenuClosed && !this.isTitleVisible()) {
      this.onPauseMenuClosed();
    }
  }

  public openSettings(): void {
    this.activeView = 'settings';
    this.creditsEl.classList.add('hidden');
    this.modalTitleEl.textContent = 'SYSTEM SETTINGS';
    this.modalEl.classList.remove('hidden');
    this.renderSettingsBody();
  }

  private renderSettingsBody(): void {
    const s = this.settings.get();
    const scalePresets: Array<{ id: PixelScalePreset; label: string }> = [
      { id: 'native', label: 'Native Crisp' },
      { id: 'retro360', label: '360p Soft' },
      { id: 'psx240', label: '240p Retro' },
    ];

    const audioIcon = (muted: boolean) => iconSvg(muted ? VolumeX : Volume2);

    this.modalBodyEl.innerHTML = `
      <div class="setting-row">
        <div class="setting-label">
          <strong>MUTE ALL AUDIO</strong>
          <small>Silences master audio across game &amp; menus</small>
        </div>
        <button class="toggle-btn" id="tog-mute-all" data-muted="${s.muteAll}">${audioIcon(s.muteAll)}<span>${s.muteAll ? 'Muted' : 'Active'}</span></button>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>MUTE SFX</strong>
          <small>Silences footsteps, doors, lockers &amp; UI clicks</small>
        </div>
        <button class="toggle-btn" id="tog-mute-sfx" data-muted="${s.muteSfx}">${audioIcon(s.muteSfx)}<span>${s.muteSfx ? 'Muted' : 'Active'}</span></button>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>MUTE VOICES &amp; RADIO</strong>
          <small>Silences spoken dialogue, echoes &amp; radio TX</small>
        </div>
        <button class="toggle-btn" id="tog-mute-voice" data-muted="${s.muteVoice}">${audioIcon(s.muteVoice)}<span>${s.muteVoice ? 'Muted' : 'Active'}</span></button>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>SCANLINES OVERLAY</strong>
          <small>Optional analog line filter (off by default)</small>
        </div>
        <button class="toggle-btn" id="tog-scan" data-active="${s.crtScanlines}"><span>${s.crtScanlines ? 'On' : 'Off'}</span></button>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>MASTER VOLUME</strong>
          <small>Overall mix level</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-master" min="0" max="100" value="${Math.round(s.masterVolume * 100)}" />
          <span class="range-val" id="val-master">${Math.round(s.masterVolume * 100)}%</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>SFX VOLUME</strong>
          <small>Doors, lockers &amp; ambience</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-sfx" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" />
          <span class="range-val" id="val-sfx">${Math.round(s.sfxVolume * 100)}%</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>VOICE &amp; RADIO VOLUME</strong>
          <small>Character lines &amp; 87.3 MHz</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-voice" min="0" max="100" value="${Math.round(s.voiceVolume * 100)}" />
          <span class="range-val" id="val-voice">${Math.round(s.voiceVolume * 100)}%</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>CAMERA SENSITIVITY</strong>
          <small>Mouse look speed</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-sens" min="40" max="200" value="${Math.round(s.sensitivity * 100)}" />
          <span class="range-val" id="val-sens">${s.sensitivity.toFixed(1)}x</span>
        </div>
      </div>

      <div class="setting-row full-span">
        <div class="setting-label">
          <strong>RENDER RESOLUTION</strong>
          <small>Sharp native rendering by default, with optional soft/retro downscale</small>
        </div>
        <div class="seg-group">
          ${scalePresets
            .map(
              (p) =>
                `<button class="seg-btn" data-scale="${p.id}" data-active="${s.pixelScale === p.id}">${p.label}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="setting-row full-span">
        <div class="setting-label">
          <strong>DIALOGUE SUBTITLES</strong>
          <small>Display color-coded subtitles during spoken dialogue</small>
        </div>
        <button class="toggle-btn" id="tog-subs" data-active="${s.subtitles}"><span>${s.subtitles ? 'Enabled' : 'Off'}</span></button>
      </div>
    `;

    this.modalFootEl.innerHTML = `
      <button class="action-btn" id="btn-reset-settings">${iconSvg(RotateCcw)}<span>Reset Defaults</span></button>
      <div style="display:flex; gap:10px;">
        ${!this.isTitleVisible() ? '<button class="action-btn" id="btn-back-title"><span>Title Menu</span></button>' : ''}
        <button class="action-btn" id="btn-apply-close"><span>Done</span></button>
      </div>
    `;

    const bindToggle = (id: string, key: 'muteAll' | 'muteSfx' | 'muteVoice' | 'crtScanlines' | 'subtitles') => {
      this.modalBodyEl.querySelector(`#${id}`)?.addEventListener('click', () => {
        const cur = this.settings.get();
        this.settings.update({ [key]: !cur[key] });
        this.playUiClick(500);
        this.renderSettingsBody();
      });
    };

    bindToggle('tog-mute-all', 'muteAll');
    bindToggle('tog-mute-sfx', 'muteSfx');
    bindToggle('tog-mute-voice', 'muteVoice');
    bindToggle('tog-scan', 'crtScanlines');
    bindToggle('tog-subs', 'subtitles');

    const bindRange = (
      id: string,
      valId: string,
      apply: (num: number) => void,
      format: (num: number) => string
    ) => {
      const inp = this.modalBodyEl.querySelector(`#${id}`) as HTMLInputElement | null;
      const val = this.modalBodyEl.querySelector(`#${valId}`) as HTMLElement | null;
      inp?.addEventListener('input', () => {
        const num = Number(inp.value);
        apply(num);
        if (val) val.textContent = format(num);
      });
    };

    bindRange(
      'rng-master',
      'val-master',
      (v) => this.settings.update({ masterVolume: v / 100 }),
      (v) => `${v}%`
    );
    bindRange(
      'rng-sfx',
      'val-sfx',
      (v) => this.settings.update({ sfxVolume: v / 100 }),
      (v) => `${v}%`
    );
    bindRange(
      'rng-voice',
      'val-voice',
      (v) => this.settings.update({ voiceVolume: v / 100 }),
      (v) => `${v}%`
    );
    bindRange(
      'rng-sens',
      'val-sens',
      (v) => this.settings.update({ sensitivity: v / 100 }),
      (v) => `${(v / 100).toFixed(1)}x`
    );

    this.modalBodyEl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scale = btn.getAttribute('data-scale') as PixelScalePreset;
        this.settings.update({ pixelScale: scale });
        this.playUiClick(560);
        this.renderSettingsBody();
      });
    });

    this.modalFootEl.querySelector('#btn-reset-settings')?.addEventListener('click', () => {
      this.settings.reset();
      this.playUiClick(460);
      this.renderSettingsBody();
    });

    this.modalFootEl.querySelector('#btn-back-title')?.addEventListener('click', () => {
      this.playUiClick(420);
      this.closeModal();
      this.showTitle();
    });

    this.modalFootEl.querySelector('#btn-apply-close')?.addEventListener('click', () => {
      this.playUiClick(540);
      this.closeModal();
    });
  }

  public openCredits(): void {
    this.activeView = 'credits';
    this.modalEl.classList.add('hidden');
    this.creditsPaused = false;
    this.creditsFast = false;
    this.creditsTrackEl.classList.remove('paused');
    this.creditsTrackEl.style.animation = 'none';
    void this.creditsTrackEl.offsetWidth;
    this.creditsTrackEl.style.animation = 'creditsRoll 36s linear infinite';
    this.creditsTrackEl.style.animationPlayState = 'running';
    this.creditsEl.classList.remove('hidden');
  }
}
