import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CollisionWorld } from './Collision';
import { CharacterId } from '../types/game';

export type HandItemId = 'none' | 'flashlight' | 'radio' | 'fork' | 'bindingPaper' | 'crimsonSeal';

export interface InventoryState {
  flashlight: boolean;
  radio: boolean;
  fork: boolean;
  key203: boolean;
  bindingPaper: boolean;
  crimsonSeal: boolean;
}

export interface ActorRig {
  id: CharacterId;
  root: THREE.Group;
  model: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  activeClip: string;
  oneShotTimer: number;
  headBone: THREE.Object3D | null;
  neckBone: THREE.Object3D | null;
  rightHandBone: THREE.Object3D | null;
  position: THREE.Vector3;
  yaw: number;
  composure: number;
  flashlightSpot: THREE.SpotLight;
  flashlightEnabled: boolean;
  inventory: InventoryState;
  equippedHandItem: HandItemId;
  handProps: Partial<Record<HandItemId, THREE.Object3D>>;
}

const CHARACTER_CONFIG: Record<
  CharacterId,
  { url: string; targetHeight: number; headBones: string[]; neckBones: string[]; handBones: string[] }
> = {
  guy: {
    url: '/assets/models/guy.glb',
    targetHeight: 1.72,
    headBones: ['head', 'mixamorigHead'],
    neckBones: ['neck_01', 'mixamorigNeck'],
    handBones: ['hand_r', 'mixamorigRightHand'],
  },
  girl: {
    url: '/assets/models/girl.glb',
    targetHeight: 1.66,
    headBones: ['head.x', 'head', 'mixamorigHead'],
    neckBones: ['neck.x', 'neck_01', 'mixamorigNeck'],
    handBones: ['hand.r', 'hand_r', 'mixamorigRightHand'],
  },
};

export class CharacterController {
  private loader = new GLTFLoader();
  public actors: Record<CharacterId, ActorRig> | null = null;
  public activeId: CharacterId = 'guy';

  private currentCamPos = new THREE.Vector3();
  private currentLookAt = new THREE.Vector3();
  private cameraInitialized = false;
  private dodgeCooldown = 0;
  private dodgeVelocity = new THREE.Vector3();
  private dodgeActiveTimer = 0;
  public cameraOverride: { pos: THREE.Vector3; lookAt: THREE.Vector3 } | null = null;
  public inputLocked = false;

  public async loadBoth(scene: THREE.Scene): Promise<Record<CharacterId, ActorRig>> {
    const [guy, girl] = await Promise.all([
      this.loadActor('guy', scene, new THREE.Vector3(0.4, 0, 12.2)),
      this.loadActor('girl', scene, new THREE.Vector3(-0.65, 0, 13.5)),
    ]);

    // Phase 2 corridor test defaults: GUY & GIRL start with flashlight ON so corridor shadows & beams read cleanly
    guy.flashlightEnabled = true;
    girl.flashlightEnabled = true;
    guy.inventory.flashlight = true;
    girl.inventory.flashlight = true;
    guy.inventory.radio = true;

    this.actors = { guy, girl };
    this.playClip(guy, 'Idle', true);
    this.playClip(girl, 'Idle', true);
    return this.actors;
  }

