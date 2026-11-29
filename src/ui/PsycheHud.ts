import rough from 'roughjs';
import { annotate } from 'rough-notation';
import { CharacterId } from '../types/game';

type RoughAnnotationHandle = ReturnType<typeof annotate>;

export class PsycheHud {
  private container: HTMLDivElement;
  private portraitEl: HTMLImageElement;
  private fractureSvg: SVGSVGElement;
  private whoEl: HTMLElement;
  private stateEl: HTMLElement;
  private inkBarSvg: SVGSVGElement;
  private objPrevEl: HTMLElement;
  private objCurrEl: HTMLElement;
  private whisperEl: HTMLElement;
  private subWrapEl: HTMLElement;
  private subSpeakerEl: HTMLElement;
  private subTextEl: HTMLElement;
  private reticleDotEl: HTMLElement;
  private interactPromptEl: HTMLElement;
  private interactKeyEl: HTMLElement;
  private interactLabelEl: HTMLElement;
  private dominoFeedEl: HTMLElement;
  private waypointEl: HTMLElement;
  private waypointLabelEl: HTMLElement;
  private cinemaTopEl: HTMLElement;
  private cinemaBotEl: HTMLElement;
  private dominoTimers: number[] = [];
  private strikeAnnotation: RoughAnnotationHandle | null = null;
  private currentStress = 0;

  public constructor(root: HTMLElement) {
    this.container = document.createElement('div');
    this.container.className = 'psyche-hud hidden';
    this.container.innerHTML = `
      <div class="psyche-top-row">
        <div class="psyche-objectives">
          <div class="obj-prev" id="hud-obj-prev"></div>
          <div class="obj-curr" id="hud-obj-curr"></div>
          <div class="psyche-whisper" id="hud-whisper"></div>
        </div>
        <div class="psyche-hint" id="hud-action-hint">WASD MOVE • SHIFT RUN • SPACE DODGE • TAB SWITCH • [E] DOOR • [L] LOCKER</div>
      </div>

      <div class="domino-feed hidden" id="hud-domino-feed"></div>
      <div class="hud-waypoint hidden" id="hud-waypoint">
        <span class="waypoint-diamond">◆</span>
        <span class="waypoint-label" id="hud-waypoint-label"></span>
      </div>
      <div class="cinema-bar cinema-bar-top hidden" id="cinema-top"></div>
      <div class="cinema-bar cinema-bar-bot hidden" id="cinema-bot"></div>

      <div class="hud-center-anchor">
        <div class="hud-reticle-dot" id="hud-reticle-dot"></div>
        <div class="hud-interact-prompt hidden" id="hud-interact-prompt">
          <span class="interact-keycap" id="hud-interact-key">E</span>
          <span id="hud-interact-label">to interact</span>
        </div>
      </div>

      <div class="psyche-bottom-row">
        <div class="composure-card">
          <div class="portrait-wrap">
            <img id="hud-portrait" src="/assets/ui/emblem_guy.png" alt="" />
            <svg id="hud-fracture-svg" viewBox="0 0 72 72"></svg>
          </div>
          <div class="composure-meta">
            <span class="composure-who" id="hud-who">GUY</span>
            <span class="composure-state" id="hud-state">Composure: Steady</span>
            <svg id="hud-inkbar-svg" width="164" height="16" viewBox="0 0 164 16"></svg>
          </div>
        </div>

        <div class="psyche-subtitle hidden" id="hud-sub-wrap">
          <span class="sub-speaker" id="hud-sub-speaker">GUY</span>
          <span class="sub-text" id="hud-sub-text"></span>
        </div>

        <div class="psyche-loadout" id="hud-loadout">
          <div class="loadout-partner" id="hud-switch-badge">[TAB] GIRL STANDBY</div>
          <div class="loadout-slots">
            <div class="slot-item" id="slot-radio" title="Portable Radio">
              <img src="/assets/ui/icon_radio.png" alt="Radio" /><span>RADIO</span><em class="slot-count" id="count-radio">0</em>
            </div>
            <div class="slot-item" id="slot-fork" title="Resonance Fork">
              <img src="/assets/ui/icon_fork.png" alt="Fork" /><span>FORK</span><em class="slot-count" id="count-fork">0</em>
            </div>
            <div class="slot-item" id="slot-seal" title="Binding Paper">
              <img src="/assets/ui/icon_binding_paper.png" alt="Paper" /><span>PAPER</span><em class="slot-count" id="count-paper">0</em>
            </div>
            <div class="slot-item" id="slot-crimson-seals" title="Crimson Ritual Seals">
              <img src="/assets/ui/icon_crimson_seal.jpg" alt="Seals" /><span>SEALS</span><em class="slot-count" id="count-seals">0/3</em>
            </div>
          </div>
        </div>
      </div>
    `;
    root.appendChild(this.container);

    this.portraitEl = this.container.querySelector('#hud-portrait') as HTMLImageElement;
    this.fractureSvg = this.container.querySelector('#hud-fracture-svg') as unknown as SVGSVGElement;
    this.whoEl = this.container.querySelector('#hud-who') as HTMLElement;
    this.stateEl = this.container.querySelector('#hud-state') as HTMLElement;
    this.inkBarSvg = this.container.querySelector('#hud-inkbar-svg') as unknown as SVGSVGElement;
    this.objPrevEl = this.container.querySelector('#hud-obj-prev') as HTMLElement;
    this.objCurrEl = this.container.querySelector('#hud-obj-curr') as HTMLElement;
    this.whisperEl = this.container.querySelector('#hud-whisper') as HTMLElement;
    this.subWrapEl = this.container.querySelector('#hud-sub-wrap') as HTMLElement;
    this.subSpeakerEl = this.container.querySelector('#hud-sub-speaker') as HTMLElement;
    this.subTextEl = this.container.querySelector('#hud-sub-text') as HTMLElement;
    this.reticleDotEl = this.container.querySelector('#hud-reticle-dot') as HTMLElement;
    this.interactPromptEl = this.container.querySelector('#hud-interact-prompt') as HTMLElement;
    this.interactKeyEl = this.container.querySelector('#hud-interact-key') as HTMLElement;
    this.interactLabelEl = this.container.querySelector('#hud-interact-label') as HTMLElement;
    this.dominoFeedEl = this.container.querySelector('#hud-domino-feed') as HTMLElement;
    this.waypointEl = this.container.querySelector('#hud-waypoint') as HTMLElement;
    this.waypointLabelEl = this.container.querySelector('#hud-waypoint-label') as HTMLElement;
    this.cinemaTopEl = this.container.querySelector('#cinema-top') as HTMLElement;
    this.cinemaBotEl = this.container.querySelector('#cinema-bot') as HTMLElement;

    this.redrawInkLine(0.08);
  }

