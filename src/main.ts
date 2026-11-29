import * as THREE from 'three';
import './ui/menu.css';
import { CollisionWorld } from './engine/Collision';
import { LoadedSchoolEnvironment, SceneLoader } from './engine/SceneLoader';
import { SettingsStore } from './systems/SettingsStore';
import { MenuController } from './ui/MenuController';

class GameBootstrapPhase1 {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private settings = new SettingsStore();
  private collision = new CollisionWorld();
  private loader = new SceneLoader();
  private env: LoadedSchoolEnvironment | null = null;
  private menu: MenuController;

  private clock = new THREE.Clock();
  private previewHudEl: HTMLDivElement;
  private promptEl: HTMLSpanElement;
  private playerPos = new THREE.Vector3(0.4, 0, 12.2);
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private inGame = false;
  private slamIndex = 0;

  public constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06080c);
    this.scene.fog = new THREE.FogExp2(0x080c14, 0.095);

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.08,
      70
    );

    const hudRoot = document.getElementById('hud-root') ?? document.body;
    this.previewHudEl = document.createElement('div');
    this.previewHudEl.className = 'preview-hud hidden';
    this.previewHudEl.innerHTML = `
      <div class="unseen-panel preview-chip" id="phase1-status">PHASE 1 SCHOOL CORRIDOR // WASD MOVE • CLICK LOOK • [E] DOOR • [L] SLAM LOCKER • [ESC] MENU</div>
      <div class="unseen-panel preview-chip" id="phase1-prompt">READY</div>
    `;
    hudRoot.appendChild(this.previewHudEl);
    this.promptEl = this.previewHudEl.querySelector('#phase1-prompt') as HTMLSpanElement;

    this.menu = new MenuController(
      this.settings,
      () => this.enterCorridor(),
      () => {
        this.inGame = false;
        this.previewHudEl.classList.add('hidden');
      },
      () => {
        // Closed pause Settings cleanly
      }
    );

    this.setupLighting();
    this.applyPixelScale();
    this.settings.subscribe(() => this.applyPixelScale());

    window.addEventListener('resize', () => this.applyPixelScale());
    this.bindControls(canvas);
    void this.initScene();
    this.animate();
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0x55647a, 0.55);
    this.scene.add(ambient);

    const flashlight = new THREE.SpotLight(0xfff0d4, 4.4, 20, Math.PI * 0.24, 0.65, 1.2);
    flashlight.position.set(0.18, -0.1, 0);
    flashlight.target.position.set(0, -0.2, -5);
    this.camera.add(flashlight);
    this.camera.add(flashlight.target);
    this.scene.add(this.camera);
  }

  private applyPixelScale(): void {
    const scale = this.settings.getRenderScaleMultiplier();
    const w = Math.max(240, Math.floor(window.innerWidth * scale));
    const h = Math.max(160, Math.floor(window.innerHeight * scale));
    this.renderer.setPixelRatio(scale >= 1 ? Math.min(window.devicePixelRatio, 2) : 1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  private async initScene(): Promise<void> {
    this.env = await this.loader.loadSchool(this.scene, this.collision);
    this.promptEl.textContent = `DOORS BOUND: ${this.env.doors.length} | LOCKERS: ${this.env.lockers.length}`;
  }

  private enterCorridor(): void {
    this.inGame = true;
    this.previewHudEl.classList.remove('hidden');
  }

  private bindControls(canvas: HTMLCanvasElement): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Escape' && this.inGame) {
        if (this.menu.isModalOpen()) {
          this.menu.closeModal();
        } else {
          if (document.pointerLockElement === canvas) document.exitPointerLock();
          this.menu.openSettings();
        }
      }
      if (!this.inGame || this.menu.isModalOpen()) return;
      if (e.code === 'KeyE') {
        this.toggleNearestDoor();
      } else if (e.code === 'KeyL') {
        this.testSlamLocker();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    canvas.addEventListener('click', () => {
      if (this.inGame && !this.menu.isModalOpen() && !this.menu.isTitleVisible()) {
        canvas.requestPointerLock?.();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.inGame || this.menu.isModalOpen() || document.pointerLockElement !== canvas) return;
      const sens = 0.0022 * this.settings.get().sensitivity;
      this.yaw -= e.movementX * sens;
      this.pitch = Math.max(-0.85, Math.min(0.85, this.pitch - e.movementY * sens));
    });
  }

  private toggleNearestDoor(): void {
    if (!this.env) return;
    let best = null as typeof this.env.doors[number] | null;
    let bestDist = 2.6;
    for (const d of this.env.doors) {
      const dist = Math.hypot(d.position.x - this.playerPos.x, d.position.z - this.playerPos.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    if (best) {
      best.toggle();
      this.promptEl.textContent = `${best.id} -> ${best.isOpen ? 'OPEN' : 'CLOSED'}`;
    }
  }

  private testSlamLocker(): void {
    if (!this.env || this.env.lockers.length === 0) return;
    const locker = this.env.lockers[this.slamIndex % this.env.lockers.length];
    this.slamIndex++;
    locker.slam();
    this.promptEl.textContent = `LOCKER ANIM TRIGGERED: ${locker.id}`;
  }

  private updateMovement(dt: number): void {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (this.keys.has('KeyW')) move.add(forward);
    if (this.keys.has('KeyS')) move.sub(forward);
    if (this.keys.has('KeyD')) move.add(right);
    if (this.keys.has('KeyA')) move.sub(right);

    if (move.lengthSq() > 0) {
      move.normalize();
      const speed = this.keys.has('ShiftLeft') ? 4.4 : 2.75;
      this.collision.resolveCircleMove(
        this.playerPos,
        this.playerPos.x + move.x * speed * dt,
        this.playerPos.z + move.z * speed * dt,
        0.34
      );
    }

    this.camera.position.set(this.playerPos.x, 1.56, this.playerPos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    if (this.env) {
      this.env.mixer.update(dt);
      for (const lm of this.env.lockerMixers) {
        lm.update(dt);
      }
    }

    if (this.inGame && !this.menu.isTitleVisible()) {
      if (!this.menu.isModalOpen()) {
        this.updateMovement(dt);
      }
    } else {
      // Atmospheric security-cam drift down Hallway_Lobby behind Title screen
      this.camera.position.set(
        Math.sin(elapsed * 0.22) * 0.6,
        1.7,
        9.5 + Math.cos(elapsed * 0.14) * 2.2
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = Math.sin(elapsed * 0.16) * 0.15;
      this.camera.rotation.x = -0.04;
    }

    this.renderer.render(this.scene, this.camera);
  };
}

new GameBootstrapPhase1();
