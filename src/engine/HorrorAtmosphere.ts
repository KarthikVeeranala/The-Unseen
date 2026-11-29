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

  public constructor(scene: THREE.Scene) {
    this.sharedGroup.name = 'Shared_Horror_Atmosphere';
    scene.add(this.sharedGroup);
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

    // 2. Load CC0 decal textures (luminance-keyed so zero black rectangular edges)
    const [leak1Img, leak2Img, scorchImg, sparkImg, dustImg, sheetTex] = await Promise.all([
      this.loadImage('/assets/decals/leaking_012a.png'),
      this.loadImage('/assets/decals/leaking_019c.png'),
      this.loadImage('/assets/decals/scorch_02.png'),
      this.loadImage('/assets/decals/spark_03.png'),
      this.loadImage('/assets/decals/surface_dust_015.png'),
      this.texLoader.loadAsync('/assets/textures/attendance_sheet.png'),
    ]);

    const dustTex = this.makeLumaTexture(dustImg, [205, 200, 190], false, 0.42);
    dustTex.wrapS = THREE.RepeatWrapping;
    dustTex.wrapT = THREE.RepeatWrapping;

    // 3. Settled surface dust across desk tops in Room_101 & corridor barricades
    this.applySurfaceDust(schoolRoot, dustTex);

    // 4. Subtle wall water-leak stains + ceiling scorch beneath shorted light
    const leakTex1 = this.makeLumaTexture(leak1Img, [24, 18, 16], true, 0.85);
    const leakTex2 = this.makeLumaTexture(leak2Img, [24, 18, 16], true, 0.85);
    const scorchTex = this.makeLumaTexture(scorchImg, [14, 11, 11], false, 0.72);
    const sparkTex = this.makeLumaTexture(sparkImg, [255, 165, 110], false, 0.95);

    const wallStains = [
      { x: -1.94, y: 1.55, z: 4.5, ry: Math.PI / 2, map: leakTex1, op: 0.48 },
      { x: 1.94, y: 1.55, z: 3.9, ry: -Math.PI / 2, map: leakTex2, op: 0.46 },
    ];
    for (const ws of wallStains) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 2.2),
        new THREE.MeshBasicMaterial({ map: ws.map, transparent: true, opacity: ws.op, depthWrite: false })
      );
      m.position.set(ws.x, ws.y, ws.z);
      m.rotation.y = ws.ry;
      this.sharedGroup.add(m);
    }

    const scorch = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, opacity: 0.62, depthWrite: false })
    );
    scorch.rotation.x = Math.PI / 2;
    scorch.position.set(0.35, 2.95, 4.9);
    this.sharedGroup.add(scorch);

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
    sheetTex: THREE.Texture,
    dustTex: THREE.CanvasTexture
  ): Promise<void> {
    // 1. Overturned chair tucked along right corridor wall (non-blocking)
    try {
      const chairGltf = await loader.loadAsync('/assets/props/Chair.glb');
      const chair = chairGltf.scene;
      chair.position.set(1.42, 0.28, 4.45);
      chair.rotation.set(Math.PI * 0.47, 0.55, Math.PI * 0.24);
      this.sharedGroup.add(chair);
    } catch (e) {
      console.warn('Chair.glb warning:', e);
    }

    // 2. Silent TV_Cart outside AV_Records corridor side
    try {
      const tvGltf = await loader.loadAsync('/assets/props/TV_Cart.glb');
      const tv = tvGltf.scene;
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

      const tvDust = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 0.48),
        new THREE.MeshStandardMaterial({ map: dustTex, transparent: true, opacity: 0.4, depthWrite: false })
      );
      tvDust.rotation.x = -Math.PI / 2;
      tvDust.position.set(-1.35, 0.86, 2.8);
      this.sharedGroup.add(tvDust);
    } catch (e) {
      console.warn('TV_Cart.glb warning:', e);
    }

    // 3. Stopped Poly Haven CC0 wall clock above north corridor doorway
    try {
      const clockGltf = await loader.loadAsync('/assets/props/wall_clock/wall_clock_1k.gltf');
      const clk = clockGltf.scene;
      clk.position.set(0.35, 2.28, 1.0);
      clk.scale.setScalar(1.3);
      this.sharedGroup.add(clk);
    } catch (e) {
      console.warn('wall_clock warning:', e);
    }

    // 4. Upper hallway School_Bell
    try {
      const bellGltf = await loader.loadAsync('/assets/props/School_Bell.glb');
      const bell = bellGltf.scene;
      bell.position.set(-1.88, 2.35, 4.6);
      bell.rotation.y = Math.PI / 2;
      bell.scale.setScalar(1.35);
      this.sharedGroup.add(bell);
    } catch (e) {
      console.warn('School_Bell.glb warning:', e);
    }

    // 5. Four scattered attendance sheets on corridor tiles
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

  public update(elapsed: number): void {
    for (const f of this.fixtures) {
      // Subtle organic dim flicker + brief irregular electrical dips
      const wave =
        0.72 +
        0.18 * Math.sin(elapsed * 7.2 + f.phase) +
        0.12 * Math.sin(elapsed * 19.7 + f.phase * 1.7);
      const dipCycle = (elapsed + f.phase) % 6.4;
      const inDip = dipCycle > 5.95 && dipCycle < 6.18;
      const flicker = inDip ? 0.14 : Math.max(0.22, Math.min(1.05, wave));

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
