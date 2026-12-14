import gsap from 'gsap';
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
import rough from 'roughjs';
import { annotate } from 'rough-notation';
import { SettingsStore } from '../systems/SettingsStore';
import { DifficultyMode, QualityPreset } from '../types/game';

type RoughAnnotationHandle = ReturnType<typeof annotate>;

function iconSvg(iconNode: Parameters<typeof createElement>[0]): string {
  return createElement(iconNode).outerHTML;
}

export class MenuController {
  private root: HTMLElement;
  private titleEl!: HTMLDivElement;
  private soundCueEl!: HTMLDivElement;
  private titleLoadEl!: HTMLSpanElement;
  private loadingOverlayEl!: HTMLDivElement;
  private loadingFillEl!: HTMLDivElement;
  private loadingStageEl!: HTMLSpanElement;
  private loadingPctEl!: HTMLSpanElement;
  private modalEl!: HTMLDivElement;
  private modalCardEl!: HTMLDivElement;
  private modalBorderSvg!: SVGSVGElement;
  private modalTitleEl!: HTMLHeadingElement;
  private modalBodyEl!: HTMLDivElement;
  private modalFootEl!: HTMLDivElement;
  private creditsEl!: HTMLDivElement;
  private creditsTrackEl!: HTMLDivElement;
  private creditsTween: gsap.core.Tween | null = null;
  private creditsFast = false;
  private creditsPaused = false;
  private navAnnotations: RoughAnnotationHandle[] = [];
  private audioCtx: AudioContext | null = null;
  private activeView: 'none' | 'settings' | 'credits' | 'difficulty' = 'none';
  private confirmingTitleExit = false;
  private hasPlayedThisSession = false;

  public constructor(
    private settings: SettingsStore,
    private onPlay: () => void,
    private onReturnToTitle?: () => void,
    private onPauseMenuClosed?: () => void,
    private onPaperSfx?: () => void,
    private onPauseMenuOpened?: () => void,
    private onContinue?: () => void,
    private onSaveGame?: () => void
  ) {
    this.root = document.getElementById('menu-root') ?? document.body;
    this.renderShell();
  }

