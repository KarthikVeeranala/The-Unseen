import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CharacterId } from '../types/game';

interface AshPresence {
  group: THREE.Group;
  origin: THREE.Vector3;
  mats: THREE.MeshBasicMaterial[];
  baseOpacities: number[];
}

interface DoorwayWatcher {
  mesh: THREE.Group;
  origin: THREE.Vector3;
  dismissedUntil: number;
}

/**
 * Authentic Psychological Horror Perspective Layers:
 * - GUY (Abandonment & Isolation): Wide hollow FOV (67°), desaturated bleached ash-gray fog,
 *   shadowy empty-seat impressions & chalk pleas that dissolve when approached, leaving ash footprints.
 * - GIRL (Paranoia & Claustrophobia): Tight compressed FOV (53°), crushed pitch-black / dried-rust fog,
 *   harsh chiaroscuro beam, dark soot wall fractures & doorway silhouettes that duck out of sight when spotted.
 */
export class PerspectiveLayers {
  private guyGroup = new THREE.Group();
  private girlGroup = new THREE.Group();
  private ashPresences: AshPresence[] = [];
  private watchers: DoorwayWatcher[] = [];
  private crtScreenMat: THREE.MeshBasicMaterial | null = null;
  private crtCanvas: HTMLCanvasElement | null = null;
  private crtCtx: CanvasRenderingContext2D | null = null;
  private crtTex: THREE.CanvasTexture | null = null;
  private currentId: CharacterId = 'guy';
  private transPerspective = false;
  private wallSnappables: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3 }> = [];
  private ashDustPoints: THREE.Points | null = null;
  private silhouetteMixers: THREE.AnimationMixer[] = [];

  public constructor(private scene: THREE.Scene) {
    this.guyGroup.name = 'Perspective_Layer1_GUY_Abandonment';
    this.girlGroup.name = 'Perspective_Layer2_GIRL_Paranoia';
    this.scene.add(this.guyGroup);
    this.scene.add(this.girlGroup);
    this.buildLayers();
    this.setVisible(false);
  }

  public setVisible(visible: boolean): void {
    if (!visible) {
      this.guyGroup.visible = false;
      this.girlGroup.visible = false;
    } else {
      this.apply(this.currentId);
    }
  }

  private buildLayers(): void {
    // ================= LAYER 1: GUY (Abandonment, Emptiness, Erased Memory) =================
    // Shadowy hunched impressions where people "just were" — vanish when you get close
    this.addAshPresence(new THREE.Vector3(11.35, 0, 9.15), -0.45, 0.24); // Empty Room 101 desk impression
    this.addAshPresence(new THREE.Vector3(-0.65, 0, 1.8), 0.35, 0.22); // Facing corridor corner
    this.addAshPresence(new THREE.Vector3(-10.1, 0, 0.9), -1.4, 0.26); // Clerk hunched over AV_Records desk

    // Pale weathered chalk pleas snapped to real walls
    this.addWallInscription(
      this.guyGroup,
      "DID EVERYONE LEAVE?",
      new THREE.Vector3(3.9, 1.48, 3.6),
      -Math.PI / 2,
      'rgba(195, 192, 184, 0.56)',
      1.6,
      0.42,
      new THREE.Vector3(1, 0, 0)
    );
    this.addWallInscription(
      this.guyGroup,
      "DON'T LEAVE ME IN HERE",
      new THREE.Vector3(-3.9, 1.52, -0.8),
      Math.PI / 2,
      'rgba(195, 192, 184, 0.52)',
      1.8,
      0.42,
      new THREE.Vector3(-1, 0, 0)
    );

    // Soft organic sprite-textured drifting ash motes in GUY's perspective
    const dustTex = new THREE.TextureLoader().load('/assets/decals/surface_dust_015.png');
    const ashCount = 220;
    const ashPositions = new Float32Array(ashCount * 3);
    for (let i = 0; i < ashCount; i++) {
      ashPositions[i * 3] = (Math.random() - 0.5) * 26;
      ashPositions[i * 3 + 1] = 0.15 + Math.random() * 2.7;
      ashPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPositions, 3));
    const ashMat = new THREE.PointsMaterial({
      map: dustTex,
      color: 0xb0bac4,
      size: 0.11,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ashDustPoints = new THREE.Points(ashGeo, ashMat);
    this.guyGroup.add(this.ashDustPoints);

    // Ash-dust footprints leading away down the empty corridor
    const footMat = new THREE.MeshBasicMaterial({
      color: 0x9b9992,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    for (let i = 0; i < 10; i++) {
      const step = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.24), footMat);
      step.rotation.x = -Math.PI / 2;
      step.rotation.z = (i % 2 === 0 ? 0.08 : -0.08);
      step.position.set(i % 2 === 0 ? -0.18 : 0.14, 0.008, 6.2 - i * 0.72);
      this.guyGroup.add(step);
    }

    // ================= LAYER 2: GIRL (Paranoia, Claustrophobia, Unseen Watchers) =================
    const crackTex = this.makeDarkFractureTexture();
    const wallCracks = [
      { x: -3.9, y: 1.45, z: 0.4, ry: Math.PI / 2, w: 2.2, h: 2.2, dir: new THREE.Vector3(-1, 0, 0) },
      { x: 3.9, y: 1.42, z: -2.2, ry: -Math.PI / 2, w: 2.1, h: 2.1, dir: new THREE.Vector3(1, 0, 0) },
    ];
    for (const wc of wallCracks) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(wc.w, wc.h),
        new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, opacity: 0.88, depthWrite: false })
      );
      m.position.set(wc.x, wc.y, wc.z);
      m.rotation.y = wc.ry;
      this.girlGroup.add(m);
      this.wallSnappables.push({ mesh: m, dir: wc.dir });
    }

    // Dried dark rust/soot scratched paranoia warnings snapped flush to walls
    this.addWallInscription(
      this.girlGroup,
      "HE'S STANDING BEHIND YOU",
      new THREE.Vector3(3.9, 1.56, 1.8),
      -Math.PI / 2,
      'rgba(135, 20, 26, 0.9)',
      1.7,
      0.44,
      new THREE.Vector3(1, 0, 0)
    );
    this.addWallInscription(
      this.girlGroup,
      "DON'T TRUST ANYONE",
      new THREE.Vector3(-3.9, 1.55, 6.8),
      Math.PI / 2,
      'rgba(135, 20, 26, 0.9)',
      1.6,
      0.44,
      new THREE.Vector3(-1, 0, 0)
    );

    // "87.3 MHz" carved darkly into AV_Records Archive_Worktable top
    const freqTex = this.makeInscriptionTexture('87.3 MHz', 'rgba(130, 22, 28, 0.92)');
    const mFreq = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.22),
      new THREE.MeshBasicMaterial({ map: freqTex, transparent: true, opacity: 0.9, depthWrite: false })
    );
    mFreq.position.set(-10.22, 0.79, 0.35);
    mFreq.rotation.set(-Math.PI / 2, 0, 0.25);
    this.girlGroup.add(mFreq);

    // AV_Records CRT_TV dirty snow static visible ONLY to GIRL
    this.crtCanvas = document.createElement('canvas');
    this.crtCanvas.width = 64;
    this.crtCanvas.height = 48;
    this.crtCtx = this.crtCanvas.getContext('2d');
    this.crtTex = new THREE.CanvasTexture(this.crtCanvas);
    this.crtTex.magFilter = THREE.NearestFilter;
    this.crtScreenMat = new THREE.MeshBasicMaterial({
      map: this.crtTex,
      color: 0xbda8aa,
      transparent: true,
      opacity: 0.72,
    });
    const crtGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.38), this.crtScreenMat);
    crtGlow.position.set(-11.72, 1.38, -2.78);
    this.girlGroup.add(crtGlow);

    const crtLight = new THREE.PointLight(0x8c4448, 0.55, 3.8, 2.0);
    crtLight.position.set(-11.72, 1.4, -2.4);
    this.girlGroup.add(crtLight);

    // Real dark doorway & corner shadow watchers (including Room 204 so GIRL sees them right after radio pickup)
    this.addDoorwayWatcher(new THREE.Vector3(5.8, 0, -10.8)); // Inside Room 204 back corner
    this.addDoorwayWatcher(new THREE.Vector3(4.1, 0, -6.4)); // Room 204 doorway edge
    this.addDoorwayWatcher(new THREE.Vector3(-1.45, 0, -9.2)); // North end of corridor
    this.addDoorwayWatcher(new THREE.Vector3(1.55, 0, -1.6)); // Peeking past doorway recess
    this.addDoorwayWatcher(new THREE.Vector3(-3.35, 0, 5.2)); // Lurking beside far lockers
    this.addDoorwayWatcher(new THREE.Vector3(-5.2, 0, -3.5)); // Room 101 rear corner
    this.addDoorwayWatcher(new THREE.Vector3(4.8, 0, 3.8)); // Room 102 desk aisle
    this.addDoorwayWatcher(new THREE.Vector3(0.4, 0, 1.8)); // Hallway center shadow
    this.addDoorwayWatcher(new THREE.Vector3(-1.9, 0, 8.2)); // South corridor shadow
  }

  private addAshPresence(pos: THREE.Vector3, yaw: number, opacity: number): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = yaw;

    // Concentric acoustic echo rings on the floor (grey ash tone, NOT blue)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x8d9198,
      transparent: true,
      opacity: opacity * 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const r1 = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.36, 32), ringMat);
    r1.rotation.x = -Math.PI / 2;
    r1.position.y = 0.014;
    const r2 = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.59, 32), ringMat);
    r2.rotation.x = -Math.PI / 2;
    r2.position.y = 0.012;
    g.add(r1, r2);

    this.guyGroup.add(g);
    this.ashPresences.push({
      group: g,
      origin: pos.clone(),
      mats: [ringMat],
      baseOpacities: [opacity * 0.85],
    });
  }

  private addWallInscription(
    parent: THREE.Group,
    text: string,
    pos: THREE.Vector3,
    ry: number,
    color: string,
    w: number,
    h: number,
    snapDir?: THREE.Vector3
  ): void {
    const tex = this.makeInscriptionTexture(text, color);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, depthWrite: false })
    );
    m.position.copy(pos);
    m.rotation.y = ry;
    parent.add(m);
    if (snapDir) {
      this.wallSnappables.push({ mesh: m, dir: snapDir });
    }
  }

  public snapWallItems(schoolRoot: THREE.Group): void {
    const wallMeshes: THREE.Object3D[] = [];
    schoolRoot.traverse((o) => {
      const n = o.name || '';
      const pn = o.parent?.name || '';
      if (n.includes('Doorway') || pn.includes('Doorway') || n.includes('Door_')) return;
      if ((o as THREE.Mesh).isMesh && (n.includes('Wall') || pn.includes('Wall'))) {
        wallMeshes.push(o);
      }
    });
    if (wallMeshes.length === 0) return;

    const ray = new THREE.Raycaster();
    for (const item of this.wallSnappables) {
      const origin = new THREE.Vector3(0, item.mesh.position.y, item.mesh.position.z);
      ray.set(origin, item.dir);
      const hits = ray.intersectObjects(wallMeshes, true);
      if (hits.length > 0 && hits[0].distance < 7.0) {
        item.mesh.position.copy(hits[0].point).addScaledVector(item.dir, -0.025);
      } else {
        item.mesh.visible = false;
      }
    }
  }

  public attachRealPerspectiveModels(
    guyModel: THREE.Group,
    guyIdleClip?: THREE.AnimationClip,
    girlModel?: THREE.Group,
    girlIdleClip?: THREE.AnimationClip
  ): void {
    // Populate GUY's ash echoes with real SkeletonUtils-cloned guy.glb silhouettes playing Idle in GREY
    this.ashPresences.forEach((a) => {
      const clone = SkeletonUtils.clone(guyModel) as THREE.Group;
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0x8e9298,
        transparent: true,
        opacity: 0.30,
        depthWrite: false,
      });
      clone.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).material = ghostMat;
        }
      });
      if (guyIdleClip) {
        const m = new THREE.AnimationMixer(clone);
        m.clipAction(guyIdleClip).play();
        m.update(Math.random() * 2.0);
        this.silhouetteMixers.push(m);
      }
      a.group.add(clone);
      a.mats.push(ghostMat);
      a.baseOpacities.push(0.30);
    });

    // Populate GIRL's paranoia watchers with fully BLACK human figures (girl/guy) + glowing RED EYES
    const watcherSource = girlModel ?? guyModel;
    const watcherClip = girlModel ? girlIdleClip : guyIdleClip;
    this.watchers.forEach((w, idx) => {
      const src = idx % 2 === 0 ? watcherSource : guyModel;
      const clip = idx % 2 === 0 ? watcherClip : guyIdleClip;
      const clone = SkeletonUtils.clone(src) as THREE.Group;
      const blackMat = new THREE.MeshBasicMaterial({
        color: 0x020203,
      });
      clone.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          (o as THREE.Mesh).material = blackMat;
        }
      });
      if (clip) {
        const m = new THREE.AnimationMixer(clone);
        m.clipAction(clip).play();
        m.update(Math.random() * 2.0);
        this.silhouetteMixers.push(m);
      }

      // Glowing crimson eyes staring directly at GIRL
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1426 });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), eyeMat);
      const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), eyeMat);
      eyeL.position.set(-0.038, 1.56, 0.115);
      eyeR.position.set(0.038, 1.56, 0.115);

      w.mesh.add(clone, eyeL, eyeR);
    });
  }

  private addDoorwayWatcher(pos: THREE.Vector3): void {
    const g = new THREE.Group();
    g.position.copy(pos);

    const crimsonGlow = new THREE.PointLight(0xc81424, 0.65, 2.8, 2.0);
    crimsonGlow.position.set(0, 1.65, 0.25);
    g.add(crimsonGlow);

    this.girlGroup.add(g);
    this.watchers.push({ mesh: g, origin: pos.clone(), dismissedUntil: 0 });
  }

  private makeDarkFractureTexture(): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(32, 6, 8, 0.9)';
    ctx.lineCap = 'round';
    const drawBranch = (x: number, y: number, ang: number, len: number, width: number, depth: number) => {
      if (depth <= 0 || len < 6) return;
      const nx = x + Math.cos(ang) * len;
      const ny = y + Math.sin(ang) * len;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo((x + nx) * 0.5 + (Math.random() - 0.5) * 7, (y + ny) * 0.5 + (Math.random() - 0.5) * 7);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      drawBranch(nx, ny, ang + (Math.random() - 0.5) * 0.75, len * 0.72, width * 0.72, depth - 1);
      if (Math.random() > 0.35) {
        drawBranch(nx, ny, ang + (Math.random() > 0.5 ? 0.65 : -0.65), len * 0.55, width * 0.65, depth - 1);
      }
    };
    drawBranch(128, 128, -0.5, 44, 3.0, 4);
    drawBranch(128, 128, 2.2, 46, 2.8, 4);
    drawBranch(128, 128, 0.9, 38, 2.2, 3);
    return new THREE.CanvasTexture(cv);
  }

  private makeInscriptionTexture(text: string, color: string): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 128;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = '38px "Caveat", cursive, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 64);
    return new THREE.CanvasTexture(cv);
  }

  public setTransPerspective(enabled: boolean, camera?: THREE.PerspectiveCamera): void {
    this.transPerspective = enabled;
    if (enabled) {
      this.guyGroup.visible = true;
      this.girlGroup.visible = true;
      this.scene.background = new THREE.Color(0x0b070b);
      this.scene.fog = new THREE.FogExp2(0x160d14, 0.098);
      if (camera) {
        camera.fov = 59;
        camera.updateProjectionMatrix();
      }
    } else {
      this.apply(this.currentId, undefined, camera);
    }
  }

  public apply(
    who: CharacterId,
    activeFlashlight?: THREE.SpotLight,
    camera?: THREE.PerspectiveCamera
  ): void {
    this.currentId = who;
    const isGuy = who === 'guy';

    if (this.transPerspective) {
      this.guyGroup.visible = true;
      this.girlGroup.visible = true;
    } else {
      this.guyGroup.visible = isGuy;
      this.girlGroup.visible = !isGuy;
    }

    if (isGuy) {
      // Cold desolate ash-grey emptiness (NO blue tint)
      this.scene.background = new THREE.Color(0x07080a);
      this.scene.fog = new THREE.FogExp2(0x0e1013, 0.088);
      if (activeFlashlight) {
        activeFlashlight.color.setHex(0xe2e2e0);
        activeFlashlight.angle = Math.PI * 0.25;
        activeFlashlight.penumbra = 0.72;
      }
      if (camera) {
        camera.fov = 66;
        camera.updateProjectionMatrix();
      }
    } else {
      // Oppressive deep crimson & pitch-black paranoia (Claustrophobia)
      this.scene.background = new THREE.Color(0x0d0204);
      this.scene.fog = new THREE.FogExp2(0x1b0408, 0.118);
      if (activeFlashlight) {
        activeFlashlight.color.setHex(0xffd2d6);
        activeFlashlight.angle = Math.PI * 0.20;
        activeFlashlight.penumbra = 0.44;
      }
      if (camera) {
        camera.fov = 54;
        camera.updateProjectionMatrix();
      }
    }
  }

  public update(elapsed: number, activePos: THREE.Vector3, camForward?: THREE.Vector3, dt = 0.016): void {
    for (const m of this.silhouetteMixers) {
      m.update(dt);
    }
    if (this.currentId === 'guy' || this.transPerspective) {
      // Pointing ash-souls sway eerily, orient toward GUY, and fade into empty air when approached
      this.ashPresences.forEach((a, idx) => {
        const dist = activePos.distanceTo(a.origin);
        const fade = Math.max(0, Math.min(1, (dist - 1.7) / 1.9));
        a.group.visible = fade > 0.03;
        a.group.position.x = a.origin.x + Math.sin(elapsed * 0.72 + idx * 1.4) * 0.24;
        a.group.position.z = a.origin.z + Math.cos(elapsed * 0.58 + idx * 1.1) * 0.16;
        a.group.position.y = Math.sin(elapsed * 1.4 + idx) * 0.024;
        a.group.lookAt(activePos.x, 0, activePos.z);
        a.mats.forEach((m, mIdx) => {
          m.opacity = a.baseOpacities[mIdx] * fade;
        });
      });
      if (this.ashDustPoints) {
        this.ashDustPoints.position.y = Math.sin(elapsed * 0.35) * 0.14;
      }
    }
    if (this.currentId === 'girl' || this.transPerspective) {
      // Animate dirty CRT static snow + brief dark subliminal blink
      if (this.crtCtx && this.crtTex) {
        const w = 64;
        const h = 48;
        const img = this.crtCtx.createImageData(w, h);
        const subliminal = Math.sin(elapsed * 23) > 0.96;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            let v = Math.random() > 0.52 ? 195 : 22;
            if (subliminal && Math.hypot(x - 32, y - 22) < 11) {
              v = 8; // dark face silhouette blink inside static
            }
            img.data[i] = v;
            img.data[i + 1] = Math.round(v * 0.88);
            img.data[i + 2] = Math.round(v * 0.86);
            img.data[i + 3] = 225;
          }
        }
        this.crtCtx.putImageData(img, 0, 0);
        this.crtTex.needsUpdate = true;
      }

      // Paranoia doorway shadows sway and pace creepily, ducking away only if rushed very close
      this.watchers.forEach((w, idx) => {
        const toWatcher = new THREE.Vector3().subVectors(w.origin, activePos);
        const dist = toWatcher.length();
        let lookedDeadOn = false;
        if (camForward && dist > 0.5) {
          toWatcher.y = 0;
          toWatcher.normalize();
          const dot = toWatcher.x * camForward.x + toWatcher.z * camForward.z;
          if (dot > 0.96 && dist < 5.5) lookedDeadOn = true;
        }
        if (dist < 2.3 || lookedDeadOn) {
          w.dismissedUntil = elapsed + 3.2;
        }
        w.mesh.visible = elapsed > w.dismissedUntil;
        if (w.mesh.visible) {
          w.mesh.position.x = w.origin.x + Math.sin(elapsed * 0.95 + idx * 1.7) * 0.28;
          w.mesh.position.z = w.origin.z + Math.cos(elapsed * 0.75 + idx * 1.3) * 0.2;
          w.mesh.lookAt(activePos.x, 0, activePos.z);
          w.mesh.rotation.z = Math.sin(elapsed * 2.1 + idx) * 0.05;
        }
      });
    }
  }
}
