import { HandItemId, InventoryState } from '../engine/CharacterController';

interface WheelSlice {
  id: HandItemId;
  label: string;
  icon: string;
  angleDeg: number; // -90 top, etc.
}

const SLICES: WheelSlice[] = [
  { id: 'none', label: 'Empty Hands', icon: '✊', angleDeg: -90 },
  { id: 'flashlight', label: 'Flashlight', icon: '🔦', angleDeg: -18 },
  { id: 'radio', label: 'Radio', icon: '📻', angleDeg: 54 },
  { id: 'fork', label: 'Resonance Fork', icon: '🔱', angleDeg: 126 },
  { id: 'bindingPaper', label: 'Binding Paper', icon: '📜', angleDeg: 198 },
];

export class RadialWheel {
  private el: HTMLDivElement;
  private slicesEl: Map<HandItemId, HTMLDivElement> = new Map();
  private centerLabelEl: HTMLDivElement;
  private openState = false;
  private hovered: HandItemId = 'none';
  private inventory: InventoryState = {
    flashlight: false,
    radio: false,
    fork: false,
    key203: false,
    bindingPaper: false,
  };

  public constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'radial-wheel-overlay hidden';
    this.el.innerHTML = `
      <div class="radial-wheel-ring">
        <div class="radial-center" id="radial-center">EMPTY HANDS</div>
      </div>
    `;
    const ring = this.el.querySelector('.radial-wheel-ring') as HTMLDivElement;
    this.centerLabelEl = this.el.querySelector('#radial-center') as HTMLDivElement;

    for (const s of SLICES) {
      const rad = (s.angleDeg * Math.PI) / 180;
      const r = 112;
      const x = 150 + Math.cos(rad) * r;
      const y = 150 + Math.sin(rad) * r;

      const node = document.createElement('div');
      node.className = 'radial-slice';
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      node.innerHTML = `<span class="slice-icon">${s.icon}</span><span class="slice-label">${s.label}</span>`;
      ring.appendChild(node);
      this.slicesEl.set(s.id, node);
    }

    root.appendChild(this.el);

    window.addEventListener('mousemove', (e) => {
      if (!this.openState) return;
      const cx = window.innerWidth * 0.5;
      const cy = window.innerHeight * 0.5;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      if (Math.hypot(dx, dy) < 26) {
        this.setHovered('none');
        return;
      }
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      let best: HandItemId = 'none';
      let bestDiff = 999;
      for (const s of SLICES) {
        if (!this.isAvailable(s.id)) continue;
        let diff = Math.abs(deg - s.angleDeg);
        if (diff > 180) diff = 360 - diff;
        if (diff < bestDiff) {
          bestDiff = diff;
          best = s.id;
        }
      }
      this.setHovered(best);
    });
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public open(inv: InventoryState, current: HandItemId): void {
    this.inventory = { ...inv };
    this.openState = true;
    this.el.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();

    for (const s of SLICES) {
      const node = this.slicesEl.get(s.id);
      if (node) {
        node.classList.toggle('locked', !this.isAvailable(s.id));
      }
    }
    this.setHovered(this.isAvailable(current) ? current : 'none');
  }

  public closeAndConfirm(): HandItemId {
    this.openState = false;
    this.el.classList.add('hidden');
    return this.isAvailable(this.hovered) ? this.hovered : 'none';
  }

  private isAvailable(id: HandItemId): boolean {
    if (id === 'none') return true;
    return Boolean(this.inventory[id]);
  }

  private setHovered(id: HandItemId): void {
    this.hovered = id;
    for (const [k, node] of this.slicesEl.entries()) {
      node.classList.toggle('active', k === id);
    }
    const found = SLICES.find((s) => s.id === id);
    this.centerLabelEl.textContent = found ? found.label.toUpperCase() : 'EMPTY HANDS';
  }
}
