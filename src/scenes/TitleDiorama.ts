import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class TitleDiorama {
  private group = new THREE.Group();
  private curseRoot: THREE.Object3D | null = null;
  private curseMixer: THREE.AnimationMixer | null = null;
  private curseIdleAction: THREE.AnimationAction | null = null;
  private curseStalkAction: THREE.AnimationAction | null = null;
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

  private normalizeOnSurface(
    obj: THREE.Object3D,
    targetHeight: number,
    surfaceY: number
  ): void {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(0.001, size.y);
    const scale = targetHeight / maxDim;
    obj.scale.multiplyScalar(scale);
    obj.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(obj);
    obj.position.y += surfaceY - scaledBox.min.y;
  }

  private async loadDioramaAssets(): Promise<void> {
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    // Small Radio normalized cleanly to 0.24m resting on Room_101 Teacher_Desk (top y=0.80)
    try {
      const radioGltf = await loader.loadAsync('/assets/models/small_radio.glb');
      const radio = radioGltf.scene;
      radio.position.set(11.48, 0, 10.85);
      radio.rotation.y = 0.65;
      this.normalizeOnSurface(radio, 0.24, 0.80);
      this.group.add(radio);
    } catch (e) {
      console.warn('TitleDiorama small_radio load warning:', e);
    }

    // Resonance Fork normalized cleanly to ~0.26m lying next to attendance register
    try {
      const forkGltf = await loader.loadAsync('/assets/models/fork.glb');
      const fork = forkGltf.scene;
      fork.position.set(11.96, 0, 11.02);
      fork.rotation.set(Math.PI * 0.5, 0.2, 0.52);
      this.normalizeOnSurface(fork, 0.04, 0.805);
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
      sheet.position.set(11.82, 0.803, 10.78);
      sheet.rotation.set(-Math.PI * 0.5, 0, 0.28);
      this.group.add(sheet);
    } catch {
      // Non-fatal
    }

    // THE UNMARKED (curse.glb) normalized cleanly to 2.02m lurking & prowling behind Room_101 desks
    try {
      const curseGltf = await loader.loadAsync('/assets/models/curse.glb');
      const curse = curseGltf.scene;
      curse.position.set(7.4, 0, 8.15);
      curse.rotation.y = 0.92;
      this.normalizeOnSurface(curse, 2.02, 0.0);
      this.group.add(curse);
      this.curseRoot = curse;

      this.curseMixer = new THREE.AnimationMixer(curse);
      const idleClip =
        curseGltf.animations.find((a) => a.name === 'Curse_Idle') ?? curseGltf.animations[0];
      const stalkClip =
        curseGltf.animations.find((a) => a.name === 'Curse_Stalk') ?? idleClip;
      if (idleClip) {
        this.curseIdleAction = this.curseMixer.clipAction(idleClip);
        this.curseIdleAction.timeScale = 0.72;
      }
      if (stalkClip) {
        this.curseStalkAction = this.curseMixer.clipAction(stalkClip);
        this.curseStalkAction.timeScale = 0.52;
        this.curseStalkAction.play();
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

    // Eerie slow prowling patrol across back of Room_101 aisle/doorway + occasional twitchy pause
    if (this.curseRoot) {
      const phase = elapsed * 0.28;
      const patrol = Math.sin(phase);
      const speed = Math.abs(Math.cos(phase));
      const x = 7.45 + patrol * 1.15;
      const z = 8.15 + Math.cos(phase * 0.7) * 0.55;
      this.curseRoot.position.x = x;
      this.curseRoot.position.z = z;
      // Turn organically along stalk path and glance back toward desk when slowing
      const lookYaw = speed > 0.25 ? (Math.cos(phase) >= 0 ? 1.25 : -1.85) : 0.95;
      this.curseRoot.rotation.y += (lookYaw - this.curseRoot.rotation.y) * Math.min(1, dt * 2.2);
      if (this.curseIdleAction && this.curseStalkAction) {
        const stalkWeight = speed > 0.22 ? 1 : 0;
        this.curseStalkAction.setEffectiveWeight(stalkWeight);
        this.curseIdleAction.setEffectiveWeight(1 - stalkWeight);
        if (!this.curseIdleAction.isRunning()) this.curseIdleAction.play();
      }
      this.rimLight.target.position.set(x, 1.35, z);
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

    // Camera positioned cleanly in northeast open aisle framing Teacher_Desk props (right) and distant Curse (center-right fog)
    camera.position.set(
      13.1 + Math.sin(elapsed * 0.18) * 0.14,
      1.32 + Math.sin(elapsed * 0.42) * 0.02,
      11.55 + Math.cos(elapsed * 0.14) * 0.10
    );
    camera.lookAt(8.8, 1.0, 9.25 + Math.sin(elapsed * 0.11) * 0.08);
  }
}
