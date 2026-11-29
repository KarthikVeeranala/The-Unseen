import { AudioManager } from '../systems/AudioManager';

export class StoryModals {
  private prologueEl: HTMLDivElement;
  private sheetEl: HTMLDivElement;
  private dialEl: HTMLDivElement;
  private freqReadoutEl!: HTMLSpanElement;
  private needleEl!: HTMLImageElement;
  private dialStageEl!: HTMLDivElement;

  private activeModal: 'none' | 'sheet' | 'dial' | 'brief' = 'none';
  private dialLocked873 = false;
  private currentFreq = 85.0;
  private isDraggingNeedle = false;
  private briefEl!: HTMLDivElement;
  private shownBriefs = new Set<string>();
  private onBriefClosedCb: (() => void) | null = null;
  private onDialLockedCb: (() => void) | null = null;
  private onSheetClosedCb: (() => void) | null = null;
  private onDialClosedCb: (() => void) | null = null;

  public constructor(private root: HTMLElement, private audio: AudioManager) {
    this.prologueEl = document.createElement('div');
    this.prologueEl.className = 'prologue-overlay hidden';
    this.prologueEl.innerHTML = `
      <div class="prologue-box">
        <p class="prologue-kicker">NOVEMBER 1998 // ST. JUDE ACADEMY — WING B</p>
        <p class="prologue-line" id="pro-l1">After five o'clock, the hallway lights buzzed dead and every staircase sealed from the outside.</p>
        <p class="prologue-line" id="pro-l2">Every student roster was cleared—except Row Three, crossed out in wet black ink.</p>
        <p class="prologue-line" id="pro-l3">You (GUY) wake alone on the cold floor of Room 101.</p>
        <p class="prologue-whisper" id="pro-w">"if his name stays off paper, the bell never rings..."</p>
        <p class="prologue-skip">[SPACE] / CLICK TO CONTINUE</p>
      </div>
    `;
    this.root.appendChild(this.prologueEl);

    this.sheetEl = document.createElement('div');
    this.sheetEl.className = 'puzzle-overlay hidden';
    this.sheetEl.innerHTML = `
      <div class="sheet-inspect-card">
        <div class="dial-header">
          <h3>ATTENDANCE REGISTER — WING B</h3>
          <button class="action-btn" id="btn-sheet-close">Close [E / ESC]</button>
        </div>
        <img src="/assets/textures/attendance_sheet.png" alt="Altered Attendance Register" />
        <p class="sheet-caption">"Row 03 violently scratched out... '87.3 MHz' etched next to the margin."</p>
      </div>
    `;
    this.root.appendChild(this.sheetEl);

    this.dialEl = document.createElement('div');
    this.dialEl.className = 'puzzle-overlay hidden';
    this.dialEl.innerHTML = `
      <div class="dial-panel">
        <div class="dial-header">
          <h3>PORTABLE RADIO TUNER</h3>
          <span class="dial-freq-readout" id="dial-freq-readout">85.0 MHz</span>
        </div>
        <div class="dial-stage dial-asset-stage" id="dial-stage">
          <img class="dial-stage-bg" src="/assets/ui/ui_radio_dial_empty.png" alt="Analog Radio Dial" draggable="false" />
          <img class="dial-needle-asset" id="dial-needle" src="/assets/ui/ui_radio_needle.png" alt="" draggable="false" />
        </div>
        <div class="dial-footer">
          <span>DRAG POINTER, SCROLL WHEEL, OR [A / D] • TARGET: 87.3 MHz</span>
          <button class="action-btn" id="btn-dial-close">Close [E / ESC]</button>
        </div>
      </div>
    `;
    this.root.appendChild(this.dialEl);

    this.briefEl = document.createElement('div');
    this.briefEl.className = 'puzzle-overlay hidden';
    this.briefEl.innerHTML = `
      <div class="dossier-card item-brief-card">
        <div class="dossier-head">
          <h2 id="brief-title">ITEM BRIEFING</h2>
          <button class="icon-btn" id="btn-brief-close">[SPACE / CLICK]</button>
        </div>
        <div class="item-brief-body">
          <img id="brief-icon" src="" alt="" />
          <div class="item-brief-copy">
            <p class="item-brief-desc" id="brief-desc"></p>
            <p class="item-brief-controls" id="brief-controls"></p>
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(this.briefEl);
    this.briefEl.querySelector('#btn-brief-close')?.addEventListener('click', () => this.closeBrief());
    this.briefEl.addEventListener('click', () => this.closeBrief());

    this.freqReadoutEl = this.dialEl.querySelector('#dial-freq-readout') as HTMLSpanElement;
    this.needleEl = this.dialEl.querySelector('#dial-needle') as HTMLImageElement;
    this.dialStageEl = this.dialEl.querySelector('#dial-stage') as HTMLDivElement;

    this.sheetEl.querySelector('#btn-sheet-close')?.addEventListener('click', () => this.closeSheet());
    this.dialEl.querySelector('#btn-dial-close')?.addEventListener('click', () => this.closeDial());

    this.dialStageEl.addEventListener('mousedown', (e) => {
      if (this.activeModal !== 'dial') return;
      this.isDraggingNeedle = true;
      if (!document.pointerLockElement) {
        this.updateFreqFromClientX(e.clientX);
      }
    });

    window.addEventListener('mouseup', () => {
      this.isDraggingNeedle = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.activeModal !== 'dial') return;
      if (document.pointerLockElement) {
        // Dragging or sweeping while pointer-locked without leaving fullscreen or showing OS cursor
        if (this.isDraggingNeedle || e.buttons === 1) {
          const next = Math.max(84.0, Math.min(92.0, Math.round((this.currentFreq + e.movementX * 0.015) * 10) / 10));
          this.applyFrequency(next);
        }
      } else if (this.isDraggingNeedle) {
        this.updateFreqFromClientX(e.clientX);
      }
    });

    this.dialEl.addEventListener('wheel', (e) => {
      if (this.activeModal !== 'dial') return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      const next = Math.max(84.0, Math.min(92.0, Math.round((this.currentFreq + delta) * 10) / 10));
      this.applyFrequency(next);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (this.activeModal === 'sheet') {
        if (e.code === 'Escape' || e.code === 'KeyE') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.closeSheet();
        }
      } else if (this.activeModal === 'brief') {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape' || e.code === 'KeyE') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.closeBrief();
        }
      } else if (this.activeModal === 'dial') {
        if (e.code === 'Escape' || e.code === 'KeyE') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          this.closeDial();
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          const next = Math.max(84.0, Math.round((this.currentFreq - 0.1) * 10) / 10);
          this.applyFrequency(next);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          const next = Math.min(92.0, Math.round((this.currentFreq + 0.1) * 10) / 10);
          this.applyFrequency(next);
        }
      }
    }, { capture: true });
  }

  private updateFreqFromClientX(clientX: number): void {
    const rect = this.dialStageEl.getBoundingClientRect();
    if (rect.width < 10) return;
    const norm = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const freq = Math.round((84.0 + norm * 8.0) * 10) / 10;
    this.applyFrequency(freq);
  }

  public isOpen(): boolean {
    return this.activeModal !== 'none';
  }

  public isDialLocked(): boolean {
    return this.dialLocked873;
  }

  public reset(): void {
    this.dialLocked873 = false;
    this.isDraggingNeedle = false;
    this.shownBriefs.clear();
    this.closeSheet();
    this.closeDial();
    this.closeBrief();
  }

  public openItemBriefOnce(item: 'radio' | 'fork' | 'bindingPaper' | 'crimsonSeal'): Promise<void> {
    if (this.shownBriefs.has(item)) return Promise.resolve();
    this.shownBriefs.add(item);

    const meta: Record<typeof item, { title: string; icon: string; desc: string; controls: string }> = {
      radio: {
        title: 'PORTABLE RADIO',
        icon: '/assets/ui/icon_radio.png',
        desc: 'Picks up Wing B’s anomalous frequencies and transmissions from the dark.',
        controls: 'LEFT-CLICK while equipped to toggle power or open the Analog Tuner (87.3 MHz).',
      },
      fork: {
        title: 'RESONANCE FORK — USE WISELY',
        icon: '/assets/ui/icon_fork.png',
        desc: 'WARNING (THE DOMINO PROTOCOL): Every strike triggers 3 linked consequences: (1) blows nearby lights & unlocks electronic latches, (2) drains Composure while granting 6.5s Trans-Perspective Sight, and (3) STUNS THE UNMARKED within 6.5m—or ALERTS it to hunt you from afar. Plan your escape before striking!',
        controls: 'LEFT-CLICK to strike • [R] to switch Band 1 / Band 2 (once unlocked).',
      },
      bindingPaper: {
        title: 'BINDING PAPERS (×3)',
        icon: '/assets/ui/icon_binding_paper.png',
        desc: 'Three ritual seal sheets. Stun THE UNMARKED with the Resonance Fork, then place all 3 Binding Papers around it to lock it down and manifest the Crimson Seal.',
        controls: 'Stun THE UNMARKED with Fork, then LEFT-CLICK (or [E]) while equipped (3/3).',
      },
      crimsonSeal: {
        title: 'CRIMSON RITUAL SEAL',
        icon: '/assets/textures/crimson_seal.jpg',
        desc: 'THE UNMARKED is locked down! This final Crimson Seal completes the exorcism and shatters the entity forever.',
        controls: 'LEFT-CLICK (or [E]) on the bound entity while equipped to exorcise it.',
      },
    };

    const m = meta[item];
    (this.briefEl.querySelector('#brief-title') as HTMLElement).textContent = m.title;
    (this.briefEl.querySelector('#brief-icon') as HTMLImageElement).src = m.icon;
    (this.briefEl.querySelector('#brief-desc') as HTMLElement).textContent = m.desc;
    (this.briefEl.querySelector('#brief-controls') as HTMLElement).textContent = m.controls;

    this.activeModal = 'brief';
    this.audio.playPaperSfx();
    this.briefEl.classList.remove('hidden');

    return new Promise<void>((resolve) => {
      this.onBriefClosedCb = resolve;
    });
  }

  public closeBrief(): void {
    if (this.activeModal !== 'brief') return;
    this.activeModal = 'none';
    this.briefEl.classList.add('hidden');
    const cb = this.onBriefClosedCb;
    this.onBriefClosedCb = null;
    cb?.();
  }

  public playPrologueCard(isStillValid: () => boolean): Promise<void> {
    return new Promise<void>((resolve) => {
      this.prologueEl.classList.remove('hidden');
      const lines = [
        this.prologueEl.querySelector('#pro-l1'),
        this.prologueEl.querySelector('#pro-l2'),
        this.prologueEl.querySelector('#pro-l3'),
        this.prologueEl.querySelector('#pro-w'),
      ];
      lines.forEach((l) => l?.classList.remove('visible'));

      const timers: number[] = [];
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        timers.forEach((t) => window.clearTimeout(t));
        window.removeEventListener('keydown', onKey);
        this.prologueEl.removeEventListener('click', finish);
        this.prologueEl.classList.add('hidden');
        resolve();
      };

      const onKey = (e: KeyboardEvent) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          finish();
        }
      };
      window.addEventListener('keydown', onKey);
      this.prologueEl.addEventListener('click', finish);

      lines.forEach((el, idx) => {
        timers.push(
          window.setTimeout(() => {
            if (!isStillValid()) {
              finish();
              return;
            }
            el?.classList.add('visible');
          }, 420 + idx * 1250)
        );
      });

      timers.push(window.setTimeout(() => {
        if (!isStillValid()) finish();
        else finish();
      }, 6900));
    });
  }

  public playSurvivalBriefingCard(): Promise<void> {
    (this.briefEl.querySelector('#brief-title') as HTMLElement).textContent = 'WING B — EXORCISM PROTOCOL';
    (this.briefEl.querySelector('#brief-icon') as HTMLImageElement).src = '/assets/textures/crimson_seal.jpg';
    (this.briefEl.querySelector('#brief-desc') as HTMLElement).textContent =
      'To survive Wing B and banish THE UNMARKED: (1) Find the RESONANCE FORK to stun the entity, (2) Place 3 BINDING PAPERS around it while stunned to lock it down, and (3) Manifest & apply the CRIMSON SEAL to destroy it.';
    (this.briefEl.querySelector('#brief-controls') as HTMLElement).textContent =
      '[TAB] Switch GUY / GIRL  •  Hold [C] Item Wheel  •  [LMB] Use Equipped Item';

    this.activeModal = 'brief';
    this.audio.playPaperSfx();
    this.briefEl.classList.remove('hidden');
    return new Promise<void>((resolve) => {
      this.onBriefClosedCb = resolve;
    });
  }

  public openSheet(onClosed?: () => void): void {
    this.activeModal = 'sheet';
    this.onSheetClosedCb = onClosed ?? null;
    this.audio.playPaperSfx();
    this.sheetEl.classList.remove('hidden');
  }

  public closeSheet(): void {
    if (this.activeModal !== 'sheet') return;
    this.activeModal = 'none';
    this.sheetEl.classList.add('hidden');
    const cb = this.onSheetClosedCb;
    this.onSheetClosedCb = null;
    cb?.();
  }

  public openDial(onLocked873: () => void, onClosed?: () => void): void {
    this.activeModal = 'dial';
    this.isDraggingNeedle = false;
    this.onDialLockedCb = onLocked873;
    this.onDialClosedCb = onClosed ?? null;
    this.dialEl.classList.remove('hidden');
    const initial = this.dialLocked873 ? 87.3 : 85.0;
    this.applyFrequency(initial);
    if (!this.dialLocked873) {
      void this.audio.startDialStatic();
    }
  }

  public closeDial(): void {
    if (this.activeModal !== 'dial') return;
    this.activeModal = 'none';
    this.isDraggingNeedle = false;
    this.dialEl.classList.add('hidden');
    this.audio.stopDialStatic();
    const cb = this.onDialClosedCb;
    this.onDialClosedCb = null;
    cb?.();
  }

  private applyFrequency(freq: number): void {
    this.currentFreq = freq;
    const pct = ((freq - 84.0) / 8.0) * 76 + 12;
    this.needleEl.style.left = `${pct.toFixed(1)}%`;

    const dist = Math.abs(freq - 87.3);
    const locked = dist <= 0.15;
    this.freqReadoutEl.textContent = `${freq.toFixed(1)} MHz${locked ? '  [SIGNAL LOCKED]' : ''}`;
    this.freqReadoutEl.classList.toggle('locked', locked);
    this.audio.updateDialProximity(Math.max(0, 1 - dist / 2.5));

    if (locked && !this.dialLocked873) {
      this.dialLocked873 = true;
      this.audio.stopDialStatic();
      const cb = this.onDialLockedCb;
      this.onDialLockedCb = null;
      window.setTimeout(() => {
        this.closeDial();
        cb?.();
      }, 650);
    }
  }
}
