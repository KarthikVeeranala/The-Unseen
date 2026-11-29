import * as THREE from 'three';
import './ui/menu.css';
import { CollisionWorld } from './engine/Collision';
import { PostFX } from './engine/PostFX';
import { LoadedSchoolEnvironment, SceneLoader } from './engine/SceneLoader';
import { TitleDiorama } from './scenes/TitleDiorama';
import { SettingsStore } from './systems/SettingsStore';
import { MenuController } from './ui/MenuController';
import { PsycheHud } from './ui/PsycheHud';

class GameBootstrapPhase1 {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private postFx: PostFX;
  private settings = new SettingsStore();
  private collision = new CollisionWorld();
  private loader = new SceneLoader();
  private env: LoadedSchoolEnvironment | null = null;
  private titleDiorama: TitleDiorama;
  private psycheHud: PsycheHud;
  private menu: MenuController;

  private clock = new THREE.Clock();
  private playerPos = new THREE.Vector3(0.4, 0, 12.2);
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private inGame = false;
  private slamIndex = 0;

  public constructor() {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050609);
    this.scene.fog = new THREE.FogExp2(0x07090e, 0.088);

    this.camera = new THREE.PerspectiveCamera(
      56,
      window.innerWidth / window.innerHeight,
      0.08,
      70
    );

    this.postFx = new PostFX(this.renderer, this.scene, this.camera);
    this.titleDiorama = new TitleDiorama(this.scene);

    const hudRoot = document.getElementById('hud-root') ?? document.body;
    this.psycheHud = new PsycheHud(hudRoot);

    this.menu = new MenuController(
      this.settings,
      () => this.enterCorridor(),
      () => this.returnToTitle(),
      () => {
        // Resumed from Pause Settings cleanly
      }
    );

    this.setupLighting();
    this.applyGraphicsSettings();
    this.settings.subscribe(() => this.applyGraphicsSettings());

    window.addEventListener('resize', () => this.applyGraphicsSettings());
    this.bindControls(canvas);
    void this.initScene();
    this.animate();
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0x4f5d72, 0.45);
    this.scene.add(ambient);

    const flashlight = new THREE.SpotLight(0xfff0d4, 4.4, 20, Math.PI * 0.24, 0.65, 1.2);
    flashlight.position.set(0.18, -0.1, 0);
    flashlight.target.position.set(0, -0.2, -5);
    this.camera.add(flashlight);
    this.camera.add(flashlight.target);
    this.scene.add(this.camera);
  }

  private applyGraphicsSettings(): void {
    const s = this.settings.get();
    this.renderer.setPixelRatio(this.settings.getPixelRatioCap(s.quality));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.postFx.setSize(window.innerWidth, window.innerHeight);
    this.postFx.setFilmGrain(s.filmGrain);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  private async initScene(): Promise<void> {
    this.env = await this.loader.loadSchool(this.scene, this.collision);
    this.psycheHud.setObjective(
      'Investigate the locked corridor',
      'someone erased row three from the register'
    );
  }

  private enterCorridor(): void {
    this.inGame = true;
    this.titleDiorama.setActive(false);
    this.camera.fov = 62;
    this.camera.up.set(0, 1, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.camera.rotation.set(0, 0, 0, 'YXZ');
    this.camera.updateProjectionMatrix();
    this.psycheHud.setVisible(true);
    this.psycheHud.setCharacter('guy');
    this.psycheHud.setComposure(0.92);
  }

  private returnToTitle(): void {
    this.inGame = false;
    this.psycheHud.setVisible(false);
    this.titleDiorama.setActive(true);
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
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
      this.psycheHud.setActionHint(
        `${best.id} -> ${best.isOpen ? 'OPEN' : 'CLOSED'} • WASD • [E] DOOR • [L] LOCKER`
      );
    }
  }

  private testSlamLocker(): void {
    if (!this.env || this.env.lockers.length === 0) return;
    const locker = this.env.lockers[this.slamIndex % this.env.lockers.length];
    this.slamIndex++;
    locker.slam();
    this.psycheHud.setObjective('Check the west hallway lockers', "that noise wasn't the wind");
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
    this.camera.rotation.z = 0;
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    if (this.env) {
      this.env.mixer.update(dt);
      this.env.atmosphere.update(elapsed);
      for (const lm of this.env.lockerMixers) {
        lm.update(dt);
      }
      if (this.env.flashlightBeacon) {
        const showBeacon = this.inGame && !this.menu.isTitleVisible() && Boolean(this.env.flashlight?.visible);
        this.env.flashlightBeacon.visible = showBeacon;
        if (showBeacon) {
          const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
          const ring = this.env.flashlightBeacon.getObjectByName('beacon_ring') as THREE.Mesh | undefined;
          if (ring) {
            const s = 0.96 + pulse * 0.08;
            ring.scale.set(s, s, 1);
            (ring.material as THREE.MeshBasicMaterial).opacity = 0.28 + pulse * 0.24;
          }
          const pin = this.env.flashlightBeacon.getObjectByName('beacon_pin');
          if (pin) {
            pin.rotation.y += dt * 1.6;
            pin.position.y = 1.05 + Math.sin(elapsed * 2.8) * 0.025;
          }
        }
      }
    }

    if (this.inGame && !this.menu.isTitleVisible()) {
      if (!this.menu.isModalOpen()) {
        this.updateMovement(dt);
      }
      this.postFx.setFearStress(this.psycheHud.getStress(), elapsed);
    } else {
      this.titleDiorama.update(dt, elapsed, this.camera);
      this.postFx.setFearStress(0.22, elapsed);
    }

    this.postFx.render(dt);
  };
}

new GameBootstrapPhase1();