  /** Soft muted paper/wooden desk tap instead of harsh electronic beep. */
  private playSoftTap(freq = 280): void {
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
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, this.audioCtx.currentTime + 0.045);
      gain.gain.setValueAtTime(0.045 * gainLevel, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.055);
    } catch {
      // Ignore prior to user gesture
    }
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="title-screen" id="title-screen">
        <div class="title-top-meta">
          <span></span>
          <span>PSYCHOLOGICAL SURVIVAL HORROR</span>
        </div>

        <div class="title-center">
          <p class="title-kicker">FIRST CONTACT</p>
          <h1 class="title-heading">THE UNSEEN</h1>
          <p class="title-hand-whisper">"they crossed out row three... and locked the doors"</p>
          <p class="title-tagline">
            Two strangers wake inside an abandoned school. One fears being left alone; the other refuses to let anyone close.
          </p>

          <nav class="title-nav">
            <button class="nav-item hidden" id="btn-continue" aria-label="Continue Saved Game">
              ${iconSvg(Play)}<span class="nav-label">Continue</span>
            </button>
            <button class="nav-item" id="btn-play" aria-label="New Game">
              ${iconSvg(Play)}<span class="nav-label">New Game</span>
            </button>
            <button class="nav-item" id="btn-settings" aria-label="Settings">
              ${iconSvg(SlidersHorizontal)}<span class="nav-label">Settings</span>
            </button>
            <button class="nav-item" id="btn-credits" aria-label="Credits">
              ${iconSvg(Film)}<span class="nav-label">Credits</span>
            </button>
          </nav>

          <div class="title-sound-cue unlocked" id="title-sound-cue">
            ${iconSvg(Volume2)}<span></span>
          </div>
        </div>

        <div class="title-footer">
          <span class="title-load-status hidden" id="title-load-status"></span>
          <span>HEADPHONES RECOMMENDED • DEVELOPED BY KARTHIK V</span>
        </div>
      </div>

      <div class="loading-overlay hidden" id="loading-overlay">
        <div class="loading-box">
          <p class="loading-kicker">CASE FILE // FIRST CONTACT</p>
          <h2 class="loading-heading">ENTERING ROOM 101</h2>
          <div class="loading-track"><div class="loading-fill" id="loading-fill"></div></div>
          <div class="loading-meta">
            <span id="loading-stage">STAGING CLASSROOMS...</span>
            <span id="loading-pct">0%</span>
          </div>
          <p class="loading-whisper">"wait until the register settles..."</p>
        </div>
      </div>

      <div class="modal-backdrop hidden" id="menu-modal">
        <div class="dossier-card" id="dossier-card">
          <svg class="dossier-rough-border" id="dossier-border-svg"></svg>
          <div class="modal-head">
            <div style="display:flex; align-items:baseline;">
              <h2 id="modal-title">SETTINGS</h2>
              <span class="modal-head-note">"notes &amp; calibration"</span>
            </div>
            <button class="action-btn" id="modal-close">${iconSvg(X)}<span>Close</span></button>
          </div>
          <div class="settings-grid" id="modal-body"></div>
          <div class="modal-foot" id="modal-foot"></div>
        </div>
      </div>

      <div class="credits-roll-screen hidden" id="credits-screen">
        <div class="credits-viewport" id="credits-viewport">
          <div class="credits-track" id="credits-track">
            <div class="credits-lead-block">
              <h1>Developed by Karthik V</h1>
              <p>THE UNSEEN: FIRST CONTACT — OUT OF BOUNDS HACKATHON (29 NOV 2026)</p>
            </div>

            <div class="credits-section">
              <h2>DIRECTION, SCRIPT &amp; ARCHITECTURE</h2>
              <div class="credits-line"><span>Game Design, Narrative &amp; Engineering</span><span>Karthik V</span></div>
              <div class="credits-line"><span>3D WebGL Engine, PostFX &amp; Animation</span><span>Three.js, pmndrs/postprocessing &amp; GSAP</span></div>
            </div>

            <div class="credits-section">
              <h2>ENVIRONMENT &amp; PROPS</h2>
              <div class="credits-line"><span>School Layout, Lockers, Chairs, TV Cart, Flashlight, Key &amp; Bell</span><span>The Last Class - School Kit by Jerico</span></div>
              <div class="credits-line"><span>Portable Radio (small_radio.glb)</span><span>Small Radio by AlienKat (CC BY 4.0)</span></div>
              <div class="credits-line"><span>Resonance Tuning Fork (fork.glb)</span><span>Tuning Fork 3D Asset (CC Attribution)</span></div>
              <div class="credits-line"><span>Wall Clock Model (wall_clock_1k.gltf)</span><span>Poly Haven (CC0 Public Domain)</span></div>
              <div class="credits-line"><span>Surface Dust &amp; Wall Leak Decals</span><span>ambientCG (CC0 Public Domain)</span></div>
              <div class="credits-line"><span>Electrical Scorch &amp; Spark VFX</span><span>Kenney Particle Pack (CC0 1.0)</span></div>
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
              <h2>VISUALS, INK &amp; TYPOGRAPHY</h2>
              <div class="credits-line"><span>Typography</span><span>Special Elite, IBM Plex Mono &amp; Caveat (OFL)</span></div>
              <div class="credits-line"><span>Hand-Drawn Ink &amp; Icons</span><span>rough-notation, Rough.js &amp; Lucide Icons (MIT)</span></div>
              <div class="credits-line"><span>Attendance &amp; Talisman Art</span><span>Google Gemini / Antigravity Media Suite</span></div>
            </div>

            <div class="credits-lead-block" style="margin-top: 24px;">
              <h1 style="font-size: 34px;">FIRST CONTACT AWAITS</h1>
              <p>THANK YOU FOR PLAYING</p>
            </div>
          </div>
        </div>
        <span class="credits-hint">PAUSE TO HOLD • 2X TO ADVANCE • BACK TO RETURN</span>
        <div class="credits-controls">
          <button class="action-btn" id="btn-credits-pause">${iconSvg(Pause)}<span>Pause</span></button>
          <button class="action-btn" id="btn-credits-speed"><span>2x Speed</span></button>
          <button class="action-btn" id="btn-credits-back">${iconSvg(ArrowLeft)}<span>Back</span></button>
        </div>
      </div>
    `;

    this.titleEl = this.root.querySelector('#title-screen') as HTMLDivElement;
    this.soundCueEl = this.root.querySelector('#title-sound-cue') as HTMLDivElement;
    this.titleLoadEl = this.root.querySelector('#title-load-status') as HTMLSpanElement;
    this.loadingOverlayEl = this.root.querySelector('#loading-overlay') as HTMLDivElement;
    this.loadingFillEl = this.root.querySelector('#loading-fill') as HTMLDivElement;
    this.loadingStageEl = this.root.querySelector('#loading-stage') as HTMLSpanElement;
    this.loadingPctEl = this.root.querySelector('#loading-pct') as HTMLSpanElement;
    this.modalEl = this.root.querySelector('#menu-modal') as HTMLDivElement;
    this.modalCardEl = this.root.querySelector('#dossier-card') as HTMLDivElement;
    this.modalBorderSvg = this.root.querySelector('#dossier-border-svg') as unknown as SVGSVGElement;
    this.modalTitleEl = this.root.querySelector('#modal-title') as HTMLHeadingElement;
    this.modalBodyEl = this.root.querySelector('#modal-body') as HTMLDivElement;
    this.modalFootEl = this.root.querySelector('#modal-foot') as HTMLDivElement;
    this.creditsEl = this.root.querySelector('#credits-screen') as HTMLDivElement;
    this.creditsTrackEl = this.root.querySelector('#credits-track') as HTMLDivElement;

    const btnContinue = this.root.querySelector('#btn-continue') as HTMLButtonElement;
    const btnPlay = this.root.querySelector('#btn-play') as HTMLButtonElement;
    const btnSettings = this.root.querySelector('#btn-settings') as HTMLButtonElement;
    const btnCredits = this.root.querySelector('#btn-credits') as HTMLButtonElement;
    const btnClose = this.root.querySelector('#modal-close') as HTMLButtonElement;
    const btnCreditsBack = this.root.querySelector('#btn-credits-back') as HTMLButtonElement;
    const btnCreditsSpeed = this.root.querySelector('#btn-credits-speed') as HTMLButtonElement;
    const btnCreditsPause = this.root.querySelector('#btn-credits-pause') as HTMLButtonElement;

    this.refreshContinueButton();
    btnContinue.addEventListener('click', () => {
      this.playSoftTap(310);
      this.hideTitle();
      this.onContinue?.();
    });

    // Animated hand-inked underline strokes via rough-notation on nav hover
    for (const btn of [btnContinue, btnPlay, btnSettings, btnCredits]) {
      const labelEl = btn.querySelector('.nav-label') as HTMLElement;
      const ann = annotate(labelEl, {
        type: 'underline',
        color: '#a32934',
        strokeWidth: 2,
        iterations: 2,
        animationDuration: 280,
      });
      this.navAnnotations.push(ann);
      btn.addEventListener('mouseenter', () => {
        this.playSoftTap(230);
        ann.show();
      });
      btn.addEventListener('mouseleave', () => ann.hide());
      btn.addEventListener('focus', () => ann.show());
      btn.addEventListener('blur', () => ann.hide());
    }

    // Subtle GSAP entrance for title hierarchy
    gsap.from('.title-center > *', {
      y: 14,
      opacity: 0,
      duration: 0.85,
      stagger: 0.08,
      ease: 'power2.out',
      clearProps: 'transform,opacity',
    });

    btnPlay.addEventListener('click', () => {
      this.playSoftTap(320);
      this.openDifficultySelect();
    });

    btnSettings.addEventListener('click', () => {
      this.playSoftTap(280);
      this.openSettings();
    });

    btnCredits.addEventListener('click', () => {
      this.playSoftTap(280);
      this.openCredits();
    });

    btnClose.addEventListener('click', () => {
      this.playSoftTap(210);
      this.closeModal();
    });

    btnCreditsBack.addEventListener('click', () => {
      this.playSoftTap(210);
      this.closeModal();
    });

    btnCreditsSpeed.addEventListener('click', () => {
      this.creditsFast = !this.creditsFast;
      this.creditsTween?.timeScale(this.creditsFast ? 2.2 : 1.0);
      btnCreditsSpeed.innerHTML = `<span>${this.creditsFast ? '1x Speed' : '2x Speed'}</span>`;
      this.playSoftTap(260);
    });

    btnCreditsPause.addEventListener('click', () => {
      this.creditsPaused = !this.creditsPaused;
      if (this.creditsPaused) {
        this.creditsTween?.pause();
      } else {
        this.creditsTween?.resume();
      }
      btnCreditsPause.innerHTML = `${iconSvg(this.creditsPaused ? Play : Pause)}<span>${this.creditsPaused ? 'Resume' : 'Pause'}</span>`;
      this.playSoftTap(240);
    });

    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) {
        this.playSoftTap(210);
        this.closeModal();
      }
    });
  }

  private drawDossierInkBorder(): void {
    const rect = this.modalCardEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    this.modalBorderSvg.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    this.modalBorderSvg.innerHTML = '';
    const rc = rough.svg(this.modalBorderSvg);
    this.modalBorderSvg.appendChild(
      rc.rectangle(4, 4, rect.width - 8, rect.height - 8, {
        stroke: 'rgba(218, 212, 200, 0.24)',
        strokeWidth: 1.2,
        roughness: 1.6,
        bowing: 0.8,
      })
    );
  }

  public showTitle(): void {
    this.titleEl.classList.remove('hidden');
    this.hideLoadingOverlay();
    this.refreshContinueButton();
    this.onReturnToTitle?.();
  }

  public refreshContinueButton(): void {
    const btn = this.titleEl.querySelector('#btn-continue');
    if (!btn) return;
    let hasSave = false;
    if (this.hasPlayedThisSession) {
      try {
        hasSave = Boolean(localStorage.getItem('unseen_save_v1'));
      } catch {
        hasSave = false;
      }
    }
    btn.classList.toggle('hidden', !hasSave);
  }

  public hideTitle(): void {
    this.titleEl.classList.add('hidden');
    for (const ann of this.navAnnotations) ann.hide();
  }

  public setSoundUnlocked(unlocked: boolean): void {
    this.soundCueEl.classList.toggle('unlocked', unlocked);
  }

  public setLoadProgress(fraction: number, stageLabel: string): void {
    const pct = Math.max(0, Math.min(100, Math.round(fraction * 100)));
    this.loadingFillEl.style.width = `${pct}%`;
    this.loadingPctEl.textContent = `${pct}%`;
    this.loadingStageEl.textContent = stageLabel;
    this.titleLoadEl.textContent = pct >= 100 ? 'GROUNDS READY' : `${stageLabel} ${pct}%`;
  }

  public showLoadingOverlay(): void {
    this.loadingOverlayEl.classList.remove('hidden');
  }

  public hideLoadingOverlay(): void {
    this.loadingOverlayEl.classList.add('hidden');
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
    this.creditsTween?.kill();
    this.creditsTween = null;
    if (this.onPauseMenuClosed && !this.isTitleVisible()) {
      this.onPauseMenuClosed();
    }
  }

  public openDifficultySelect(): void {
    this.activeView = 'difficulty';
    this.onPaperSfx?.();
    this.creditsEl.classList.add('hidden');
    this.modalTitleEl.textContent = 'SELECT TENSION';
    this.modalEl.classList.remove('hidden');

    const tiers: Array<{ id: DifficultyMode; name: string; tag: string; desc: string }> = [
      {
        id: 'faint_pulse',
        name: 'FAINT PULSE',
        tag: 'Story / Forgiving',
        desc: 'Slower Composure drain, gentler stalker pace, and longer stun windows.',
      },
      {
        id: 'cold_sweat',
        name: 'COLD SWEAT',
        tag: 'Intended Experience',
        desc: 'Balanced psychological tension, stalker aggression, and Domino Protocol stakes.',
      },
      {
        id: 'row_three',
        name: 'ROW THREE',
        tag: 'Nightmare',
        desc: 'Relentless stalker pursuit, harsh Composure loss, and severe Domino sanity cost.',
      },
    ];

    this.modalBodyEl.innerHTML = tiers
      .map(
        (t) => `
      <button class="setting-row full-span difficulty-card" data-diff="${t.id}" style="text-align:left; cursor:pointer;">
        <div class="setting-label">
          <strong>${t.name} <span style="color:#b8303b; font-weight:400; margin-left:8px;">// ${t.tag}</span></strong>
          <small>${t.desc}</small>
        </div>
        <span class="action-btn" style="pointer-events:none;">Enter Wing B</span>
      </button>`
      )
      .join('');

    this.modalFootEl.innerHTML = `
      <span style="font-size:12px; color:#9d9589;">Choose how Wing B hunts you</span>
      <button class="action-btn" id="btn-diff-back"><span>Back</span></button>
    `;

    this.modalBodyEl.querySelectorAll('.difficulty-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const diff = btn.getAttribute('data-diff') as DifficultyMode;
        this.settings.update({ difficulty: diff });
        this.hasPlayedThisSession = true;
        this.playSoftTap(320);
        this.closeModal();
        this.hideTitle();
        this.onPlay();
      });
    });

    this.modalFootEl.querySelector('#btn-diff-back')?.addEventListener('click', () => {
      this.playSoftTap(220);
      this.closeModal();
    });

    requestAnimationFrame(() => this.drawDossierInkBorder());
    gsap.fromTo(
      this.modalCardEl,
      { y: 12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.24, ease: 'power2.out' }
    );
  }

  public openSettings(): void {
    this.activeView = 'settings';
    this.confirmingTitleExit = false;
    if (!this.isTitleVisible()) {
      this.onPauseMenuOpened?.();
    }
    this.onPaperSfx?.();
    this.creditsEl.classList.add('hidden');
    this.modalTitleEl.textContent = this.isTitleVisible() ? 'SETTINGS' : 'PAUSED';
    this.modalEl.classList.remove('hidden');
    this.renderSettingsBody();
    requestAnimationFrame(() => this.drawDossierInkBorder());
    gsap.fromTo(
      this.modalCardEl,
      { y: 12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.24, ease: 'power2.out' }
    );
  }

  private renderSettingsBody(): void {
    const s = this.settings.get();
    const qualityPresets: Array<{ id: QualityPreset; label: string }> = [
      { id: 'high', label: 'High' },
      { id: 'balanced', label: 'Balanced' },
    ];

    const audioIcon = (muted: boolean) => iconSvg(muted ? VolumeX : Volume2);

    this.modalBodyEl.innerHTML = `
      <div class="setting-row full-span">
        <div class="setting-label">
          <strong>MASTER VOLUME</strong>
          <small>Overall audio &amp; voice mix</small>
        </div>
        <div class="range-wrap" style="gap:14px;">
          <input type="range" id="rng-master" min="0" max="100" value="${Math.round(s.masterVolume * 100)}" />
          <span class="range-val" id="val-master">${Math.round(s.masterVolume * 100)}%</span>
          <button class="toggle-btn" id="tog-mute-all" data-muted="${s.muteAll}">${audioIcon(s.muteAll)}<span>${s.muteAll ? 'Muted' : 'On'}</span></button>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>MOUSE SENSITIVITY</strong>
          <small>Camera look speed</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-sens" min="40" max="200" value="${Math.round(s.sensitivity * 100)}" />
          <span class="range-val" id="val-sens">${s.sensitivity.toFixed(1)}x</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>SUBTITLES</strong>
          <small>Spoken dialogue text</small>
        </div>
        <button class="toggle-btn" id="tog-subs" data-active="${s.subtitles}"><span>${s.subtitles ? 'On' : 'Off'}</span></button>
      </div>

      <div class="setting-row full-span">
        <div class="setting-label">
          <strong>GRAPHICS QUALITY</strong>
          <small>Post-processing &amp; pixel density</small>
        </div>
        <div class="seg-group">
          ${qualityPresets
            .map(
              (p) =>
                `<button class="seg-btn" data-qual="${p.id}" data-active="${s.quality === p.id}">${p.label}</button>`
            )
            .join('')}
        </div>
      </div>
    `;

    this.modalFootEl.innerHTML = this.confirmingTitleExit
      ? `
        <span style="color:#fca5a5; font-size:12px;">⚠ Returning to Title will restart unsaved progress!</span>
        <div style="display:flex; gap:10px;">
          <button class="action-btn" id="btn-cancel-title"><span>Cancel</span></button>
          <button class="action-btn" id="btn-confirm-title" style="border-color:#dc2626; color:#fca5a5;"><span>Confirm Exit</span></button>
        </div>
      `
      : `
        <button class="action-btn" id="btn-reset-settings">${iconSvg(RotateCcw)}<span>Reset</span></button>
        <div style="display:flex; gap:10px;">
          ${!this.isTitleVisible() ? '<button class="action-btn" id="btn-save-game"><span>Save Game</span></button>' : ''}
          ${!this.isTitleVisible() ? '<button class="action-btn" id="btn-back-title"><span>Title Menu</span></button>' : ''}
        </div>
      `;

    const bindToggle = (id: string, key: 'muteAll' | 'subtitles') => {
      this.modalBodyEl.querySelector(`#${id}`)?.addEventListener('click', () => {
        const cur = this.settings.get();
        this.settings.update({ [key]: !cur[key] });
        this.playSoftTap(260);
        this.renderSettingsBody();
      });
    };

    bindToggle('tog-mute-all', 'muteAll');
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
      'rng-sens',
      'val-sens',
      (v) => this.settings.update({ sensitivity: v / 100 }),
      (v) => `${(v / 100).toFixed(1)}x`
    );

    this.modalBodyEl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const quality = btn.getAttribute('data-qual') as QualityPreset;
        this.settings.update({ quality });
        this.playSoftTap(300);
        this.renderSettingsBody();
      });
    });

    this.modalFootEl.querySelector('#btn-reset-settings')?.addEventListener('click', () => {
      this.settings.reset();
      this.playSoftTap(240);
      this.renderSettingsBody();
    });

    this.modalFootEl.querySelector('#btn-back-title')?.addEventListener('click', () => {
      this.playSoftTap(220);
      this.confirmingTitleExit = true;
      this.renderSettingsBody();
    });

    this.modalFootEl.querySelector('#btn-cancel-title')?.addEventListener('click', () => {
      this.playSoftTap(220);
      this.confirmingTitleExit = false;
      this.renderSettingsBody();
    });

    this.modalFootEl.querySelector('#btn-save-game')?.addEventListener('click', (e) => {
      this.onSaveGame?.();
      this.refreshContinueButton();
      this.playSoftTap(310);
      const btn = e.currentTarget as HTMLButtonElement;
      btn.innerHTML = '<span>✓ Saved</span>';
    });

    this.modalFootEl.querySelector('#btn-confirm-title')?.addEventListener('click', () => {
      this.playSoftTap(220);
      this.confirmingTitleExit = false;
      this.closeModal();
      this.showTitle();
    });
  }

  public openCredits(): void {
    this.activeView = 'credits';
    this.onPaperSfx?.();
    this.modalEl.classList.add('hidden');
    this.creditsPaused = false;
    this.creditsFast = false;
    const pauseBtn = this.root.querySelector('#btn-credits-pause') as HTMLButtonElement | null;
    const speedBtn = this.root.querySelector('#btn-credits-speed') as HTMLButtonElement | null;
    if (pauseBtn) pauseBtn.innerHTML = `${iconSvg(Pause)}<span>Pause</span>`;
    if (speedBtn) speedBtn.innerHTML = `<span>2x Speed</span>`;

    this.creditsEl.classList.remove('hidden');

    const viewportEl = this.root.querySelector('#credits-viewport') as HTMLDivElement;
    const startY = viewportEl.clientHeight || window.innerHeight * 0.9;
    const trackH = this.creditsTrackEl.scrollHeight || 1400;

    this.creditsTween?.kill();
    this.creditsTween = gsap.fromTo(
      this.creditsTrackEl,
      { y: startY },
      { y: -trackH - 80, duration: 36, ease: 'none', repeat: -1 }
    );
  }
}
