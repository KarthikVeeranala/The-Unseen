import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CollisionWorld } from './Collision';
import { HorrorAtmosphere } from './HorrorAtmosphere';
import { DoorController, LockerInstance } from '../types/game';

export interface LoadedSchoolEnvironment {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  lockerMixers: THREE.AnimationMixer[];
  doors: DoorController[];
  lockers: LockerInstance[];
  roomLights: THREE.PointLight[];
  flashlight: THREE.Object3D | null;
  flashlightBeacon: THREE.Group | null;
  schoolKey203: THREE.Object3D | null;
  atmosphere: HorrorAtmosphere;
}

export class SceneLoader {
  private loader = new GLTFLoader();

  public async loadSchool(
    scene: THREE.Scene,
    collision: CollisionWorld,
    onProgress?: (fraction: number, label: string) => void
  ): Promise<LoadedSchoolEnvironment> {
    onProgress?.(0.1, 'LOADING SCHOOL ARCHITECTURE...');
    const gltf = await this.loader.loadAsync('/assets/School_Layout.glb', (ev) => {
      if (ev.total > 0) {
        onProgress?.(0.1 + (ev.loaded / ev.total) * 0.55, 'LOADING SCHOOL ARCHITECTURE...');
      }
    });
    const root = gltf.scene;
    scene.add(root);

    onProgress?.(0.7, 'BUILDING COLLISION & ATMOSPHERE...');
    const roomLights: THREE.PointLight[] = [];
    const mixer = new THREE.AnimationMixer(root);

    // 1. Enforce PS1 crisp NearestFilter sampling across school geometry & gather lights
    this.enforceNearestTextures(root);
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = false;
      }
      if ((obj as THREE.PointLight).isPointLight) {
        const pt = obj as THREE.PointLight;
        pt.userData.baseIntensity = pt.intensity;
        roomLights.push(pt);
      }
    });

    root.updateMatrixWorld(true);

    // 2. Register walls & solid obstacles into AABB CollisionWorld
    const wallKeywords = ['Walls', 'Barricades', 'Upper_Door_Chair_Barricade'];
    const obstacleKeywords = [
      'Student_Seating',
      'Teacher_Desk',
      'Records_Cabinets',
      'Worktable',
      'Flashlight_Table',
      'Cabinet_01',
      'Cabinet_02',
      'TV_Cart',
      'Waiting_Chair',
      'Main_Entrance_Closed',
      'Principal_Desk_Area',
    ];

    root.traverse((obj) => {
      const name = obj.name || '';
      if (wallKeywords.some((k) => name.startsWith(k) || name === k)) {
        collision.addWallMesh(obj);
      }
      const isStaticGroup =
        (name.startsWith('Wall_') && !name.includes('Wall_Doorway')) ||
        name.startsWith('Lower_Bypass') ||
        name.startsWith('Upper_Bypass') ||
        obstacleKeywords.some((k) => name.startsWith(k));

      if (isStaticGroup) {
        const box = new THREE.Box3().setFromObject(obj);
        if (!box.isEmpty()) {
          const size = new THREE.Vector3();
          box.getSize(size);
          if (size.x < 10 && size.z < 10) {
            collision.addCollider({
              id: `env_${name}`,
              minX: box.min.x,
              maxX: box.max.x,
              minZ: box.min.z,
              maxZ: box.max.z,
              active: true,
            });
          }
        }
      }
    });

    this.extractLeafWallColliders(root, collision);

    // 3. Bind interactive doors & load props + horror atmosphere in parallel
    const doors = this.bindDoors(root, gltf.animations, mixer, collision);
    const atmosphere = new HorrorAtmosphere(scene);

    onProgress?.(0.82, 'PLACING ROOM PROPS & ATMOSPHERE...');
    const [propsRes] = await Promise.all([
      this.placeProps(scene, collision),
      atmosphere.build(root, this.loader, collision).catch((err) => {
        console.warn('HorrorAtmosphere non-fatal warning:', err);
      }),
    ]);

    const { lockers, lockerMixers, flashlight, flashlightBeacon, schoolKey203 } = propsRes;
    onProgress?.(1.0, 'SCHOOL READY');

    return {
      root,
      mixer,
      lockerMixers,
      doors,
      lockers,
      roomLights,
      flashlight,
      flashlightBeacon,
      schoolKey203,
      atmosphere,
    };
  }

  private enforceNearestTextures(objRoot: THREE.Object3D): void {
    objRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.magFilter = THREE.NearestFilter;
          std.map.minFilter = THREE.NearestFilter;
          std.map.generateMipmaps = false;
          std.map.needsUpdate = true;
        }
      }
    });
  }

  private extractLeafWallColliders(root: THREE.Group, collision: CollisionWorld): void {
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const n = obj.name || '';
      const parentName = obj.parent?.name || '';

      // Split Wall_Doorway_* along its 4m span into left & right solid jambs, leaving the center 1.14m opening clear!
      if (n.includes('Wall_Doorway')) {
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        box.getSize(size);
        if (box.isEmpty()) return;
        const halfGap = 0.56;
        if (size.x > size.z) {
          const midX = (box.min.x + box.max.x) * 0.5;
          collision.addCollider({
            id: `jambL_${n}`,
            minX: box.min.x,
            maxX: midX - halfGap,
            minZ: box.min.z,
            maxZ: box.max.z,
            active: true,
          });
          collision.addCollider({
            id: `jambR_${n}`,
            minX: midX + halfGap,
            maxX: box.max.x,
            minZ: box.min.z,
            maxZ: box.max.z,
            active: true,
          });
        } else {
          const midZ = (box.min.z + box.max.z) * 0.5;
          collision.addCollider({
            id: `jambL_${n}`,
            minX: box.min.x,
            maxX: box.max.x,
            minZ: box.min.z,
            maxZ: midZ - halfGap,
            active: true,
          });
          collision.addCollider({
            id: `jambR_${n}`,
            minX: box.min.x,
            maxX: box.max.x,
            minZ: midZ + halfGap,
            maxZ: box.max.z,
            active: true,
          });
        }
        return;
      }

      // Skip individual door leaf meshes (handled dynamically by bindDoors)
      if (n.includes('Door_Animated')) return;

      if (
        n.includes('Wall') ||
        parentName.includes('Wall') ||
        n.includes('Desk_') ||
        n.includes('Chair_') ||
        n.includes('Locker')
      ) {
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        box.getSize(size);
        if (!box.isEmpty() && size.y > 0.35 && size.x < 6.5 && size.z < 6.5) {
          collision.addCollider({
            id: `mesh_${n}_${Math.round(box.min.x * 10)}`,
            minX: box.min.x,
            maxX: box.max.x,
            minZ: box.min.z,
            maxZ: box.max.z,
            active: true,
          });
        }
      }
    });
  }

  private async placeProps(
    scene: THREE.Scene,
    collision: CollisionWorld
  ): Promise<{
    lockers: LockerInstance[];
    lockerMixers: THREE.AnimationMixer[];
    flashlight: THREE.Object3D | null;
    flashlightBeacon: THREE.Group | null;
    schoolKey203: THREE.Object3D | null;
  }> {
    const lockers: LockerInstance[] = [];
    const lockerMixers: THREE.AnimationMixer[] = [];
    let flashlight: THREE.Object3D | null = null;
    let flashlightBeacon: THREE.Group | null = null;
    let schoolKey203: THREE.Object3D | null = null;

    const [lockerRes, flashRes, keyRes] = await Promise.allSettled([
      this.loader.loadAsync('/assets/props/Locker.glb'),
      this.loader.loadAsync('/assets/props/Flashlight.glb'),
      this.loader.loadAsync('/assets/props/School_key_203.glb'),
    ]);

    // 3 Hallway Lockers with independent Locker_Open_Close animation mixers
    if (lockerRes.status === 'fulfilled') {
      const lockerGltf = lockerRes.value;
      const clip = lockerGltf.animations.find((a) => a.name === 'Locker_Open_Close') ?? lockerGltf.animations[0];
      const zSlots = [3.3, 4.05, 4.8];

      zSlots.forEach((zPos, i) => {
        const inst = lockerGltf.scene.clone(true);
        this.enforceNearestTextures(inst);
        inst.position.set(-3.78, 0, zPos);
        inst.rotation.y = Math.PI / 2;
        scene.add(inst);

        collision.addCollider({
          id: `locker_${i}`,
          minX: -4.1,
          maxX: -3.45,
          minZ: zPos - 0.33,
          maxZ: zPos + 0.33,
          active: true,
        });

        const lMixer = new THREE.AnimationMixer(inst);
        lockerMixers.push(lMixer);
        const action = clip ? lMixer.clipAction(clip) : null;
        if (action) {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        }

        lockers.push({
          id: `locker_${i}`,
          root: inst,
          position: { x: -3.78, y: 0, z: zPos },
          slam: () => {
            if (!action) return;
            action.reset();
            action.timeScale = 1.65;
            action.play();
          },
        });
      });
    } else {
      console.warn('Locker.glb load warning:', lockerRes.reason);
    }

    // Flashlight prop relocated to Room_101 desk (Desk_00123) + subtle objective marker
    if (flashRes.status === 'fulfilled') {
      flashlight = flashRes.value.scene;
      this.enforceNearestTextures(flashlight);
      flashlight.position.set(10.42, 0.80, 8.93);
      flashlight.rotation.y = Math.PI * 0.22;
      flashlight.scale.setScalar(1.25);
      scene.add(flashlight);

      flashlightBeacon = this.createCheckpointBeacon(10.42, 8.93);
      flashlightBeacon.visible = false;
      scene.add(flashlightBeacon);
    } else {
      console.warn('Flashlight.glb load warning:', flashRes.reason);
    }

    // Room 102 key prop placed in Principal_Office (revealed during Stage 1)
    if (keyRes.status === 'fulfilled') {
      schoolKey203 = keyRes.value.scene;
      this.enforceNearestTextures(schoolKey203);
      schoolKey203.position.set(-11.8, 0.83, -8.4);
      schoolKey203.scale.setScalar(1.4);
      schoolKey203.visible = false;
      scene.add(schoolKey203);
    } else {
      console.warn('School_key_203.glb load warning:', keyRes.reason);
    }

    return { lockers, lockerMixers, flashlight, flashlightBeacon, schoolKey203 };
  }

  private createCheckpointBeacon(x: number, z: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Subtle thin tabletop objective ring framing the flashlight on Desk_00123
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe8c47a,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.215, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.788;
    ring.name = 'beacon_ring';
    group.add(ring);

    // Minimal delicate diamond chevron hovering softly just above the flashlight
    const pinMat = new THREE.MeshBasicMaterial({
      color: 0xf4dca4,
      transparent: true,
      opacity: 0.82,
    });
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), pinMat);
    pin.scale.set(0.85, 1.35, 0.85);
    pin.position.y = 1.06;
    pin.name = 'beacon_pin';
    group.add(pin);

    // Faint warm overhead glint on the flashlight so it catches the player's eye in dark Room_101
    const glint = new THREE.PointLight(0xffd28a, 0.55, 2.1, 2.0);
    glint.position.set(0, 1.15, 0);
    glint.name = 'beacon_glint';
    group.add(glint);

    return group;
  }

  private bindDoors(
    root: THREE.Group,
    animations: THREE.AnimationClip[],
    mixer: THREE.AnimationMixer,
    collision: CollisionWorld
  ): DoorController[] {
    const doors: DoorController[] = [];
    const seenTargets = new Set<string>();
    const doorPrefixes = ['Door_North', 'Door_South', 'Door_Animated_001'];

    root.traverse((obj) => {
      const isRoomDoor = obj.name.startsWith('Door_North') || obj.name.startsWith('Door_South');
      const isBypassDoor =
        obj.name === 'Door_Animated_001' ||
        obj.name === 'Door_Animated_0012' ||
        obj.name === 'Door_Animated_0013';
      if ((!isRoomDoor && !isBypassDoor) || obj.name.includes('Collision')) return;

      const childPivot = isRoomDoor ? (obj.children[0] ?? obj) : obj;
      if (seenTargets.has(childPivot.name)) return;
      seenTargets.add(childPivot.name);

      const box = new THREE.Box3().setFromObject(childPivot);
      const worldPos = new THREE.Vector3();
      box.getCenter(worldPos);
      const size = new THREE.Vector3();
      box.getSize(size);

      const colId = `door_${obj.name}`;
      collision.addCollider({
        id: colId,
        minX: worldPos.x - Math.max(0.18, size.x * 0.5),
        maxX: worldPos.x + Math.max(0.18, size.x * 0.5),
        minZ: worldPos.z - Math.max(0.18, size.z * 0.5),
        maxZ: worldPos.z + Math.max(0.18, size.z * 0.5),
        active: true,
      });

      const fullClip = animations.find((a) =>
        a.tracks.some((t) => t.name.startsWith(`${childPivot.name}.`))
      );
      // School_Layout door clips animate 0->1s OPEN then 1->2s CLOSE; trim cleanly at frame 30 (1.0s)
      const openClip = fullClip
        ? THREE.AnimationUtils.subclip(fullClip, `${childPivot.name}_open`, 0, 30, 30)
        : null;
      const action = openClip ? mixer.clipAction(openClip) : null;
      if (action) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }

      const baseRotY = childPivot.rotation.y;
      const ctrl: DoorController = {
        id: obj.name,
        position: { x: worldPos.x, y: worldPos.y, z: worldPos.z },
        isOpen: false,
        locked: false,
        toggle: () => {
          if (ctrl.locked) return false;
          ctrl.isOpen = !ctrl.isOpen;
          collision.setColliderActive(colId, !ctrl.isOpen);
          if (action) {
            action.paused = false;
            action.enabled = true;
            if (ctrl.isOpen) {
              action.timeScale = 1.4;
              action.time = 0;
              action.play();
            } else {
              action.timeScale = -1.4;
              if (action.time <= 0) action.time = openClip!.duration;
              action.play();
            }
          } else {
            childPivot.rotation.y = baseRotY + (ctrl.isOpen ? Math.PI * 0.45 : 0);
          }
          return true;
        },
      };
      doors.push(ctrl);
    });

    void doorPrefixes;
    return doors;
  }
}
