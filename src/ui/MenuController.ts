import { SettingsStore } from '../systems/SettingsStore';
import { PixelScalePreset } from '../types/game';

export class MenuController {
  private root: HTMLElement;
  private titleEl!: HTMLDivElement;
  private modalEl!: HTMLDivElement;
  private modalTitleEl!: HTMLHeadingElement;
  private modalBodyEl!: HTMLDivElement;
  private modalFootEl!: HTMLDivElement;
  private audioCtx: AudioContext | null = null;
  private activeModal: 'none' | 'settings' | 'credits' = 'none';

  public constructor(
    private settings: SettingsStore,
    private onPlay: () => void,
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
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, this.audioCtx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.08 * gainLevel, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.065);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.07);
    } catch {
      // Audio autoplay blocked prior to gesture
    }
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="title-screen" id="title-screen">
        <img class="title-bg-gif" src="/assets/ui/title_bg_horror.gif" alt="" />
        <img class="title-static-gif" src="/assets/ui/ui_crt_static.gif" alt="" />

        <div class="title-header">
          <img class="title-logo-gif" src="/assets/ui/title_logo.gif" alt="THE UNSEEN" />
          <img class="subtitle-logo-gif" src="/assets/ui/subtitle_logo.gif" alt="FIRST CONTACT" />
          <p class="title-tagline">Two strangers remain after everyone vanishes. Something feeds on how easily they pull apart.</p>
        </div>

        <div class="title-actions">
          <button class="gif-btn" id="btn-play" aria-label="Play Game">
            <img src="/assets/ui/btn_play.gif" alt="PLAY" />
          </button>
          <button class="gif-btn" id="btn-settings" aria-label="Settings">
            <img src="/assets/ui/btn_settings.gif" alt="SETTINGS" />
          </button>
          <button class="gif-btn" id="btn-credits" aria-label="Credits">
            <img src="/assets/ui/btn_credits.gif" alt="CREDITS" />
          </button>
        </div>

        <div class="title-footer">
          <span>OUT OF BOUNDS BUILD // PSX CRT VER 0.1</span>
          <span>DEVELOPED BY KARTHIK V</span>
        </div>
      </div>

      <div class="modal-backdrop hidden" id="menu-modal">
        <div class="modal-card unseen-panel">
          <div class="modal-head">
            <h2 id="modal-title">SETTINGS</h2>
            <button class="action-btn" id="modal-close">[ CLOSE ]</button>
          </div>
          <div class="modal-body" id="modal-body"></div>
          <div class="modal-foot" id="modal-foot"></div>
        </div>
      </div>
    `;

    this.titleEl = this.root.querySelector('#title-screen') as HTMLDivElement;
    this.modalEl = this.root.querySelector('#menu-modal') as HTMLDivElement;
    this.modalTitleEl = this.root.querySelector('#modal-title') as HTMLHeadingElement;
    this.modalBodyEl = this.root.querySelector('#modal-body') as HTMLDivElement;
    this.modalFootEl = this.root.querySelector('#modal-foot') as HTMLDivElement;

    const btnPlay = this.root.querySelector('#btn-play') as HTMLButtonElement;
    const btnSettings = this.root.querySelector('#btn-settings') as HTMLButtonElement;
    const btnCredits = this.root.querySelector('#btn-credits') as HTMLButtonElement;
    const btnClose = this.root.querySelector('#modal-close') as HTMLButtonElement;

    for (const btn of [btnPlay, btnSettings, btnCredits, btnClose]) {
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

    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) {
        this.playUiClick(410);
        this.closeModal();
      }
    });
  }

  public showTitle(): void {
    this.titleEl.classList.remove('hidden');
  }

  public hideTitle(): void {
    this.titleEl.classList.add('hidden');
  }

  public isTitleVisible(): boolean {
    return !this.titleEl.classList.contains('hidden');
  }

  public isModalOpen(): boolean {
    return this.activeModal !== 'none';
  }

  public closeModal(): void {
    this.activeModal = 'none';
    this.modalEl.classList.add('hidden');
    if (this.onPauseMenuClosed && !this.isTitleVisible()) {
      this.onPauseMenuClosed();
    }
  }

  public openSettings(): void {
    this.activeModal = 'settings';
    this.modalTitleEl.textContent = 'SYSTEM SETTINGS';
    this.modalEl.classList.remove('hidden');
    this.renderSettingsBody();
  }

  private renderSettingsBody(): void {
    const s = this.settings.get();
    const scalePresets: Array<{ id: PixelScalePreset; label: string }> = [
      { id: 'psx240', label: '240p PSX' },
      { id: 'retro360', label: '360p Retro' },
      { id: 'native', label: 'Native' },
    ];

    this.modalBodyEl.innerHTML = `
      <div class="setting-row">
        <div class="setting-label">
          <strong>MUTE ALL AUDIO</strong>
          <small>Silences master audio output across gameplay, voices, radio, and menus</small>
        </div>
        <button class="toggle-btn" id="tog-mute-all" data-muted="${s.muteAll}">${s.muteAll ? 'MUTED' : 'ON'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>MUTE SFX</strong>
          <small>Silences footsteps, door latches, locker slams, horror stings, and UI clicks</small>
        </div>
        <button class="toggle-btn" id="tog-mute-sfx" data-muted="${s.muteSfx}">${s.muteSfx ? 'MUTED' : 'ON'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>MUTE VOICES & RADIO</strong>
          <small>Silences character dialogues, echoes, Daisy Bell, and radio transmissions</small>
        </div>
        <button class="toggle-btn" id="tog-mute-voice" data-muted="${s.muteVoice}">${s.muteVoice ? 'MUTED' : 'ON'}</button>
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
          <small>Environment, doors, lockers, fork pulses, and footsteps</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-sfx" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" />
          <span class="range-val" id="val-sfx">${Math.round(s.sfxVolume * 100)}%</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>VOICE & RADIO VOLUME</strong>
          <small>Spoken dialogue, echoes, and 87.3 MHz transmissions</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-voice" min="0" max="100" value="${Math.round(s.voiceVolume * 100)}" />
          <span class="range-val" id="val-voice">${Math.round(s.voiceVolume * 100)}%</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>CAMERA SENSITIVITY</strong>
          <small>Look speed for mouse / over-the-shoulder aiming</small>
        </div>
        <div class="range-wrap">
          <input type="range" id="rng-sens" min="40" max="200" value="${Math.round(s.sensitivity * 100)}" />
          <span class="range-val" id="val-sens">${s.sensitivity.toFixed(1)}x</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>PS1 RENDER RESOLUTION</strong>
          <small>Pixel quantization density for authentic retro CRT look</small>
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

      <div class="setting-row">
        <div class="setting-label">
          <strong>CRT SCANLINES</strong>
          <small>Overlay horizontal analog scanlines</small>
        </div>
        <button class="toggle-btn" id="tog-scan" data-active="${s.crtScanlines}">${s.crtScanlines ? 'ENABLED' : 'OFF'}</button>
      </div>

      <div class="setting-row">
        <div class="setting-label">
          <strong>DIALOGUE SUBTITLES</strong>
          <small>Display color-coded subtitles for GUY, GIRL, and ANTAGONIST</small>
        </div>
        <button class="toggle-btn" id="tog-subs" data-active="${s.subtitles}">${s.subtitles ? 'ENABLED' : 'OFF'}</button>
      </div>
    `;

    this.modalFootEl.innerHTML = `
      <button class="action-btn" id="btn-reset-settings">[ RESET DEFAULTS ]</button>
      <div style="display:flex; gap:10px;">
        ${!this.isTitleVisible() ? '<button class="action-btn" id="btn-back-title">[ TITLE MENU ]</button>' : ''}
        <button class="action-btn" id="btn-apply-close">[ DONE ]</button>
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
    this.activeModal = 'credits';
    this.modalTitleEl.textContent = 'CREDITS & ATTRIBUTIONS';
    this.modalEl.classList.remove('hidden');

    this.modalBodyEl.innerHTML = `
      <div class="credits-hero">
        <h3>Developed by Karthik V</h3>
        <p>THE UNSEEN: FIRST CONTACT — OUT OF BOUNDS Hackathon (29 November 2026)</p>
      </div>

      <div class="credit-group">
        <h4>ENVIRONMENT & PROPS</h4>
        <div class="credit-item"><span>School Layout, Lockers, Flashlight, Key & School Bell</span><span>The Last Class - School Kit by Jerico</span></div>
        <div class="credit-item"><span>Portable Radio (small_radio.glb)</span><span>Small Radio by AlienKat (CC BY 4.0)</span></div>
        <div class="credit-item"><span>Resonance Fork (fork.glb)</span><span>Tuning Fork 3D Asset (CC Attribution)</span></div>
      </div>

      <div class="credit-group">
        <h4>CHARACTERS, ENTITY & ANIMATIONS</h4>
        <div class="credit-item"><span>GUY Character Figure (guy.glb)</span><span>90s Survival Horror Protagonist by Jim Wing (CC BY 4.0)</span></div>
        <div class="credit-item"><span>GIRL Character Figure (girl.glb)</span><span>[PS1/PSX/Retro] Female Base (v2) by Firewarden3D (CC BY 4.0)</span></div>
        <div class="credit-item"><span>THE UNMARKED Entity (curse.glb)</span><span>Creature 3D Model by The_Vague_Dragon (CC BY 4.0)</span></div>
        <div class="credit-item"><span>Character & Entity Motion Clips</span><span>Adobe Mixamo (Packed via Blender 5.2.5 LTS)</span></div>
      </div>

      <div class="credit-group">
        <h4>AUDIO, MUSIC & VOICE ACTING</h4>
        <div class="credit-item"><span>Daisy Bell (daisy_bell.ogg)</span><span>Public Domain / Wikimedia Commons</span></div>
        <div class="credit-item"><span>Door Creaks & Slams (DoorSet)</span><span>Iwan "qubodup" Gabovitch / OpenGameArt (CC BY 3.0)</span></div>
        <div class="credit-item"><span>Footsteps Pack</span><span>Fantozzi's Footsteps / OpenGameArt (CC BY 3.0)</span></div>
        <div class="credit-item"><span>Paper Rustle, Static (ScatterNoise1) & Horror SFX</span><span>OpenGameArt Contributors (CC0 / CC BY)</span></div>
        <div class="credit-item"><span>Character Voices & Radio DSP</span><span>ElevenLabs (eleven_v3) + FFmpeg / NumPy Custom DSP</span></div>
      </div>

      <div class="credit-group">
        <h4>UI ARTWORK, FONTS & ENGINE</h4>
        <div class="credit-item"><span>Title Key Art, Modular HUD Hardware & Horror GIFs</span><span>Google Gemini / Antigravity AI Media Suite</span></div>
        <div class="credit-item"><span>CRT & Typewriter Fonts</span><span>VT323 & Courier Prime (Google Fonts / OFL)</span></div>
        <div class="credit-item"><span>3D WebGL Engine & Build Toolchain</span><span>Three.js, TypeScript & Vite</span></div>
      </div>
    `;

    this.modalFootEl.innerHTML = `
      <span style="font-size:12px; color:var(--text-muted);">Thank you for playing THE UNSEEN: FIRST CONTACT.</span>
      <button class="action-btn" id="btn-credits-back">[ BACK ]</button>
    `;

    this.modalFootEl.querySelector('#btn-credits-back')?.addEventListener('click', () => {
      this.playUiClick(430);
      this.closeModal();
    });
  }
}
