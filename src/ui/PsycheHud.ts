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
        <div class="psyche-hint" id="hud-action-hint">WASD MOVE • CLICK LOOK • [E] DOOR • [L] LOCKER • [ESC] MENU</div>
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

    this.redrawInkLine(0.08);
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
    this.inkBarSvg.innerHTML = '';
    const rc = rough.svg(this.inkBarSvg);
    const maxW = 158;
    const fill = Math.max(12, Math.round((1 - stress) * maxW));

    // Base track groove (matches visual plan board Option B)
    this.inkBarSvg.appendChild(
      rc.line(2, 8, maxW, 8, {
        stroke: 'rgba(255,255,255,0.18)',
        strokeWidth: 4,
        roughness: 0.4,
      })
    );

    // Build authentic jagged hand-scribbled zigzag points along the active length
    const pts: Array<[number, number]> = [];
    const step = 4;
    const amp = 1.6 + stress * 1.4;
    for (let x = 2; x <= fill; x += step) {
      const zig = Math.sin(x * 0.45) * amp;
      pts.push([x, 8 + zig]);
    }
    if (pts.length >= 2) {
      this.inkBarSvg.appendChild(
        rc.linearPath(pts, {
          stroke: stress > 0.65 ? '#b93440' : '#dad4c8',
          strokeWidth: 2.8,
          roughness: 0.9,
          bowing: 0.4,
        })
      );
    }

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
}
