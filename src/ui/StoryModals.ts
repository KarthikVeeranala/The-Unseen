import { AudioManager } from '../systems/AudioManager';

export class StoryModals {
  private prologueEl: HTMLDivElement;
  private sheetEl: HTMLDivElement;
  private dialEl: HTMLDivElement;
  private freqReadoutEl!: HTMLSpanElement;
  private needleEl!: HTMLDivElement;
  private sliderEl!: HTMLInputElement;

  private activeModal: 'none' | 'sheet' | 'dial' = 'none';
  private dialLocked873 = false;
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
        <div class="dial-stage dial-vintage">
          <div class="dial-scale-ticks">
            <span>84</span><span>85</span><span>86</span><span>87</span><span>88</span><span>89</span><span>90</span><span>91</span><span>92</span>
          </div>
          <div class="dial-scale-line"></div>
          <div class="dial-needle-hairline" id="dial-needle"></div>
        </div>
        <input class="dial-slider" id="dial-slider" type="range" min="84.0" max="92.0" step="0.1" value="85.0" />
        <div class="dial-footer">
          <span>[A / D] OR DRAG TO TUNE • TARGET: 87.3 MHz</span>
          <button class="action-btn" id="btn-dial-close">Close [T / ESC]</button>
        </div>
      </div>
    `;
    this.root.appendChild(this.dialEl);

    this.freqReadoutEl = this.dialEl.querySelector('#dial-freq-readout') as HTMLSpanElement;
    this.needleEl = this.dialEl.querySelector('#dial-needle') as HTMLDivElement;
    this.sliderEl = this.dialEl.querySelector('#dial-slider') as HTMLInputElement;

    this.sheetEl.querySelector('#btn-sheet-close')?.addEventListener('click', () => this.closeSheet());
    this.dialEl.querySelector('#btn-dial-close')?.addEventListener('click', () => this.closeDial());

    this.sliderEl.addEventListener('input', () => {
      this.applyFrequency(Number(this.sliderEl.value));
    });

    window.addEventListener('keydown', (e) => {
      if (this.activeModal === 'sheet') {
        if (e.code === 'Escape' || e.code === 'KeyE') {
          e.preventDefault();
          e.stopPropagation();
          this.closeSheet();
        }
      } else if (this.activeModal === 'dial') {
        if (e.code === 'Escape' || e.code === 'KeyT') {
          e.preventDefault();
          e.stopPropagation();
          this.closeDial();
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          const next = Math.max(84.0, Math.round((Number(this.sliderEl.value) - 0.1) * 10) / 10);
          this.sliderEl.value = String(next);
          this.applyFrequency(next);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          const next = Math.min(92.0, Math.round((Number(this.sliderEl.value) + 0.1) * 10) / 10);
          this.sliderEl.value = String(next);
          this.applyFrequency(next);
        }
      }
    });
  }

  public isOpen(): boolean {
    return this.activeModal !== 'none';
  }

  public isDialLocked(): boolean {
    return this.dialLocked873;
  }

  public reset(): void {
    this.dialLocked873 = false;
    this.closeSheet();
    this.closeDial();
  }

  public playPrologueCard(isStillValid: () => boolean): Promise<void> {
    return new Promise<void>((resolve) => {
      const l1 = this.prologueEl.querySelector('#pro-l1') as HTMLElement;
      const l2 = this.prologueEl.querySelector('#pro-l2') as HTMLElement;
      const l3 = this.prologueEl.querySelector('#pro-l3') as HTMLElement;
      const w = this.prologueEl.querySelector('#pro-w') as HTMLElement;
      for (const el of [l1, l2, l3, w]) el.classList.remove('visible');

      this.prologueEl.style.opacity = '1';
      this.prologueEl.classList.remove('hidden');

      let done = false;
      let canSkip = false;
      const timers: number[] = [];

      const finish = () => {
        if (done) return;
        done = true;
        for (const t of timers) window.clearTimeout(t);
        window.removeEventListener('keydown', onKey);
        this.prologueEl.removeEventListener('click', onClick);
        this.prologueEl.style.opacity = '0';
        window.setTimeout(() => {
          this.prologueEl.classList.add('hidden');
          resolve();
        }, 680);
      };

      const onClick = () => {
        if (canSkip) finish();
      };
      const onKey = (e: KeyboardEvent) => {
        if (canSkip && (e.code === 'Space' || e.code === 'Enter')) {
          e.preventDefault();
          finish();
        }
      };
      this.prologueEl.addEventListener('click', onClick);
      window.addEventListener('keydown', onKey);

      timers.push(window.setTimeout(() => l1.classList.add('visible'), 260));
      timers.push(window.setTimeout(() => { canSkip = true; l2.classList.add('visible'); }, 1700));
      timers.push(window.setTimeout(() => l3.classList.add('visible'), 3400));
      timers.push(window.setTimeout(() => w.classList.add('visible'), 4600));
      timers.push(window.setTimeout(() => {
        if (isStillValid()) finish();
        else finish();
      }, 6900));
    });
  }

  public openSheet(onClosed?: () => void): void {
    this.activeModal = 'sheet';
    this.onSheetClosedCb = onClosed ?? null;
    this.audio.playPaperSfx();
    this.sheetEl.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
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
    this.onDialLockedCb = onLocked873;
    this.onDialClosedCb = onClosed ?? null;
    this.dialEl.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    const initial = this.dialLocked873 ? 87.3 : 85.0;
    this.sliderEl.value = String(initial);
    this.applyFrequency(initial);
    if (!this.dialLocked873) {
      void this.audio.startDialStatic();
    }
  }

  public closeDial(): void {
    if (this.activeModal !== 'dial') return;
    this.activeModal = 'none';
    this.dialEl.classList.add('hidden');
    this.audio.stopDialStatic();
    const cb = this.onDialClosedCb;
    this.onDialClosedCb = null;
    cb?.();
  }

  private applyFrequency(freq: number): void {
    const pct = ((freq - 84.0) / 8.0) * 76 + 12; // 12%..88% across dial art
    this.needleEl.style.left = `${pct.toFixed(1)}%`;

    const dist = Math.abs(freq - 87.3);
    this.audio.setDialStaticProximity(dist);

    if (!this.dialLocked873 && dist <= 0.14) {
      this.dialLocked873 = true;
      this.sliderEl.value = '87.3';
      this.needleEl.style.left = `${(((87.3 - 84.0) / 8.0) * 76 + 12).toFixed(1)}%`;
      this.freqReadoutEl.textContent = '87.3 MHz • LOCKED';
      this.freqReadoutEl.classList.add('locked');
      this.audio.stopDialStatic();
      this.audio.playFlashlightClick();
      const lockedCb = this.onDialLockedCb;
      this.onDialLockedCb = null;
      window.setTimeout(() => {
        if (this.activeModal === 'dial') {
          this.activeModal = 'none';
          this.dialEl.classList.add('hidden');
        }
        lockedCb?.();
      }, 950);
    } else if (this.dialLocked873) {
      this.freqReadoutEl.textContent = `${freq.toFixed(1)} MHz • LOCKED`;
      this.freqReadoutEl.classList.add('locked');
    } else {
      this.freqReadoutEl.textContent = `${freq.toFixed(1)} MHz`;
      this.freqReadoutEl.classList.remove('locked');
    }
  }
}
