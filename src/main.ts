import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './ui/menu.css';
import { CharacterController } from './engine/CharacterController';
import { CollisionWorld } from './engine/Collision';
import { PerspectiveLayers } from './engine/PerspectiveLayers';
import { PostFX } from './engine/PostFX';
import { LoadedSchoolEnvironment, SceneLoader } from './engine/SceneLoader';
import { FirstContactDirector } from './scenes/FirstContactDirector';
import { TitleDiorama } from './scenes/TitleDiorama';
import { AudioManager } from './systems/AudioManager';
import { BarkManager } from './systems/BarkManager';
import { CompanionAI } from './systems/CompanionAI';
import { RadioSystem } from './systems/RadioSystem';
import { SettingsStore } from './systems/SettingsStore';
import { MenuController } from './ui/MenuController';
import { PsycheHud } from './ui/PsycheHud';
import { RadialWheel } from './ui/RadialWheel';
import { StoryModals } from './ui/StoryModals';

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
  private perspectives: PerspectiveLayers;
  private psycheHud: PsycheHud;
  private audio: AudioManager;
  private barks: BarkManager;
  private storyModals: StoryModals;
  private radialWheel: RadialWheel;
  private radio = new RadioSystem();
  private director: FirstContactDirector;
  private menu: MenuController;

  private clock = new THREE.Clock();
  private yaw = 0;
  private pitch = -0.05;
  private keys = new Set<string>();
  private inGame = false;
  private slamIndex = 0;
  private switchCooldown = 0;
  private stepTimer = 0;
  private assetsReady = false;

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
    this.perspectives = new PerspectiveLayers(this.scene);

    const hudRoot = document.getElementById('hud-root') ?? document.body;
    this.psycheHud = new PsycheHud(hudRoot);
    this.audio = new AudioManager(this.settings, this.psycheHud);
    this.barks = new BarkManager(this.audio);
    this.storyModals = new StoryModals(document.body, this.audio);
    this.radialWheel = new RadialWheel(document.body);

    this.director = new FirstContactDirector(
      this.scene,
      this.collision,
      this.characters,
      this.companion,
      this.audio,
      this.radio,
      this.psycheHud,
      this.storyModals,
      this.perspectives,
      () => this.env,
      (y, p) => {
        this.yaw = y;
        this.pitch = p;
      },
      () => this.camera,
      (amt) => this.postFx.triggerJolt(amt),
      () => this.returnToTitle(),
      () => this.settings.get().difficulty
    );

    this.menu = new MenuController(
      this.settings,
      () => this.startGame(false),
      () => this.returnToTitle(),
      () => {
        this.audio.setPaused(false);
        this.director.setPaused(false);
      },
      () => this.audio.playPaperSfx(),
      () => {
        this.audio.setPaused(true);
        this.director.setPaused(true);
      },
      () => this.startGame(true),
      () => this.director.saveCheckpoint()
    );
    this.audio.onUnlockChange = (unlocked) => this.menu.setSoundUnlocked(unlocked);
    this.menu.setSoundUnlocked(this.audio.isUnlocked());

    this.setupLighting();
    this.applyGraphicsSettings();
    this.settings.subscribe(() => this.applyGraphicsSettings());

    window.addEventListener('resize', () => this.applyGraphicsSettings());
    this.bindControls(canvas);
    void this.initScene();
    this.animate();

    // Attempt fullscreen on startup & ensure first gesture enters fullscreen if browser blocks auto-fullscreen
    try {
      Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => {});
    } catch {
      // Ignore browser gesture requirement
    }
    const enterFullscreenOnce = () => {
      if (!document.fullscreenElement) {
        try {
          Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => {});
        } catch {
          // Ignore
        }
      }
    };
    window.addEventListener('pointerdown', enterFullscreenOnce, { once: true, passive: true });
    window.addEventListener('keydown', enterFullscreenOnce, { once: true, passive: true });
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0x4f5d72, 0.45);
    this.scene.add(ambient);

    // Subtle rim fill on OTS camera so protagonist shoulders/head read cleanly in dim rooms
    const shoulderFill = new THREE.PointLight(0x8899b5, 0.52, 3.0, 2.0);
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
    this.menu.setLoadProgress(0.05, 'LOADING SCHOOL ARCHITECTURE...');
    let schoolFraction = 0;
    let charsDone = false;
    const syncProgress = (label: string) => {
      const total = 0.05 + schoolFraction * 0.72 + (charsDone ? 0.18 : 0);
      this.menu.setLoadProgress(total, label);
    };

    try {
      const [schoolRes, , charsRes] = await Promise.allSettled([
        this.loader.loadSchool(this.scene, this.collision, (p, label) => {
          schoolFraction = p;
          syncProgress(label);
        }),
        this.radio.spawnInRoom204(this.scene, new GLTFLoader()),
        this.characters.loadBoth(this.scene).then((actors) => {
          charsDone = true;
          syncProgress('STAGING PROTAGONISTS...');
          return actors;
        }),
      ]);

      if (schoolRes.status === 'fulfilled') {
        this.env = schoolRes.value;
        this.perspectives.snapWallItems(this.env.root);
      } else {
        console.error('School load error:', schoolRes.reason);
      }
      if (charsRes.status === 'rejected') {
        console.error('Character load error:', charsRes.reason);
      }

      if (this.env && this.characters.actors) {
        this.attachHandPropsToActors();
        this.perspectives.attachRealPerspectiveModels(
          this.characters.actors.guy.model,
          this.characters.actors.guy.actions.get('Idle')?.getClip(),
          this.characters.actors.girl.model,
          this.characters.actors.girl.actions.get('Idle')?.getClip()
        );
      }

      this.characters.setVisible(false);
      void this.audio.prefetchCoreGameplay();
      this.assetsReady = Boolean(this.env && this.characters.actors);

      if (this.assetsReady) {
        this.menu.setLoadProgress(1, 'GROUNDS READY');
        if (this.inGame) {
          this.menu.hideLoadingOverlay();
          this.titleDiorama.setActive(false);
          if (this.pendingContinue) {
            void this.director.continueFromSave();
          } else {
            void this.director.beginStory();
          }
        }
      } else {
        this.menu.setLoadProgress(1, 'LOAD FAILED — PLEASE REFRESH');
      }
    } catch (err) {
      console.error('initScene fatal error:', err);
      this.menu.setLoadProgress(1, 'LOAD FAILED — PLEASE REFRESH');
    }
  }

  private pendingContinue = false;

  private startGame(fromSave = false): void {
    void this.audio.ensureUnlocked();
    if (!document.fullscreenElement) {
      try {
        Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => {});
      } catch {
        // Ignore if fullscreen blocked
      }
    }
    this.inGame = true;
    this.pendingContinue = fromSave;
    this.audio.setTitleMode(false);
    this.audio.setPaused(false);
    this.director.setPaused(false);
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();

    if (this.assetsReady) {
      this.menu.hideLoadingOverlay();
      this.titleDiorama.setActive(false);
      if (fromSave) {
        void this.director.continueFromSave();
      } else {
        void this.director.beginStory();
      }
    } else {
      // Keep waiting cleanly behind the atmospheric loader until all assets finish
      this.menu.showLoadingOverlay();
    }
  }

  private returnToTitle(): void {
    this.inGame = false;
    this.audio.setPaused(false);
    this.director.resetToTitle();
    this.audio.stopDaisyLoop();
    this.audio.stopDialStatic();
    this.audio.skipActiveVoice();
    this.storyModals.reset();
    this.audio.setTitleMode(true);
    this.psycheHud.setVisible(false);
    this.psycheHud.setInteractPrompt(null);
    this.characters.setVisible(false);
    this.perspectives.setVisible(false);
    this.titleDiorama.setActive(true);
    this.camera.fov = 56;
    this.camera.updateProjectionMatrix();
  }

  private bindControls(canvas: HTMLCanvasElement): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' && this.inGame) {
        e.preventDefault();
        if (!this.menu.isModalOpen() && !this.storyModals.isOpen()) {
          void this.handleCharacterSwitch();
        }
        return;
      }

      this.keys.add(e.code);
      if (e.code === 'Escape' && this.inGame) {
        if (this.storyModals.isOpen()) return;
        if (this.menu.isModalOpen()) {
          this.menu.closeModal();
        } else {
          if (document.pointerLockElement === canvas) document.exitPointerLock();
          this.menu.openSettings();
        }
      }
      if (!this.inGame || this.menu.isModalOpen()) return;

      if (this.storyModals.isOpen()) return;

      if (e.code === 'KeyE') {
        void this.director.onInteract();
      } else if (e.code === 'Enter') {
        this.audio.skipActiveVoice();
      } else if (e.code === 'KeyR') {
        const active = this.characters.getActive();
        if (active && active.equippedHandItem === 'fork') {
          this.director.onToggleForkBand();
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!this.characters.inputLocked && !this.radialWheel.isOpen()) {
          const dodged = this.characters.triggerDodge(this.keys, this.yaw);
          if (dodged) {
            const active = this.characters.getActive();
            if (active && this.director.curseAI.isActiveThreat()) {
              this.barks.playDodgeBark(active.id);
            }
          }
        }
      } else if (e.code === 'KeyC' && !e.repeat) {
        const active = this.characters.getActive();
        if (active && !this.characters.inputLocked && !this.radialWheel.isOpen()) {
          this.radialWheel.open(active.inventory, active.equippedHandItem);
        }
      }
    });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (!this.inGame || this.menu.isModalOpen() || this.storyModals.isOpen() || this.menu.isTitleVisible()) return;
      if (this.radialWheel.isOpen() || this.characters.inputLocked) return;

      const active = this.characters.getActive();
      if (!active) return;

      if (active.equippedHandItem === 'flashlight' && active.inventory.flashlight) {
        active.flashlightEnabled = !active.flashlightEnabled;
        this.audio.playFlashlightClick();
      } else if (active.equippedHandItem === 'radio' && active.inventory.radio) {
        if (this.director.phase === 'GIRL_WAKE_RADIO') {
          void this.director.onRadioPowerToggle();
        } else {
          void this.director.onRadioDialTrigger();
        }
      } else if (active.equippedHandItem === 'fork' && active.inventory.fork) {
        void this.director.onForkStrike();
      } else if (active.equippedHandItem === 'bindingPaper' && active.inventory.bindingPaper) {
        void this.director.onUseBindingPaper();
      } else if (active.equippedHandItem === 'crimsonSeal' && active.inventory.crimsonSeal) {
        void this.director.onUseCrimsonSeal();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyC' && this.radialWheel.isOpen()) {
        const chosen = this.radialWheel.closeAndConfirm();
        const active = this.characters.getActive();
        if (active) {
          this.characters.setEquippedHandItem(active, chosen);
          this.audio.playFlashlightClick();
          if (chosen === 'radio' || chosen === 'fork' || chosen === 'bindingPaper' || chosen === 'crimsonSeal') {
            void this.storyModals.openItemBriefOnce(chosen);
          }
        }
      }
    });

    canvas.addEventListener('click', () => {
      if (this.inGame && !this.menu.isModalOpen() && !this.storyModals.isOpen() && !this.director.isOverlayOpen() && !this.menu.isTitleVisible()) {
        try {
          Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
        } catch {
          // Pointer lock unavailable in embedded sandbox frames
        }
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.inGame || this.menu.isModalOpen() || this.storyModals.isOpen() || document.pointerLockElement !== canvas) return;
      const sens = 0.0022 * this.settings.get().sensitivity;
      this.yaw -= e.movementX * sens;
      this.pitch = Math.max(-0.68, Math.min(0.68, this.pitch - e.movementY * sens));
    });
  }

  private async handleCharacterSwitch(): Promise<void> {
    if (!this.director.tabSwitchUnlocked || this.switchCooldown > 0) return;

    if (this.director.phase === 'SWITCH_TO_GUY_UNLOCKED') {
      this.switchCooldown = 0.25;
      await this.director.handleTabSwitch();
      return;
    }

    const prev = this.characters.getActive();
    if (prev) prev.yaw = this.yaw;

    const nextId = this.characters.switchCharacter(this.camera, this.yaw, this.pitch, this.collision);
    const next = this.characters.getActive();
    if (next) {
      this.yaw = next.yaw;
      this.pitch = -0.05;
    }
    if (next) {
      this.yaw = next.yaw;
      this.psycheHud.setCharacter(nextId);
      this.psycheHud.setComposure(next.composure);
      this.psycheHud.setInventory(next.inventory, this.director.getBindingPaperCount());
    }
    this.director.onPerspectiveChanged();
    this.companion.resetLook();
    this.companion.notifyDialogueBeat(0.3);
    this.switchCooldown = 0.25;
    this.psycheHud.setSwitchStatus(nextId, this.switchCooldown, true);
    if (this.director.curseAI.isActiveThreat()) {
      this.barks.play('swap', nextId);
    }
  }

  private testSlamLocker(): void {
    if (!this.env || this.env.lockers.length === 0) return;
    const locker = this.env.lockers[this.slamIndex % this.env.lockers.length];
    this.slamIndex++;
    locker.slam();
    this.audio.playLockerSlam();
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
        const showBeacon =
          this.inGame &&
          !this.menu.isTitleVisible() &&
          this.director.phase === 'GUY_ROOM_EXPLORE' &&
          Boolean(this.env.flashlight?.visible);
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

    if (this.inGame && !this.menu.isTitleVisible() && this.assetsReady) {
      if (this.menu.isModalOpen()) {
        // Full game pause: freeze all simulation, mixers, atmosphere, and timers
        this.postFx.render(0);
        return;
      }

      if (this.switchCooldown > 0) {
        this.switchCooldown = Math.max(0, this.switchCooldown - dt);
        this.psycheHud.setSwitchStatus(
          this.characters.activeId,
          this.switchCooldown,
          this.director.tabSwitchUnlocked
        );
      }

      if (!this.menu.isModalOpen() && !this.storyModals.isOpen()) {
        const freezeControl =
          this.director.phase === 'GUY_COLLAPSING' ||
          this.characters.inputLocked ||
          this.radialWheel.isOpen();
        const moveKeys = freezeControl ? new Set<string>() : this.keys;
        this.characters.updateActive(dt, moveKeys, this.yaw, this.pitch, this.camera, this.collision);

        // Footstep SFX cadence when walking/running
        const moving =
          !freezeControl &&
          (this.keys.has('KeyW') || this.keys.has('KeyS') || this.keys.has('KeyA') || this.keys.has('KeyD'));
        if (moving) {
          const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
          this.stepTimer -= dt;
          if (this.stepTimer <= 0) {
            this.audio.playFootstep(sprint);
            this.stepTimer = sprint ? 0.34 : 0.48;
          }
        } else {
          this.stepTimer = 0.1;
        }

        const companion = this.characters.getCompanion();
        if (companion && companion.root.visible) {
          this.companion.update(dt, this.characters, this.collision);
        }
        this.director.update(elapsed, dt);
      }

      const activeActor = this.characters.getActive();
      this.postFx.setFearStress(this.psycheHud.getStress(), elapsed, {
        dt,
        antagonistActive: this.audio.antagonistSpeaking,
        camera: this.camera,
        activeFlashlight: activeActor?.flashlightSpot,
        flashlightEnabled: activeActor?.flashlightEnabled ?? false,
        paranoiaTint: activeActor?.id === 'girl',
      });
    } else {
      this.titleDiorama.update(dt, elapsed, this.camera);
      this.postFx.setFearStress(0.22, elapsed, { dt });
    }

    this.postFx.render(dt);
  };

  private attachHandPropsToActors(): void {
    const actors = this.characters.actors;
    const env = this.env;
    if (!actors || !env) return;

    const texLoader = new THREE.TextureLoader();
    const paperTex = texLoader.load('/assets/textures/binding_paper.png');
    paperTex.colorSpace = THREE.SRGBColorSpace;

    for (const actor of [actors.guy, actors.girl]) {
      if (env.flashlight) {
        const fl = env.flashlight.clone(true);
        fl.position.set(0.02, 0.04, 0.03);
        fl.rotation.set(Math.PI * 0.5, 0, 0);
        fl.scale.setScalar(0.85);
        this.characters.registerHandProp(actor, 'flashlight', fl);
      }
      if (env.resonanceFork) {
        const fk = env.resonanceFork.clone(true);
        fk.position.set(0.02, 0.08, 0.03);
        fk.rotation.set(0.2, 0, 0);
        fk.scale.setScalar(0.8);
        this.characters.registerHandProp(actor, 'fork', fk);
      }
      if (this.radio.propMesh) {
        const rd = this.radio.propMesh.clone(true);
        rd.position.set(0.02, 0.05, 0.04);
        rd.scale.multiplyScalar(0.58);
        this.characters.registerHandProp(actor, 'radio', rd);
      }

      const paperMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.16, 0.22),
        new THREE.MeshBasicMaterial({ map: paperTex, side: THREE.DoubleSide })
      );
      paperMesh.position.set(0.02, 0.06, 0.05);
      paperMesh.rotation.set(-0.35, 0, 0.1);
      this.characters.registerHandProp(actor, 'bindingPaper', paperMesh);

      const sealTex = new THREE.TextureLoader().load('/assets/textures/crimson_seal.jpg');
      const sealMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.1, 24),
        new THREE.MeshBasicMaterial({ map: sealTex, side: THREE.DoubleSide })
      );
      sealMesh.position.set(0.02, 0.07, 0.05);
      sealMesh.rotation.set(-0.35, 0, 0);
      this.characters.registerHandProp(actor, 'crimsonSeal', sealMesh);
    }
  }
}

new GameMain();