  private async loadActor(
    id: CharacterId,
    scene: THREE.Scene,
    spawn: THREE.Vector3
  ): Promise<ActorRig> {
    const cfg = CHARACTER_CONFIG[id];
    const gltf = await this.loader.loadAsync(cfg.url);

    const root = new THREE.Group();
    root.name = `Actor_${id}`;
    root.position.copy(spawn);

    const model = gltf.scene;
    model.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.receiveShadow = false;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as THREE.MeshStandardMaterial;
        const meshName = (m.name || '').toLowerCase();
        if (!meshName.includes('hair') && !meshName.includes('lash')) {
          std.transparent = false;
          std.opacity = 1.0;
          std.depthWrite = true;
          std.alphaTest = 0;
          std.needsUpdate = true;
        }
        if (std.map) {
          std.map.magFilter = THREE.NearestFilter;
          std.map.minFilter = THREE.NearestFilter;
          std.map.generateMipmaps = false;
          std.map.needsUpdate = true;
        }
      }
    });

    // Normalize scale & floor alignment cleanly
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = size.y > 0.01 ? cfg.targetHeight / size.y : 1;
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);

    const groundedBox = new THREE.Box3().setFromObject(model);
    model.position.y -= groundedBox.min.y;
    // Flip GLTF +Z forward mesh so local -Z aligns cleanly with character yaw = 0
    model.rotation.y = Math.PI;
    root.add(model);

    // Attach over-the-shoulder handheld flashlight beam to actor chest/hand height
    const flashlightSpot = new THREE.SpotLight(0xfff0d4, 4.0, 20, Math.PI * 0.24, 0.68, 1.2);
    flashlightSpot.position.set(0.22, 1.32, -0.18);
    flashlightSpot.target.position.set(0.15, 1.08, -6.5);
    root.add(flashlightSpot);
    root.add(flashlightSpot.target);

    scene.add(root);

    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of gltf.animations) {
      const act = mixer.clipAction(clip);
      actions.set(clip.name, act);
    }

    const headBone = this.findBone(model, cfg.headBones);
    const neckBone = this.findBone(model, cfg.neckBones);
    const rightHandBone = this.findBone(model, cfg.handBones);

    return {
      id,
      root,
      model,
      mixer,
      actions,
      activeClip: '',
      oneShotTimer: 0,
      headBone,
      neckBone,
      rightHandBone,
      position: root.position,
      yaw: 0,
      composure: id === 'guy' ? 0.92 : 0.96,
      flashlightSpot,
      flashlightEnabled: true,
      inventory: {
        flashlight: false,
        radio: false,
        fork: false,
        key203: false,
        bindingPaper: false,
        crimsonSeal: false,
      },
      equippedHandItem: 'none',
      handProps: {},
    };
  }

  public registerHandProp(actor: ActorRig, item: HandItemId, prop: THREE.Object3D): void {
    if (!actor.rightHandBone) return;
    prop.visible = actor.equippedHandItem === item;
    actor.rightHandBone.add(prop);
    actor.handProps[item] = prop;
  }

  public setEquippedHandItem(actor: ActorRig, item: HandItemId): void {
    actor.equippedHandItem = item;
    for (const [key, obj] of Object.entries(actor.handProps)) {
      if (obj) obj.visible = key === item;
    }
    if (item !== 'flashlight') {
      actor.flashlightEnabled = false;
    }
    if (item === 'fork') {
      const holdClip = actor.actions.has('HoldFork')
        ? 'HoldFork'
        : actor.actions.has('HoldItem')
          ? 'HoldItem'
          : null;
      if (holdClip) this.playClip(actor, holdClip, true);
    }
  }

  private findBone(root: THREE.Object3D, names: string[]): THREE.Object3D | null {
    for (const candidate of names) {
      const found = root.getObjectByName(candidate);
      if (found) return found;
    }
    return null;
  }

  public getActive(): ActorRig | null {
    return this.actors ? this.actors[this.activeId] : null;
  }

  public getCompanion(): ActorRig | null {
    if (!this.actors) return null;
    return this.activeId === 'guy' ? this.actors.girl : this.actors.guy;
  }

  public setVisible(visible: boolean): void {
    if (!this.actors) return;
    this.actors.guy.root.visible = visible;
    this.actors.girl.root.visible = visible;
  }

  public snapCameraBehindActive(
    camera: THREE.PerspectiveCamera,
    yaw: number,
    pitch: number,
    collision?: CollisionWorld
  ): void {
    const active = this.getActive();
    if (!active) return;
    const { pivot, idealCam, lookTarget } = this.computeOtsVectors(active.position, yaw, pitch);
    const clippedCam = collision ? collision.clipCamera(pivot, idealCam) : idealCam;
    this.currentCamPos.copy(clippedCam);
    this.currentLookAt.copy(lookTarget);
    this.applyLevelLook(camera, clippedCam, lookTarget);
    this.cameraInitialized = true;
  }

  public switchCharacter(
    camera: THREE.PerspectiveCamera,
    yaw: number,
    pitch: number,
    collision?: CollisionWorld
  ): CharacterId {
    const prev = this.getActive();
    if (prev && prev.oneShotTimer > 0) {
      prev.oneShotTimer = 0;
      this.playClip(prev, 'Idle', true);
    }
    this.activeId = this.activeId === 'guy' ? 'girl' : 'guy';
    const next = this.getActive();
    if (next) {
      next.root.visible = true;
      this.snapCameraBehindActive(camera, next.yaw, pitch, collision);
      void yaw;
    }
    return this.activeId;
  }

  public triggerDodge(keys: Set<string>, cameraYaw: number): boolean {
    const active = this.getActive();
    if (!active || this.inputLocked || this.dodgeCooldown > 0 || active.oneShotTimer > 0) return false;

    const dir = this.computeMoveVector(keys, cameraYaw);
    if (dir.lengthSq() < 0.01) {
      // Default evade step backward if no directional key held
      dir.set(Math.sin(cameraYaw), 0, Math.cos(cameraYaw));
    } else {
      dir.normalize();
    }

    this.dodgeVelocity.copy(dir).multiplyScalar(5.4);
    this.dodgeActiveTimer = 0.36;
    this.dodgeCooldown = 1.05;
    this.playOneShot(active, 'Dodge', 0.68, 1.55);
    return true;
  }

  public playOneShot(
    actor: ActorRig,
    clipName: string,
    lockSec?: number,
    timeScale = 1.1,
    fadeSec = 0.18
  ): void {
    const act = actor.actions.get(clipName) ?? actor.actions.get('Interact');
    if (!act) return;
    const duration = lockSec ?? Math.max(0.35, Math.min(2.2, act.getClip().duration));
    actor.oneShotTimer = duration;
    this.playClip(actor, act.getClip().name, false, timeScale, fadeSec);
  }

  public playClip(
    actor: ActorRig,
    clipName: string,
    loop: boolean,
    timeScale = 1.0,
    fadeSec = 0.18
  ): void {
    const resolved = actor.actions.has(clipName)
      ? clipName
      : actor.actions.has('Idle')
        ? 'Idle'
        : '';
    if (!resolved) return;
    if (actor.activeClip === resolved && loop) return;

    const nextAct = actor.actions.get(resolved)!;
    const prevAct = actor.activeClip ? actor.actions.get(actor.activeClip) : undefined;

    nextAct.reset();
    nextAct.enabled = true;
    nextAct.setEffectiveWeight(1);
    nextAct.timeScale = timeScale;
    nextAct.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    nextAct.clampWhenFinished = !loop;

    if (prevAct && prevAct !== nextAct) {
      if (fadeSec <= 0.001) {
        prevAct.stop();
      } else {
        prevAct.crossFadeTo(nextAct, fadeSec, true);
      }
    }
    nextAct.play();
    if (fadeSec <= 0.001) {
      actor.mixer.update(0.001);
    }
    actor.activeClip = resolved;
  }

  public updateActive(
    dt: number,
    keys: Set<string>,
    cameraYaw: number,
    pitch: number,
    camera: THREE.PerspectiveCamera,
    collision: CollisionWorld
  ): void {
    const active = this.getActive();
    if (!active) return;

    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (active.oneShotTimer > 0) {
      active.oneShotTimer = Math.max(0, active.oneShotTimer - dt);
    }

    // Horizontal movement (dodge impulse or WASD + Sprint)
    if (this.dodgeActiveTimer > 0) {
      this.dodgeActiveTimer = Math.max(0, this.dodgeActiveTimer - dt);
      collision.resolveCircleMove(
        active.position,
        active.position.x + this.dodgeVelocity.x * dt,
        active.position.z + this.dodgeVelocity.z * dt,
        0.34
      );
    } else if (active.oneShotTimer <= 0 && !this.inputLocked) {
      const move = this.computeMoveVector(keys, cameraYaw);
      const isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const isBackpedaling = keys.has('KeyS') && !keys.has('KeyW');

      if (move.lengthSq() > 0.001) {
        move.normalize();
        const speed = isBackpedaling ? 2.15 : isSprinting ? 4.35 : 2.75;
        collision.resolveCircleMove(
          active.position,
          active.position.x + move.x * speed * dt,
          active.position.z + move.z * speed * dt,
          0.34
        );
        const clip = isBackpedaling && active.actions.has('WalkBackward')
          ? 'WalkBackward'
          : isSprinting
            ? 'Run'
            : 'Walk';
        this.playClip(active, clip, true);
      } else {
        const holdClip =
          active.equippedHandItem !== 'none'
            ? active.actions.has('HoldFork') && active.equippedHandItem === 'fork'
              ? 'HoldFork'
              : active.actions.has('HoldItem')
                ? 'HoldItem'
                : 'Idle'
            : 'Idle';
        this.playClip(active, holdClip, true);
      }
    } else if (active.oneShotTimer <= 0 && this.inputLocked) {
      this.playClip(active, 'Idle', true);
    }

    // Align character body smoothly with camera aim yaw (unless inputLocked / cinematic)
    if (!this.inputLocked) {
      active.yaw = cameraYaw;
    }
    active.root.rotation.y = active.yaw;

    // Aim attached flashlight pitch along camera view
    active.flashlightSpot.visible = active.flashlightEnabled;
    active.flashlightSpot.target.position.set(0.12, 1.15 + Math.sin(pitch) * 5.2, -6.5);

    active.mixer.update(dt);
    this.updateOtsCamera(dt, active, cameraYaw, pitch, camera, collision);
  }

  private computeMoveVector(keys: Set<string>, yaw: number): THREE.Vector3 {
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const move = new THREE.Vector3();
    if (keys.has('KeyW')) move.add(forward);
    if (keys.has('KeyS')) move.sub(forward);
    if (keys.has('KeyD')) move.add(right);
    if (keys.has('KeyA')) move.sub(right);
    return move;
  }

  private computeOtsVectors(
    pos: THREE.Vector3,
    yaw: number,
    pitch: number
  ): { pivot: THREE.Vector3; idealCam: THREE.Vector3; lookTarget: THREE.Vector3 } {
    const forward = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    ).normalize();
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    const pivot = new THREE.Vector3(pos.x, pos.y + 1.48, pos.z).addScaledVector(right, 0.34);
    const idealCam = pivot.clone().addScaledVector(forward, -1.58).add(new THREE.Vector3(0, 0.12, 0));
    const lookTarget = pivot.clone().addScaledVector(forward, 6.5);
    return { pivot, idealCam, lookTarget };
  }

  private updateOtsCamera(
    dt: number,
    active: ActorRig,
    yaw: number,
    pitch: number,
    camera: THREE.PerspectiveCamera,
    collision: CollisionWorld
  ): void {
    if (this.cameraOverride) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      this.currentCamPos.lerp(this.cameraOverride.pos, alpha);
      this.currentLookAt.lerp(this.cameraOverride.lookAt, alpha);
      this.applyLevelLook(camera, this.currentCamPos, this.currentLookAt);
      return;
    }
    const { pivot, idealCam, lookTarget } = this.computeOtsVectors(active.position, yaw, pitch);
    const clippedCam = collision.clipCamera(pivot, idealCam);

    if (!this.cameraInitialized) {
      this.currentCamPos.copy(clippedCam);
      this.currentLookAt.copy(lookTarget);
      this.cameraInitialized = true;
    } else {
      const alpha = 1 - Math.exp(-14 * dt);
      this.currentCamPos.lerp(clippedCam, alpha);
      this.currentLookAt.lerp(lookTarget, alpha);
    }

    this.applyLevelLook(camera, this.currentCamPos, this.currentLookAt);
  }

  /** Aligns camera toward target using YXZ Euler yaw+pitch only, guaranteeing zero horizon roll. */
  private applyLevelLook(
    camera: THREE.PerspectiveCamera,
    camPos: THREE.Vector3,
    target: THREE.Vector3
  ): void {
    const dx = target.x - camPos.x;
    const dy = target.y - camPos.y;
    const dz = target.z - camPos.z;
    const horiz = Math.max(1e-4, Math.hypot(dx, dz));
    const lookYaw = Math.atan2(-dx, -dz);
    const lookPitch = Math.atan2(dy, horiz);
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(lookPitch, lookYaw, 0);
  }
}
