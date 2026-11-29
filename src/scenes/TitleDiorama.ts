import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class TitleDiorama {
  private group = new THREE.Group();
  private curseMixer: THREE.AnimationMixer | null = null;
  private deskLamp: THREE.PointLight;
  private rimLight: THREE.SpotLight;
  private dustPoints: THREE.Points | null = null;
  private active = true;

  public constructor(private scene: THREE.Scene) {
    this.group.name = 'title_classroom_diorama';
    // Warm overhead study light illuminating Teacher_Desk props inside Room_101
    this.deskLamp = new THREE.PointLight(0xffd7a3, 2.2, 7.5, 1.8);
    this.deskLamp.position.set(11.6, 1.95, 10.95);
    this.group.add(this.deskLamp);

    // Cold distant rim catching THE UNMARKED silhouette lurking down the classroom aisle
    this.rimLight = new THREE.SpotLight(0x88a8c9, 3.8, 12, Math.PI * 0.22, 0.75, 1.4);
    this.rimLight.position.set(8.2, 2.6, 5.4);
    this.rimLight.target.position.set(6.4, 1.2, 8.4);
    this.group.add(this.rimLight);
    this.group.add(this.rimLight.target);

    this.createDustMotes();
    this.scene.add(this.group);
    void this.loadDioramaAssets();
  }

  private createDustMotes(): void {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 5.5 + Math.random() * 8.5;
      positions[i * 3 + 1] = 0.2 + Math.random() * 2.4;
      positions[i * 3 + 2] = 5.2 + Math.random() * 6.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xd9d4c7,
      size: 0.025,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.group.add(this.dustPoints);
  }

  private async loadDioramaAssets(): Promise<void> {
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    // Small Radio sitting angled on Room_101 Teacher_Desk (center ~ 11.715, yTop=0.80, 10.93)
    try {
      const radioGltf = await loader.loadAsync('/assets/models/small_radio.glb');
      const radio = radioGltf.scene;
      radio.scale.setScalar(0.85);
      radio.position.set(11.55, 0.805, 10.82);
      radio.rotation.y = -0.58;
      this.group.add(radio);
    } catch (e) {
      console.warn('TitleDiorama small_radio load warning:', e);
    }

    // Resonance Fork resting beside the register paper
    try {
      const forkGltf = await loader.loadAsync('/assets/models/fork.glb');
      const fork = forkGltf.scene;
      fork.scale.setScalar(0.14);
      fork.position.set(11.98, 0.82, 11.02);
      fork.rotation.set(Math.PI * 0.5, 0.35, -0.45);
      this.group.add(fork);
    } catch (e) {
      console.warn('TitleDiorama fork load warning:', e);
    }

    // Physical attendance ledger sheet resting under desk lamp
    try {
      const tex = await texLoader.loadAsync('/assets/textures/attendance_sheet.png');
      tex.colorSpace = THREE.SRGBColorSpace;
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.42),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0 })
      );
      sheet.position.set(11.82, 0.803, 10.76);
      sheet.rotation.set(-Math.PI * 0.5, 0, -0.22);
      this.group.add(sheet);
    } catch {
      // Non-fatal
    }

    // THE UNMARKED (curse.glb) normalized via Box3 to 1.98m lurking motionless behind classroom desks
    try {
      const curseGltf = await loader.loadAsync('/assets/models/curse.glb');
      const curse = curseGltf.scene;
      const box = new THREE.Box3().setFromObject(curse);
      const height = Math.max(0.01, box.max.y - box.min.y);
      const scale = 1.98 / height;
      curse.scale.setScalar(scale);
      box.setFromObject(curse);
      curse.position.set(6.3, -box.min.y, 8.35);
      curse.rotation.y = 0.85;
      this.group.add(curse);

      const idleClip =
        curseGltf.animations.find((a) => a.name === 'Curse_Idle') ?? curseGltf.animations[0];
      if (idleClip) {
        this.curseMixer = new THREE.AnimationMixer(curse);
        const act = this.curseMixer.clipAction(idleClip);
        act.timeScale = 0.58;
        act.play();
      }
    } catch (e) {
      console.warn('TitleDiorama curse load warning:', e);
    }
  }

  public setActive(visible: boolean): void {
    this.active = visible;
    this.group.visible = visible;
  }

  public update(dt: number, elapsed: number, camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;

    if (this.curseMixer) {
      this.curseMixer.update(dt);
    }

    // Subtle organic lamp voltage dip + rare unsettling shadow flicker
    const flickerWave = Math.sin(elapsed * 7.3) * Math.sin(elapsed * 19.1);
    const snapDip = flickerWave > 0.93 ? 0.35 : 1.0;
    this.deskLamp.intensity = (2.15 + Math.sin(elapsed * 2.1) * 0.14) * snapDip;
    this.rimLight.intensity = snapDip < 0.5 ? 6.2 : 3.5;

    if (this.dustPoints) {
      const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dt * 0.04;
        if (y > 2.65) y = 0.25;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // Slow, grounded breathing camera framing Teacher_Desk props in foreground & shadowy curse across Room_101
    camera.position.set(
      12.95 + Math.sin(elapsed * 0.18) * 0.18,
      1.34 + Math.sin(elapsed * 0.42) * 0.025,
      11.78 + Math.cos(elapsed * 0.14) * 0.14
    );
    camera.lookAt(8.5, 1.05, 9.35 + Math.sin(elapsed * 0.11) * 0.12);
  }
}