  public setWaypoint(xPx: number, yPx: number, label: string, distMeters: number, visible: boolean): void {
    if (!visible) {
      this.waypointEl.classList.add('hidden');
      return;
    }
    this.waypointEl.classList.remove('hidden');
    this.waypointEl.style.left = `${Math.round(xPx)}px`;
    this.waypointEl.style.top = `${Math.round(yPx)}px`;
    this.waypointLabelEl.textContent = `${label} • ${Math.max(1, Math.round(distMeters))}m`;
  }

  public setCinematicBars(active: boolean): void {
    this.cinemaTopEl.classList.toggle('hidden', !active);
    this.cinemaBotEl.classList.toggle('hidden', !active);
  }

  public showDominoCascade(steps: Array<{ icon: string; label: string; tone: 'env' | 'psyche' | 'entity' }>): void {
    for (const id of this.dominoTimers) window.clearTimeout(id);
    this.dominoTimers = [];
    this.dominoFeedEl.innerHTML = `<div class="domino-title">DOMINO PROTOCOL — CASCADE</div>`;
    this.dominoFeedEl.classList.remove('hidden');

    steps.forEach((step, idx) => {
      const t = window.setTimeout(() => {
        const row = document.createElement('div');
        row.className = `domino-step tone-${step.tone}`;
        row.textContent = `${step.icon} ${step.label}`;
        this.dominoFeedEl.appendChild(row);
      }, idx * 420);
      this.dominoTimers.push(t);
    });

    const hideT = window.setTimeout(() => {
      this.dominoFeedEl.classList.add('hidden');
    }, 5800);
    this.dominoTimers.push(hideT);
  }

