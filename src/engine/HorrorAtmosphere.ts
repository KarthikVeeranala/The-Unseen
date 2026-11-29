import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CollisionWorld } from './Collision';

interface FlickerFixture {
  light: THREE.PointLight;
  coneMat: THREE.ShaderMaterial;
  barMat: THREE.MeshBasicMaterial;
  sparkMat: THREE.MeshBasicMaterial | null;
  sparkMesh: THREE.Mesh | null;
  baseIntensity: number;
  phase: number;
}

/**
 * Shared persistent environmental horror details (remains identical across GUY & GIRL perspectives).
 * Phase 4 (PerspectiveLayers.ts) layers character-exclusive echoes & domain distortions on top.
 */
export class HorrorAtmosphere {
  private sharedGroup = new THREE.Group();
  private fixtures: FlickerFixture[] = [];
  private texLoader = new THREE.TextureLoader();
  private blackoutActive = false;

  public setBlackout(active: boolean): void {
    this.blackoutActive = active;
  }

  public constructor(scene: THREE.Scene) {
    this.sharedGroup.name = 'Shared_Horror_Atmosphere';
    scene.add(this.sharedGroup);
  }

  private withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      promise.then(
        (v) => {
          window.clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          window.clearTimeout(timer);
          reject(e);
        }
      );
    });
  }

  public async build(
    schoolRoot: THREE.Group,
    loader: GLTFLoader,
    collision: CollisionWorld
  ): Promise<void> {
    // 1. Subtly dim baked ceiling lights so emergency accents and flashlight carry the mood
    schoolRoot.traverse((obj) => {
      const pt = obj as THREE.PointLight;
      if (pt.isPointLight) {
        pt.intensity = Math.min(pt.intensity, 1.35) * 0.55;
        pt.userData.baseIntensity = pt.intensity;
      }
    });

    // 2. Load CC0 decal textures fault-tolerantly (luminance-keyed so zero black rectangular edges)
    const imgResults = await Promise.allSettled([
      this.withTimeout(this.loadImage('/assets/decals/leaking_012a.png'), 6000, 'leaking_012a'),
      this.withTimeout(this.loadImage('/assets/decals/leaking_019c.png'), 6000, 'leaking_019c'),
      this.withTimeout(this.loadImage('/assets/decals/scorch_02.png'), 6000, 'scorch_02'),
      this.withTimeout(this.loadImage('/assets/decals/spark_03.png'), 6000, 'spark_03'),
      this.withTimeout(this.loadImage('/assets/decals/surface_dust_015.png'), 6000, 'surface_dust_015'),
      this.withTimeout(this.texLoader.loadAsync('/assets/textures/attendance_sheet.png'), 6000, 'attendance_sheet'),
    ]);

    const leak1Img = imgResults[0].status === 'fulfilled' ? imgResults[0].value : null;
    const leak2Img = imgResults[1].status === 'fulfilled' ? imgResults[1].value : null;
    const scorchImg = imgResults[2].status === 'fulfilled' ? imgResults[2].value : null;
    const sparkImg = imgResults[3].status === 'fulfilled' ? imgResults[3].value : null;
    const dustImg = imgResults[4].status === 'fulfilled' ? imgResults[4].value : null;
    const sheetTex = imgResults[5].status === 'fulfilled' ? imgResults[5].value : null;

    const dustTex = dustImg ? this.makeLumaTexture(dustImg, [205, 200, 190], false, 0.42) : null;
    if (dustTex) {
      dustTex.wrapS = THREE.RepeatWrapping;
      dustTex.wrapT = THREE.RepeatWrapping;
      // 3. Settled surface dust across desk tops in Room_101 & corridor barricades
      this.applySurfaceDust(schoolRoot, dustTex);
    }

    // 4. Subtle wall water-leak stains snapped flush to real Hallway_Lobby walls + ceiling scorch
    const wallMeshes: THREE.Object3D[] = [];
    schoolRoot.traverse((o) => {
      const n = o.name || '';
      const pn = o.parent?.name || '';
      if (n.includes('Doorway') || pn.includes('Doorway') || n.includes('Door_')) return;
      if ((o as THREE.Mesh).isMesh && (n.includes('Wall') || pn.includes('Wall'))) {
        wallMeshes.push(o);
      }
    });
    const ray = new THREE.Raycaster();
    const snapToWall = (origin: THREE.Vector3, dir: THREE.Vector3, fallbackX: number, fallbackRy: number) => {
      ray.set(origin, dir);
      const hits = ray.intersectObjects(wallMeshes, true);
      if (hits.length > 0 && hits[0].distance < 6.5) {
        const p = hits[0].point.clone().addScaledVector(dir, -0.03);
        return { pos: p, ry: dir.x < 0 ? Math.PI / 2 : -Math.PI / 2, hit: true };
      }
      return { pos: new THREE.Vector3(fallbackX, origin.y, origin.z), ry: fallbackRy, hit: false };
    };

    if (leak1Img) {
      const leakTex1 = this.makeLumaTexture(leak1Img, [24, 18, 16], true, 0.85);
      const hit = snapToWall(new THREE.Vector3(0, 1.55, 4.5), new THREE.Vector3(-1, 0, 0), -3.95, Math.PI / 2);
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 2.2),
        new THREE.MeshBasicMaterial({ map: leakTex1, transparent: true, opacity: 0.48, depthWrite: false })
      );
      m.position.copy(hit.pos);
      m.rotation.y = hit.ry;
      this.sharedGroup.add(m);
    }
    if (leak2Img) {
      const leakTex2 = this.makeLumaTexture(leak2Img, [24, 18, 16], true, 0.85);
      const hit = snapToWall(new THREE.Vector3(0, 1.55, 3.9), new THREE.Vector3(1, 0, 0), 3.95, -Math.PI / 2);
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 2.2),
        new THREE.MeshBasicMaterial({ map: leakTex2, transparent: true, opacity: 0.46, depthWrite: false })
      );
      m.position.copy(hit.pos);
      m.rotation.y = hit.ry;
      this.sharedGroup.add(m);
    }
    if (scorchImg) {
      const scorchTex = this.makeLumaTexture(scorchImg, [14, 11, 11], false, 0.72);
      const scorch = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 1.5),
        new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, opacity: 0.62, depthWrite: false })
      );
      scorch.rotation.x = Math.PI / 2;
      scorch.position.set(0.35, 2.95, 4.9);
      this.sharedGroup.add(scorch);
    }

    const sparkTex = sparkImg ? this.makeLumaTexture(sparkImg, [255, 165, 110], false, 0.95) : null;

    // 5. Very dim flickering emergency red lights + faint volumetric shafts + rare spark
    this.addDimFlickerFixture(0.35, 4.9, 1.45, 0.095, 0.0, sparkTex);
    this.addDimFlickerFixture(0.35, 1.6, 1.05, 0.075, 2.4, null);

    // 6. Curated, sparse school props (identical in both GUY & GIRL perspectives)
    await this.placeCuratedSchoolProps(loader, collision, sheetTex, dustTex);
  }

  private applySurfaceDust(schoolRoot: THREE.Group, dustTex: THREE.CanvasTexture): void {
    const dustMat = new THREE.MeshStandardMaterial({
      map: dustTex,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    let placed = 0;

    schoolRoot.traverse((obj) => {
      if (placed > 26) return;
      const n = obj.name || '';
      if (!n.startsWith('Desk_') && !n.startsWith('Teacher_Desk')) return;
      if (!(obj as THREE.Mesh).isMesh && obj.children.length === 0) return;

      box.setFromObject(obj);
      box.getSize(size);
      if (box.isEmpty() || size.x < 0.4 || size.z < 0.4 || size.y < 0.5) return;
      box.getCenter(center);

      const overlay = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 0.9, size.z * 0.88),
        dustMat
      );
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.set(center.x, box.max.y + 0.003, center.z);
      this.sharedGroup.add(overlay);
      placed++;
    });
  }

  private addDimFlickerFixture(
    x: number,
    z: number,
    baseIntensity: number,
    coneOpacity: number,
    phase: number,
    sparkTex: THREE.CanvasTexture | null
  ): void {
    const coneMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0x9e1620) },
        uOpacity: { value: coneOpacity },
      },
      vertexShader: `
        varying vec2 vUv; varying vec3 vNormalView; varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity;
        varying vec2 vUv; varying vec3 vNormalView; varying vec3 vViewPos;
        void main() {
          float verticalFade = smoothstep(0.0, 0.88, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          vec3 viewDir = normalize(vViewPos);
          float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 1.6);
          gl_FragColor = vec4(uColor, verticalFade * fresnel * uOpacity);
        }
      `,
    });

    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.85, 24, 1, true), coneMat);
    cone.position.set(x, 1.54, z);
    this.sharedGroup.add(cone);

    const light = new THREE.PointLight(0xb81824, baseIntensity, 6.8, 1.8);
    light.position.set(x, 2.74, z);
    this.sharedGroup.add(light);

    const barMat = new THREE.MeshBasicMaterial({ color: 0x7a1219 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.045, 0.14), barMat);
    bar.position.set(x, 2.92, z);
    this.sharedGroup.add(bar);

    let sparkMat: THREE.MeshBasicMaterial | null = null;
    let sparkMesh: THREE.Mesh | null = null;
    if (sparkTex) {
      sparkMat = new THREE.MeshBasicMaterial({
        map: sparkTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      sparkMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), sparkMat);
      sparkMesh.position.set(x, 2.82, z - 0.02);
      this.sharedGroup.add(sparkMesh);
    }

    this.fixtures.push({ light, coneMat, barMat, sparkMat, sparkMesh, baseIntensity, phase });
  }

  private async placeCuratedSchoolProps(
    loader: GLTFLoader,
    collision: CollisionWorld,
    sheetTex: THREE.Texture | null,
    dustTex: THREE.CanvasTexture | null
  ): Promise<void> {
    const [chairRes, tvRes, clockRes, bellRes] = await Promise.allSettled([
      this.withTimeout(loader.loadAsync('/assets/props/Chair.glb'), 6000, 'Chair.glb'),
      this.withTimeout(loader.loadAsync('/assets/props/TV_Cart.glb'), 6000, 'TV_Cart.glb'),
      this.withTimeout(loader.loadAsync('/assets/props/wall_clock/wall_clock_1k.gltf'), 4500, 'wall_clock'),
      this.withTimeout(loader.loadAsync('/assets/props/School_Bell.glb'), 6000, 'School_Bell.glb'),
    ]);

    // 1. Overturned chair tucked along right corridor wall (non-blocking)
    if (chairRes.status === 'fulfilled') {
      const chair = chairRes.value.scene;
      chair.position.set(1.42, 0.28, 4.45);
      chair.rotation.set(Math.PI * 0.47, 0.55, Math.PI * 0.24);
      this.sharedGroup.add(chair);
    } else {
      console.warn('Chair.glb warning:', chairRes.reason);
    }

    // 2. Silent TV_Cart outside AV_Records corridor side
    if (tvRes.status === 'fulfilled') {
      const tv = tvRes.value.scene;
      tv.position.set(-1.35, 0, 2.8);
      tv.rotation.y = Math.PI * 0.38;
      this.sharedGroup.add(tv);

      collision.addCollider({
        id: 'prop_tv_cart',
        minX: -1.78,
        maxX: -0.92,
        minZ: 2.38,
        maxZ: 3.22,
        active: true,
      });

      if (dustTex) {
        const tvDust = new THREE.Mesh(
          new THREE.PlaneGeometry(0.68, 0.48),
          new THREE.MeshStandardMaterial({ map: dustTex, transparent: true, opacity: 0.4, depthWrite: false })
        );
        tvDust.rotation.x = -Math.PI / 2;
        tvDust.position.set(-1.35, 0.86, 2.8);
        this.sharedGroup.add(tvDust);
      }
    } else {
      console.warn('TV_Cart.glb warning:', tvRes.reason);
    }

    // 3. Stopped Poly Haven CC0 wall clock snapped flush to real Hallway_Lobby wall
    if (clockRes.status === 'fulfilled') {
      const clk = clockRes.value.scene;
      const wallMeshes: THREE.Object3D[] = [];
      this.sharedGroup.parent?.traverse((o) => {
        const n = o.name || '';
        const pn = o.parent?.name || '';
        if (n.includes('Doorway') || pn.includes('Doorway') || n.includes('Door_')) return;
        if ((o as THREE.Mesh).isMesh && (n.includes('Wall') || pn.includes('Wall'))) wallMeshes.push(o);
      });
      const ray = new THREE.Raycaster(new THREE.Vector3(0, 2.28, 1.0), new THREE.Vector3(1, 0, 0));
      const hits = ray.intersectObjects(wallMeshes, true);
      if (hits.length > 0 && hits[0].distance < 6.5) {
        clk.position.copy(hits[0].point).add(new THREE.Vector3(-0.04, 0, 0));
        clk.rotation.y = -Math.PI / 2;
      } else {
        clk.position.set(3.96, 2.28, 1.0);
        clk.rotation.y = -Math.PI / 2;
      }
      clk.scale.setScalar(1.3);
      this.sharedGroup.add(clk);
    } else {
      console.warn('wall_clock warning:', clockRes.reason);
    }

    // 4. Upper hallway School_Bell snapped flush to real West Hall wall
    if (bellRes.status === 'fulfilled') {
      const bell = bellRes.value.scene;
      const wallMeshes: THREE.Object3D[] = [];
      this.sharedGroup.parent?.traverse((o) => {
        const n = o.name || '';
        const pn = o.parent?.name || '';
        if (n.includes('Doorway') || pn.includes('Doorway') || n.includes('Door_')) return;
        if ((o as THREE.Mesh).isMesh && (n.includes('Wall') || pn.includes('Wall'))) wallMeshes.push(o);
      });
      const ray = new THREE.Raycaster(new THREE.Vector3(0, 2.35, 4.6), new THREE.Vector3(-1, 0, 0));
      const hits = ray.intersectObjects(wallMeshes, true);
      if (hits.length > 0 && hits[0].distance < 6.5) {
        bell.position.copy(hits[0].point).add(new THREE.Vector3(0.04, 0, 0));
      } else {
        bell.position.set(-3.96, 2.35, 4.6);
      }
      bell.rotation.y = Math.PI / 2;
      bell.scale.setScalar(1.35);
      this.sharedGroup.add(bell);
    } else {
      console.warn('School_Bell.glb warning:', bellRes.reason);
    }

    // 5. Four scattered attendance sheets on corridor tiles
    if (sheetTex) {
      for (let p = 0; p < 4; p++) {
        const page = new THREE.Mesh(
          new THREE.PlaneGeometry(0.24, 0.32),
          new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.94, side: THREE.DoubleSide })
        );
        page.rotation.x = -Math.PI / 2;
        page.rotation.z = p * 0.95 - 0.35;
        page.position.set(-0.2 + (p % 2) * 0.34, 0.012 + p * 0.001, 5.15 - p * 0.38);
        this.sharedGroup.add(page);
      }
    }
  }

  public update(elapsed: number): void {
    for (const f of this.fixtures) {
      if (this.blackoutActive) {
        f.light.intensity = 0;
        f.coneMat.uniforms.uOpacity.value = 0;
        f.barMat.color.setRGB(0, 0, 0);
        if (f.sparkMat) f.sparkMat.opacity = 0;
        continue;
      }

      // Rapid erratic electrical flicker & frequent short-circuit dips
      const wave =
        0.58 +
        0.26 * Math.sin(elapsed * 22.4 + f.phase) +
        0.22 * Math.sin(elapsed * 43.7 + f.phase * 1.9);
      const dipCycle = (elapsed + f.phase) % 2.1;
      const inDip = (dipCycle > 1.55 && dipCycle < 1.72) || (dipCycle > 1.84 && dipCycle < 1.92);
      const flicker = inDip ? 0.08 : Math.max(0.16, Math.min(1.15, wave));

      f.light.intensity = f.baseIntensity * flicker;
      f.coneMat.uniforms.uOpacity.value = 0.085 * flicker;
      f.barMat.color.setRGB(0.55 * flicker, 0.06 * flicker, 0.08 * flicker);

      if (f.sparkMat && f.sparkMesh) {
        const sparking = inDip && Math.sin(elapsed * 48) > 0.2;
        f.sparkMat.opacity = sparking ? 0.65 : 0;
        if (sparking) {
          f.sparkMesh.rotation.z = elapsed * 14;
        }
      }
    }
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = url;
    });
  }

  private makeLumaTexture(
    img: HTMLImageElement,
    tintRgb: [number, number, number],
    invertLuma: boolean,
    alphaGain: number
  ): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 512, 512);
    const id = ctx.getImageData(0, 0, 512, 512);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const luma = d[i];
      const rawA = invertLuma ? (230 - luma) * 1.35 : luma;
      d[i] = tintRgb[0];
      d[i + 1] = tintRgb[1];
      d[i + 2] = tintRgb[2];
      d[i + 3] = Math.max(0, Math.min(255, rawA * alphaGain));
    }
    ctx.putImageData(id, 0, 0);
    return new THREE.CanvasTexture(cv);
  }
}
