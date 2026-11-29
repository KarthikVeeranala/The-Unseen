import * as THREE from 'three';
import './ui/menu.css';
import { CharacterController } from './engine/CharacterController';
import { CollisionWorld } from './engine/Collision';
import { PostFX } from './engine/PostFX';
import { LoadedSchoolEnvironment, SceneLoader } from './engine/SceneLoader';
import { TitleDiorama } from './scenes/TitleDiorama';
import { CompanionAI } from './systems/CompanionAI';
import { SettingsStore } from './systems/SettingsStore';
import { MenuController } from './ui/MenuController';
import { PsycheHud } from './ui/PsycheHud';

class GameMain {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private postFx: PostFX;
  private settings = new SettingsStore();
  private collision = new CollisionWorld();
  private loader = new SceneLoader();
  private characters = new CharacterController();
  private companion = new CompanionAI();
  private env: LoadedSchoolEnvironment | null = null;
  private titleDiorama: TitleDiorama;
  private psycheHud: PsycheHud;
  private menu: MenuController;

  private clock = new THREE.Clock();
  private yaw = 0;
  private pitch = -0.06;
  private keys = new Set<string>();
  private inGame = false;
  private slamIndex = 0;
  private switchCooldown = 0;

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
    const ambient = new THREE.AmbientLight(0x4f5d72, 0.48);
    this.scene.add(ambient);

    // Subtle rim fill on OTS camera so the active character silhouette reads clearly in dark hallways
    const shoulderFill = new THREE.PointLight(0x8899b5, 0.55, 3.2, 2.0);
    shoulderFill.position.set(-0.25, 0.35, -0.35);
    this.camera.add(shoulderFill);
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
    await this.characters.loadBoth(this.scene);
    this.characters.setVisible(this.inGame);

    this.psycheHud.setObjective(
      'Investigate the locked corridor',
      'someone erased row three from the register'
    );
    const active = this.characters.getActive();
    if (active) {
      this.psycheHud.setInventory(active.inventory);
      this.psycheHud.setSwitchStatus(active.id, 0);
    }
  }

  private enterCorridor(): void {
    this.inGame = true;
    this.titleDiorama.setActive(false);
    this.characters.setVisible(true);
    this.camera.fov = 60;
    this.camera.up.set(0, 1, 0);
    this.yaw = 0;
    this.pitch = -0.06;
    this.characters.snapCameraBehindActive(this.camera, this.yaw, this.pitch);
    this.camera.updateProjectionMatrix();

    const active = this.characters.getActive();
    this.psycheHud.setVisible(true);
    if (active) {
      this.psycheHud.setCharacter(active.id);
      this.psycheHud.setComposure(active.composure);
      this.psycheHud.setInventory(active.inventory);
      this.psycheHud.setSwitchStatus(active.id, 0);
    }
  }

  private returnToTitle(): void {
    this.inGame = false;
    this.psycheHud.setVisible(false);
    this.characters.setVisible(false);
    this.titleDiorama.setActive(true);
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
  }

  private bindControls(canvas: HTMLCanvasElement): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' && this.inGame) {
        e.preventDefault();
        if (!this.menu.isModalOpen()) {
          this.handleCharacterSwitch();
        }
        return;
      }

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
        this.handleInteract();
      } else if (e.code === 'KeyL') {
        this.testSlamLocker();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.characters.triggerDodge(this.keys, this.yaw);
      } else if (e.code === 'KeyF') {
        const active = this.characters.getActive();
        if (active) active.flashlightEnabled = !active.flashlightEnabled;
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
      this.pitch = Math.max(-0.68, Math.min(0.68, this.pitch - e.movementY * sens));
    });
  }

  private handleCharacterSwitch(): void {
    if (this.switchCooldown > 0) return;
    const prev = this.characters.getActive();
    if (prev) prev.yaw = this.yaw;

    const nextId = this.characters.switchCharacter(this.camera, this.yaw, this.pitch);
    const next = this.characters.getActive();
    if (next) {
      this.yaw = next.yaw;
      this.psycheHud.setCharacter(nextId);
      this.psycheHud.setComposure(next.composure);
      this.psycheHud.setInventory(next.inventory);
    }
    this.companion.resetLook();
    this.companion.notifyDialogueBeat(0.3);
    this.switchCooldown = 2.5;
    this.psycheHud.setSwitchStatus(nextId, this.switchCooldown);
  }

  private handleInteract(): void {
    const active = this.characters.getActive();
    if (!this.env || !active) return;

    // 1. Check nearby Room_101 Flashlight prop pickup
    if (this.env.flashlight && this.env.flashlight.visible) {
      const fPos = this.env.flashlight.position;
      if (Math.hypot(fPos.x - active.position.x, fPos.z - active.position.z) < 2.2) {
        this.env.flashlight.visible = false;
        active.inventory.flashlight = true;
        active.flashlightEnabled = true;
        this.characters.playOneShot(active, 'Interact', 0.9);
        this.psycheHud.setObjective(
          'Return to Hallway_Lobby with the flashlight',
          'the air feels heavier near the chalkboard'
        );
        return;
      }
    }

    // 2. Check nearest Door
    let best = null as typeof this.env.doors[number] | null;
    let bestDist = 3.0;
    for (const d of this.env.doors) {
      const dist = Math.hypot(d.position.x - active.position.x, d.position.z - active.position.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    if (best) {
      this.characters.playOneShot(active, 'Interact', 0.6);
      best.toggle();
      this.psycheHud.setActionHint(
        `${best.id} -> ${best.isOpen ? 'OPEN' : 'CLOSED'} • WASD • SHIFT • SPACE DODGE • TAB SWITCH`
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
      if (this.switchCooldown > 0) {
        this.switchCooldown = Math.max(0, this.switchCooldown - dt);
        this.psycheHud.setSwitchStatus(this.characters.activeId, this.switchCooldown);
      }

      if (!this.menu.isModalOpen()) {
        this.characters.updateActive(dt, this.keys, this.yaw, this.pitch, this.camera, this.collision);
        this.companion.update(dt, this.characters, this.collision);
      }
      this.postFx.setFearStress(this.psycheHud.getStress(), elapsed);
    } else {
      this.titleDiorama.update(dt, elapsed, this.camera);
      this.postFx.setFearStress(0.22, elapsed);
    }

    this.postFx.render(dt);
  };
}

new GameMain();