  public setForkBand(band: 1 | 2, unlockedBand2: boolean): void {
    const label = this.container.querySelector('#slot-fork span');
    if (label) {
      label.textContent = unlockedBand2 ? `FORK [B${band}]` : 'FORK';
    }
  }

  public setInteractPrompt(keyLabel: string | null, actionLabel?: string): void {
    if (!keyLabel || !actionLabel) {
      this.interactPromptEl.classList.add('hidden');
      this.reticleDotEl.classList.remove('active');
      return;
    }
    this.interactKeyEl.textContent = keyLabel;
    this.interactLabelEl.textContent = actionLabel;
    this.interactPromptEl.classList.remove('hidden');
    this.reticleDotEl.classList.add('active');
  }

  public setVisible(visible: boolean): void {
    this.container.classList.toggle('hidden', !visible);
  }

  public setCharacter(who: CharacterId): void {
    this.whoEl.textContent = who.toUpperCase();
    this.portraitEl.src = who === 'guy' ? '/assets/ui/emblem_guy.png' : '/assets/ui/emblem_girl.png';
  }

  public setComposure(composure01: number): void {
    const clamped = Math.max(0, Math.min(1, composure01));
    const stress = 1 - clamped;
    this.currentStress = stress;

    let label = 'Steady';
    let color = '#9eb9cc';
    if (clamped < 0.35) {
      label = 'Fractured';
      color = '#c73a46';
    } else if (clamped < 0.7) {
      label = 'Shaken';
      color = '#cbb89d';
    }
    this.stateEl.textContent = `Composure: ${label}`;
    this.stateEl.style.color = color;
    this.portraitEl.style.filter = stress > 0.55 ? 'saturate(0.55) contrast(1.12)' : 'none';
    this.redrawInkLine(stress);
  }

  private redrawInkLine(stress: number): void {
    const svgNS = 'http://www.w3.org/2000/svg';
    this.inkBarSvg.innerHTML = '';

    const maxW = 160;
    const midY = 8;
    const fill = Math.max(16, Math.round((1 - stress) * maxW));
    const inkColor = stress > 0.65 ? '#c73a46' : '#dfd7c8';

    // 1. Crisp dark flat base track matching design plan Option B
    const track = document.createElementNS(svgNS, 'rect');
    track.setAttribute('x', '0');
    track.setAttribute('y', String(midY - 1.5));
    track.setAttribute('width', String(maxW));
    track.setAttribute('height', '3');
    track.setAttribute('fill', 'rgba(255, 255, 255, 0.22)');
    this.inkBarSvg.appendChild(track);

    // 2. Solid core ink fill bar along active composure length
    const core = document.createElementNS(svgNS, 'rect');
    core.setAttribute('x', '0');
    core.setAttribute('y', String(midY - 1.2));
    core.setAttribute('width', String(fill));
    core.setAttribute('height', '2.4');
    core.setAttribute('fill', inkColor);
    this.inkBarSvg.appendChild(core);

    // Deterministic hash for irregular sharp scratch spikes (never smooth sine waves)
    const hash01 = (n: number): number => {
      const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
      return s - Math.floor(s);
    };

    // 3. Sharp angular primary + secondary jagged ink needle scratches (miter joins)
    const buildScratch = (seedOffset: number, strokeW: number, opacity: number, ampScale: number) => {
      const points: string[] = [];
      let x = 0;
      let idx = 0;
      const baseAmp = (2.1 + stress * 2.5) * ampScale;
      while (x <= fill) {
        const sign = idx % 2 === 0 ? -1 : 1;
        const jitterAmp = (0.35 + hash01(idx + seedOffset) * 0.85) * baseAmp;
        const y = midY + sign * jitterAmp;
        points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        x += 1.6 + hash01(idx * 3 + seedOffset) * 2.1;
        idx++;
      }
      const poly = document.createElementNS(svgNS, 'polyline');
      poly.setAttribute('points', points.join(' '));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', inkColor);
      poly.setAttribute('stroke-width', String(strokeW));
      poly.setAttribute('stroke-linejoin', 'miter');
      poly.setAttribute('stroke-linecap', 'butt');
      poly.setAttribute('opacity', String(opacity));
      this.inkBarSvg.appendChild(poly);
    };

    buildScratch(17, 1.35, 0.96, 1.0);
    buildScratch(91, 0.95, 0.72, 1.28);

    // Subtle hairline portrait fracture when composure is critically low
    this.fractureSvg.innerHTML = '';
    if (stress > 0.55) {
      const fRc = rough.svg(this.fractureSvg);
      this.fractureSvg.appendChild(
        fRc.linearPath(
          [
            [12, 10],
            [40, 34],
            [28, 52],
            [58, 62],
          ],
          { stroke: '#b93440', strokeWidth: 1.7, roughness: 1.5 }
        )
      );
    }
  }

