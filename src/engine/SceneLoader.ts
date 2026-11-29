import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CollisionWorld } from './Collision';
import { HorrorAtmosphere } from './HorrorAtmosphere';
import { DoorController, LockerInstance } from '../types/game';

export interface CurseActor {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  stalk: THREE.AnimationAction | null;
  idle: THREE.AnimationAction | null;
  attack: THREE.AnimationAction | null;
  exposed: THREE.AnimationAction | null;
  death: THREE.AnimationAction | null;
}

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
  attendanceRegister: THREE.Object3D | null;
  attendanceBeacon: THREE.Group | null;
  resonanceFork: THREE.Object3D | null;
  forkBeacon: THREE.Group | null;
  curseActor: CurseActor | null;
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

    // 1. Enforce PS1 crisp NearestFilter sampling across school geometry, remove walk-through bookshelves, & gather lights
    this.enforceNearestTextures(root);
    const wallMeshes: THREE.Object3D[] = [];
    const wallSnapTargets: THREE.Object3D[] = [];
    root.traverse((obj) => {
      const nLower = (obj.name || '').toLowerCase();
      if (nLower.includes('bookshelf') || nLower.includes('bookcase')) {
        obj.visible = false;
        return;
      }
      if (nLower.includes('bell') || nLower.includes('clock')) {
        wallSnapTargets.push(obj);
      }
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = false;
        if (
          (obj.name.includes('Wall') || (obj.parent?.name ?? '').includes('Wall')) &&
          !obj.name.includes('Doorway') &&
          !obj.name.includes('Door_')
        ) {
          wallMeshes.push(obj);
        }
      }
      if ((obj as THREE.PointLight).isPointLight) {
        const pt = obj as THREE.PointLight;
        pt.userData.baseIntensity = pt.intensity;
        roomLights.push(pt);
      }
    });

    root.updateMatrixWorld(true);
    if (wallMeshes.length > 0 && wallSnapTargets.length > 0) {
      const ray = new THREE.Raycaster();
      const dirs = [
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(-1, 0, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, -1),
      ];
      const pos = new THREE.Vector3();
      for (const prop of wallSnapTargets) {
        prop.getWorldPosition(pos);
        let bestHit: THREE.Intersection | null = null;
        let bestDir = dirs[0];
        for (const d of dirs) {
          ray.set(pos, d);
          const hits = ray.intersectObjects(wallMeshes, true);
          if (hits.length > 0 && hits[0].distance < 2.2 && (!bestHit || hits[0].distance < bestHit.distance)) {
            bestHit = hits[0];
            bestDir = d;
          }
        }
        if (bestHit && prop.parent) {
          const worldTarget = bestHit.point.clone().addScaledVector(bestDir, -0.04);
          prop.parent.worldToLocal(worldTarget);
          prop.position.x = worldTarget.x;
          prop.position.z = worldTarget.z;
        }
      }
    }

    // 2. Register walls & solid obstacles into AABB CollisionWorld (leaf meshes only for furniture so rooms stay walkable)
    const wallKeywords = ['Walls', 'Wall_', 'Barricades', 'Upper_Door_Chair_Barricade'];
    const obstacleKeywords = [
      'Student_Seating',
      'Teacher_Desk',
      'Records_Cabinets',
      'Worktable',
      'Flashlight_Table',
      'Cabinet_01',
      'Cabinet_02',
      'Cabinet_Tall',
      'Cabinet_Short',
      'TV_Cart',
      'Waiting_Chair',
      'Main_Entrance_Closed',
      'Principal_Desk_Area',
    ];

    root.traverse((obj) => {
      const name = obj.name || '';
      if (wallKeywords.some((k) => name.startsWith(k) || name === k) && !name.includes('Doorway')) {
        collision.addWallMesh(obj);
      }
      const isMesh = (obj as THREE.Mesh).isMesh;
      const isCabinetDoor = name.startsWith('Cabinet_Tall') || name.startsWith('Cabinet_Short');
      if (isMesh && isCabinetDoor) {
        const cBox = new THREE.Box3().setFromObject(obj);
        const cc = new THREE.Vector3();
        cBox.getCenter(cc);
        // Remove hallway/doorway-blocking cabinets so players never walk through or get stuck
        if (Math.abs(cc.x) < 4.8) {
          obj.visible = false;
          return;
        }
      }
      const isStaticGroup =
        (name.startsWith('Wall_') && !name.includes('Wall_Doorway')) ||
        name.startsWith('Lower_Bypass') ||
        name.startsWith('Upper_Bypass') ||
        (isMesh && obstacleKeywords.some((k) => name.startsWith(k) || (obj.parent?.name ?? '').startsWith(k)));

      if (isStaticGroup) {
        const box = new THREE.Box3().setFromObject(obj);
        if (!box.isEmpty()) {
          const size = new THREE.Vector3();
          box.getSize(size);
          if (size.x < 4.5 && size.z < 4.5) {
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
      this.placeProps(scene, root, collision),
      atmosphere.build(root, this.loader, collision).catch((err) => {
        console.warn('HorrorAtmosphere non-fatal warning:', err);
      }),
    ]);

    const {
      lockers,
      lockerMixers,
      flashlight,
      flashlightBeacon,
      schoolKey203,
      attendanceRegister,
      attendanceBeacon,
      resonanceFork,
      forkBeacon,
      curseActor,
    } = propsRes;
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
      attendanceRegister,
      attendanceBeacon,
      resonanceFork,
      forkBeacon,
      curseActor,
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
    schoolRoot: THREE.Group,
    collision: CollisionWorld
  ): Promise<{
    lockers: LockerInstance[];
    lockerMixers: THREE.AnimationMixer[];
    flashlight: THREE.Object3D | null;
    flashlightBeacon: THREE.Group | null;
    schoolKey203: THREE.Object3D | null;
    attendanceRegister: THREE.Object3D | null;
    attendanceBeacon: THREE.Group | null;
    resonanceFork: THREE.Object3D | null;
    forkBeacon: THREE.Group | null;
    curseActor: CurseActor | null;
  }> {
    const lockers: LockerInstance[] = [];
    const lockerMixers: THREE.AnimationMixer[] = [];
    let flashlight: THREE.Object3D | null = null;
    let flashlightBeacon: THREE.Group | null = null;
    let schoolKey203: THREE.Object3D | null = null;
    let attendanceRegister: THREE.Object3D | null = null;
    let attendanceBeacon: THREE.Group | null = null;
    let resonanceFork: THREE.Object3D | null = null;
    let forkBeacon: THREE.Group | null = null;
    let curseActor: CurseActor | null = null;

    const texLoader = new THREE.TextureLoader();
    const [lockerRes, flashRes, keyRes, forkRes, curseRes, sheetRes] = await Promise.allSettled([
      this.loader.loadAsync('/assets/props/Locker.glb'),
      this.loader.loadAsync('/assets/props/Flashlight.glb'),
      this.loader.loadAsync('/assets/props/School_key_203.glb'),
      this.loader.loadAsync('/assets/models/fork.glb'),
      this.loader.loadAsync('/assets/models/curse.glb'),
      texLoader.loadAsync('/assets/textures/attendance_sheet.png'),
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

      flashlightBeacon = this.createCheckpointBeacon(10.42, 8.93, 0.788);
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

    // Scene 3: Attendance Register resting on Archive_Worktable (Teacher_Desk_Top_0012) inside AV_Records
    if (sheetRes.status === 'fulfilled') {
      const deskObj = schoolRoot.getObjectByName('Teacher_Desk_Top_0012');
      let wx = -10.22;
      let wy = 0.785;
      let wz = 0.0;
      if (deskObj) {
        const dBox = new THREE.Box3().setFromObject(deskObj);
        const dc = new THREE.Vector3();
        dBox.getCenter(dc);
        wx = dc.x;
        wy = dBox.max.y + 0.005;
        wz = dc.z;
      }
      const tex = sheetRes.value;
      tex.colorSpace = THREE.SRGBColorSpace;
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.46),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide })
      );
      sheet.position.set(wx, wy, wz);
      sheet.rotation.set(-Math.PI / 2, 0, 0.22);
      scene.add(sheet);
      attendanceRegister = sheet;

      attendanceBeacon = this.createCheckpointBeacon(wx, wz, wy + 0.004);
      attendanceBeacon.visible = false;
      scene.add(attendanceBeacon);
    }

    // Scene 4: Resonance Fork resting on Flashlight_Table inside Storage
    if (forkRes.status === 'fulfilled') {
      const fTable = schoolRoot.getObjectByName('Flashlight_Table');
      let fx = -12.92;
      let fy = 0.78;
      let fz = 8.63;
      if (fTable) {
        const tBox = new THREE.Box3().setFromObject(fTable);
        const tc = new THREE.Vector3();
        tBox.getCenter(tc);
        fx = tc.x;
        fy = tBox.max.y;
        fz = tc.z;
      }
      const rawFork = forkRes.value.scene;
      this.enforceNearestTextures(rawFork);
      rawFork.rotation.set(Math.PI * 0.5, 0.15, 0.48);
      rawFork.updateMatrixWorld(true);
      const fb = new THREE.Box3().setFromObject(rawFork);
      const fs = new THREE.Vector3();
      fb.getSize(fs);
      const scale = Math.max(0.01, 0.28 / Math.max(fs.x, fs.z, 0.01));
      rawFork.scale.multiplyScalar(scale);
      rawFork.updateMatrixWorld(true);
      const grounded = new THREE.Box3().setFromObject(rawFork);
      rawFork.position.y += fy - grounded.min.y;

      const wrap = new THREE.Group();
      wrap.name = 'Storage_Resonance_Fork';
      wrap.position.set(fx, 0, fz);
      wrap.add(rawFork);
      scene.add(wrap);
      resonanceFork = wrap;

      forkBeacon = this.createCheckpointBeacon(fx, fz, fy + 0.006);
      forkBeacon.visible = false;
      scene.add(forkBeacon);
    } else {
      console.warn('fork.glb load warning:', forkRes.reason);
    }

    // THE UNMARKED (curse.glb) ready for Scene 3 doorway sighting & Phase 5 hunt
    if (curseRes.status === 'fulfilled') {
      const cScene = curseRes.value.scene;
      this.enforceNearestTextures(cScene);
      cScene.updateMatrixWorld(true);
      const cb = new THREE.Box3().setFromObject(cScene);
      const cs = new THREE.Vector3();
      cb.getSize(cs);
      const scale = cs.y > 0.01 ? 2.02 / cs.y : 1;
      cScene.scale.setScalar(scale);
      cScene.updateMatrixWorld(true);
      const grounded = new THREE.Box3().setFromObject(cScene);
      cScene.position.y -= grounded.min.y;

      const wrap = new THREE.Group();
      wrap.name = 'The_Unmarked_Entity';
      wrap.visible = false;
      wrap.add(cScene);
      scene.add(wrap);

      const cMixer = new THREE.AnimationMixer(cScene);
      const findClip = (name: string) =>
        curseRes.value.animations.find((a) => a.name === name) ?? curseRes.value.animations[0];
      const stalk = findClip('Curse_Stalk') ? cMixer.clipAction(findClip('Curse_Stalk')) : null;
      const idle = findClip('Curse_Idle') ? cMixer.clipAction(findClip('Curse_Idle')) : null;
      const attack = findClip('Curse_Attack') ? cMixer.clipAction(findClip('Curse_Attack')) : null;
      const exposed = findClip('Curse_Exposed') ? cMixer.clipAction(findClip('Curse_Exposed')) : null;
      const death = findClip('Curse_Death') ? cMixer.clipAction(findClip('Curse_Death')) : null;
      if (death) {
        death.setLoop(THREE.LoopOnce, 1);
        death.clampWhenFinished = true;
      }
      curseActor = { root: wrap, mixer: cMixer, stalk, idle, attack, exposed, death };
    } else {
      console.warn('curse.glb load warning:', curseRes.reason);
    }

    return {
      lockers,
      lockerMixers,
      flashlight,
      flashlightBeacon,
      schoolKey203,
      attendanceRegister,
      attendanceBeacon,
      resonanceFork,
      forkBeacon,
      curseActor,
    };
  }

  private createCheckpointBeacon(x: number, z: number, surfaceY = 0.788): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Subtle thin tabletop objective ring framing the item
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe8c47a,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.215, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = surfaceY;
    ring.name = 'beacon_ring';
    group.add(ring);

    // Minimal delicate diamond chevron hovering softly just above the item
    const pinMat = new THREE.MeshBasicMaterial({
      color: 0xf4dca4,
      transparent: true,
      opacity: 0.82,
    });
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), pinMat);
    pin.scale.set(0.85, 1.35, 0.85);
    pin.position.y = surfaceY + 0.27;
    pin.userData.baseY = surfaceY + 0.27;
    pin.name = 'beacon_pin';
    group.add(pin);

    // Faint warm overhead glint on the item
    const glint = new THREE.PointLight(0xffd28a, 0.55, 2.1, 2.0);
    glint.position.set(0, surfaceY + 0.36, 0);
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
