import { HandItemId, InventoryState } from '../engine/CharacterController';

interface WheelSlice {
  id: HandItemId;
  label: string;
  iconUrl: string;
  isSvg?: boolean;
  angleDeg: number;
}

const SLICES: WheelSlice[] = [
  { id: 'none', label: 'Empty Hands', iconUrl: '/assets/ui/icon_hands.jpg', angleDeg: -90 },
  { id: 'flashlight', label: 'Flashlight', iconUrl: '/assets/ui/icon_torch.jpg', angleDeg: -30 },
  { id: 'radio', label: 'Radio', iconUrl: '/assets/ui/icon_radio.png', angleDeg: 30 },
  { id: 'fork', label: 'Resonance Fork', iconUrl: '/assets/ui/icon_fork.png', angleDeg: 90 },
  { id: 'bindingPaper', label: 'Binding Paper', iconUrl: '/assets/ui/icon_binding_paper.png', angleDeg: 150 },
  { id: 'crimsonSeal', label: 'Crimson Seal', iconUrl: '/assets/textures/crimson_seal.jpg', angleDeg: 210 },
];

export class RadialWheel {
  private el: HTMLDivElement;
  private slicesEl: Map<HandItemId, HTMLDivElement> = new Map();
  private centerLabelEl: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private toastTimer: number | null = null;
  private openState = false;
  private hovered: HandItemId = 'none';
  private virtualX = 0;
  private virtualY = 0;
  private inventory: InventoryState = {
    flashlight: false,
    radio: false,
    fork: false,
    key203: false,
    bindingPaper: false,
    crimsonSeal: false,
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
      const r = 114;
      const x = 150 + Math.cos(rad) * r;
      const y = 150 + Math.sin(rad) * r;

      const node = document.createElement('div');
      node.className = 'radial-slice';
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      const cls = s.isSvg ? 'slice-img slice-svg' : 'slice-img';
      node.innerHTML = `<img class="${cls}" src="${s.iconUrl}" alt="${s.label}" /><span class="slice-label">${s.label}</span>`;
      ring.appendChild(node);
      this.slicesEl.set(s.id, node);
    }

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'equipped-toast hidden';
    root.appendChild(this.el);
    root.appendChild(this.toastEl);

    window.addEventListener('mousemove', (e) => {
      if (!this.openState) return;
      if (document.pointerLockElement) {
        this.virtualX = Math.max(-140, Math.min(140, this.virtualX + e.movementX));
        this.virtualY = Math.max(-140, Math.min(140, this.virtualY + e.movementY));
      } else {
        this.virtualX = e.clientX - window.innerWidth * 0.5;
        this.virtualY = e.clientY - window.innerHeight * 0.5;
      }

      if (Math.hypot(this.virtualX, this.virtualY) < 24) {
        this.setHovered('none');
        return;
      }

      const deg = (Math.atan2(this.virtualY, this.virtualX) * 180) / Math.PI;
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
    this.virtualX = 0;
    this.virtualY = 0;
    this.el.classList.remove('hidden');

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
    const chosen = this.isAvailable(this.hovered) ? this.hovered : 'none';
    const slice = SLICES.find((s) => s.id === chosen);
    this.showEquippedToast(slice ? slice.label : 'Empty Hands');
    return chosen;
  }

  private showEquippedToast(label: string): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = `EQUIPPED: ${label.toUpperCase()}`;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimer = null;
    }, 1800);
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