  public setObjective(nextText: string, whisperQuote?: string): void {
    const prev = this.objCurrEl.textContent?.trim() ?? '';
    if (prev && prev !== nextText) {
      this.strikeAnnotation?.remove();
      this.objPrevEl.textContent = prev;
      this.strikeAnnotation = annotate(this.objPrevEl, {
        type: 'strike-through',
        color: '#a32934',
        strokeWidth: 2,
        animationDuration: 420,
      });
      this.strikeAnnotation.show();
    }
    this.objCurrEl.textContent = nextText;
    if (whisperQuote !== undefined) {
      const clean = whisperQuote.replace(/^"+|"+$/g, '');
      this.whisperEl.textContent = clean ? `"${clean}"` : '';
    }
  }

  public setActionHint(text: string): void {
    const hint = this.container.querySelector('#hud-action-hint') as HTMLElement | null;
    if (hint) hint.textContent = text;
  }

  public showSubtitle(speaker: string, text: string, visible: boolean): void {
    if (!visible || !text) {
      this.subWrapEl.classList.add('hidden');
      return;
    }
    this.subWrapEl.classList.remove('hidden');
    this.subSpeakerEl.textContent = speaker;
    this.subSpeakerEl.style.color =
      speaker === 'GUY' ? '#9eb9cc' : speaker === 'GIRL' ? '#dedad2' : '#c73a46';
    this.subTextEl.textContent = `"${text.replace(/^"+|"+$/g, '')}"`;
  }

  public getStress(): number {
    return this.currentStress;
  }

  public setInventory(
    inv: { radio: boolean; fork: boolean; bindingPaper: boolean; crimsonSeal?: boolean },
    paperCount?: number
  ): void {
    const r = this.container.querySelector('#slot-radio');
    const f = this.container.querySelector('#slot-fork');
    const s = this.container.querySelector('#slot-seal');
    r?.classList.toggle('acquired', inv.radio);
    f?.classList.toggle('acquired', inv.fork);
    s?.classList.toggle('acquired', inv.bindingPaper);
    const cr = this.container.querySelector('#count-radio');
    const cf = this.container.querySelector('#count-fork');
    const cp = this.container.querySelector('#count-paper');
    if (cr) cr.textContent = inv.radio ? '1' : '0';
    if (cf) cf.textContent = inv.fork ? '1' : '0';
    if (cp) cp.textContent = String(paperCount ?? (inv.bindingPaper ? 1 : 0));
  }

  public setSealProgress(broken: number, total = 3): void {
    const slot = this.container.querySelector('#slot-crimson-seals');
    const cnt = this.container.querySelector('#count-seals');
    slot?.classList.toggle('acquired', broken > 0);
    if (cnt) cnt.textContent = `${broken}/${total}`;
  }

  public setSwitchStatus(active: CharacterId, cooldownSec: number, unlocked = true): void {
    const badge = this.container.querySelector('#hud-switch-badge') as HTMLElement | null;
    if (!badge) return;
    if (!unlocked) {
      badge.textContent = '[TAB] SOLO VIEW';
      badge.classList.remove('cooling');
      return;
    }
    const other = active === 'guy' ? 'GIRL' : 'GUY';
    badge.textContent =
      cooldownSec > 0.05
        ? `[TAB] ${cooldownSec.toFixed(1)}S`
        : `[TAB] SWITCH → ${other}`;
    badge.classList.toggle('cooling', cooldownSec > 0.05);
  }
}
