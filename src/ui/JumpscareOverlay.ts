export class JumpscareOverlay {
  private scareEl: HTMLDivElement;
  private frameEl: HTMLImageElement;
  private ringFillEl: SVGCircleElement;
  private counterEl: HTMLDivElement;
  private timerEl: HTMLDivElement;
  private gameOverEl: HTMLDivElement;
  private reasonEl: HTMLParagraphElement;

  private activeScare = false;
  private activeGameOver = false;
  private frameTimer: number | null = null;
  private rafId: number | null = null;
  private onRetryCb: (() => void) | null = null;
  private onTitleCb: (() => void) | null = null;

  public constructor(root: HTMLElement) {
    this.scareEl = document.createElement('div');
    this.scareEl.className = 'jumpscare-overlay hidden';
    this.scareEl.innerHTML = `
      <div class="jumpscare-stage">
        <img id="jumpscare-frame" src="/assets/ui/curse_jumpscare_1.jpg" alt="" />
        <div class="jumpscare-vignette"></div>
        <div class="jumpscare-mash-wrap">
          <svg class="mash-ring-svg" viewBox="0 0 120 120">
            <circle class="mash-ring-bg" cx="60" cy="60" r="50" />
            <circle class="mash-ring-fill" id="mash-ring-fill" cx="60" cy="60" r="50" />
          </svg>
          <div class="mash-center">
            <span class="mash-key">[LMB] / [E]</span>
            <span class="mash-sub" id="mash-counter">BREAK FREE</span>
            <span class="mash-timer" id="mash-timer">5.0s</span>
          </div>
        </div>
      </div>
    `;
    root.appendChild(this.scareEl);

    this.frameEl = this.scareEl.querySelector('#jumpscare-frame') as HTMLImageElement;
    this.ringFillEl = this.scareEl.querySelector('#mash-ring-fill') as SVGCircleElement;
    this.counterEl = this.scareEl.querySelector('#mash-counter') as HTMLDivElement;
    this.timerEl = this.scareEl.querySelector('#mash-timer') as HTMLDivElement;

    this.gameOverEl = document.createElement('div');
    this.gameOverEl.className = 'gameover-overlay hidden';
    this.gameOverEl.innerHTML = `
      <div class="gameover-card">
        <p class="gameover-kicker">WING B // SIGNAL LOST</p>
        <h1 class="gameover-title">CONSUMED BY THE UNMARKED</h1>
        <p class="gameover-reason" id="gameover-reason">Your composure shattered in the dark.</p>
        <div class="gameover-actions">
          <button class="action-btn primary-btn" id="btn-gameover-retry">Retry Checkpoint</button>
          <button class="action-btn" id="btn-gameover-title">Title Menu</button>
        </div>
      </div>
    `;
    root.appendChild(this.gameOverEl);
    this.reasonEl = this.gameOverEl.querySelector('#gameover-reason') as HTMLParagraphElement;

    this.gameOverEl.querySelector('#btn-gameover-retry')?.addEventListener('click', () => {
      const cb = this.onRetryCb;
      this.hideGameOver();
      cb?.();
    });
    this.gameOverEl.querySelector('#btn-gameover-title')?.addEventListener('click', () => {
      const cb = this.onTitleCb;
      this.hideGameOver();
      cb?.();
    });
  }

  public isOpen(): boolean {
    return this.activeScare || this.activeGameOver;
  }

  public triggerMashSequence(onStart?: () => void): Promise<boolean> {
    if (this.activeScare) return Promise.resolve(true);
    this.activeScare = true;
    this.scareEl.classList.remove('hidden');
    onStart?.();

    const targetPresses = 12;
    const durationMs = 5000;
    const circumference = 2 * Math.PI * 50;
    this.ringFillEl.style.strokeDasharray = `${circumference}`;
    this.ringFillEl.style.strokeDashoffset = `${circumference}`;

    let presses = 0;
    let frameIdx = 0;
    const startAt = performance.now();

    this.frameTimer = window.setInterval(() => {
      frameIdx = 1 - frameIdx;
      this.frameEl.src =
        frameIdx === 0 ? '/assets/ui/curse_jumpscare_1.jpg' : '/assets/ui/curse_jumpscare_2.jpg';
    }, 75);

    return new Promise<boolean>((resolve) => {
      let finished = false;
      const cleanup = (escaped: boolean) => {
        if (finished) return;
        finished = true;
        this.activeScare = false;
        this.scareEl.classList.add('hidden');
        if (this.frameTimer !== null) {
          window.clearInterval(this.frameTimer);
          this.frameTimer = null;
        }
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        window.removeEventListener('mousedown', onMouse, true);
        window.removeEventListener('keydown', onKey, true);
        resolve(escaped);
      };

      const registerHit = () => {
        if (finished) return;
        presses += 1;
        const pct = Math.min(1, presses / targetPresses);
        this.ringFillEl.style.strokeDashoffset = `${circumference * (1 - pct)}`;
        this.counterEl.textContent = `${presses}/${targetPresses}`;
        if (presses >= targetPresses) {
          cleanup(true);
        }
      };

      const onMouse = (e: MouseEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        registerHit();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.code === 'KeyE' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          registerHit();
        }
      };

      window.addEventListener('mousedown', onMouse, true);
      window.addEventListener('keydown', onKey, true);

      const tick = (now: number) => {
        if (finished) return;
        const left = Math.max(0, durationMs - (now - startAt));
        this.timerEl.textContent = `${(left / 1000).toFixed(1)}s`;
        if (left <= 0) {
          cleanup(false);
          return;
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  public showGameOver(reason: string, onRetry: () => void, onTitle: () => void): void {
    this.activeGameOver = true;
    this.reasonEl.textContent = reason;
    this.onRetryCb = onRetry;
    this.onTitleCb = onTitle;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.gameOverEl.classList.remove('hidden');
  }

  public hideGameOver(): void {
    this.activeGameOver = false;
    this.gameOverEl.classList.add('hidden');
    this.onRetryCb = null;
    this.onTitleCb = null;
  }
}
