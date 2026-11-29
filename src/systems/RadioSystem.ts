import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AudioManager } from './AudioManager';

export class RadioSystem {
  public propMesh: THREE.Group | null = null;
  public propBeacon: THREE.Group | null = null;
  public propPosition = new THREE.Vector3(11.42, 0.78, -5.88);
  public pickedUp = false;
  public poweredOn = true;
  public frequency = 87.3;

  public async spawnInRoom204(scene: THREE.Scene, loader: GLTFLoader): Promise<void> {
    try {
      const gltf = await loader.loadAsync('/assets/models/small_radio.glb');
      const raw = gltf.scene;
      raw.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          if (std?.map) {
            std.map.magFilter = THREE.NearestFilter;
            std.map.minFilter = THREE.NearestFilter;
            std.map.generateMipmaps = false;
            std.map.needsUpdate = true;
          }
        }
      });

      // Normalize 4.84m raw radio cleanly to ~0.24m tabletop height on Teacher_Desk3
      raw.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(raw);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = size.y > 0.01 ? 0.24 / size.y : 0.05;
      raw.scale.setScalar(scale);
      raw.updateMatrixWorld(true);
      const grounded = new THREE.Box3().setFromObject(raw);
      raw.position.y -= grounded.min.y;

      const wrap = new THREE.Group();
      wrap.name = 'Room204_SmallRadio';
      wrap.position.copy(this.propPosition);
      wrap.rotation.y = Math.PI * 0.72;
      wrap.add(raw);
      scene.add(wrap);
      this.propMesh = wrap;

      // Subtle warm tabletop objective ring + glint while waiting to be picked up
      const beacon = new THREE.Group();
      beacon.position.set(this.propPosition.x, 0, this.propPosition.z);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.205, 36),
        new THREE.MeshBasicMaterial({
          color: 0xe8c47a,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.788;
      ring.name = 'radio_ring';
      beacon.add(ring);

      const glint = new THREE.PointLight(0xffcf78, 0.55, 2.2, 2.0);
      glint.position.set(0, 1.15, 0);
      beacon.add(glint);

      beacon.visible = false;
      scene.add(beacon);
      this.propBeacon = beacon;
    } catch (err) {
      console.warn('RadioSystem spawn warning:', err);
    }
  }

  public update(elapsed: number, showBeacon: boolean, playerPos: THREE.Vector3, audio: AudioManager): void {
    if (this.propBeacon) {
      this.propBeacon.visible = showBeacon && !this.pickedUp;
      if (this.propBeacon.visible) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0);
        const ring = this.propBeacon.getObjectByName('radio_ring') as THREE.Mesh | undefined;
        if (ring) {
          (ring.material as THREE.MeshBasicMaterial).opacity = 0.24 + pulse * 0.26;
        }
      }
    }
    if (!this.pickedUp && this.poweredOn) {
      const dist = playerPos.distanceTo(this.propPosition);
      audio.updateDaisyProximity(dist);
    }
  }

  public pickUp(): void {
    this.pickedUp = true;
    if (this.propMesh) this.propMesh.visible = false;
    if (this.propBeacon) this.propBeacon.visible = false;
  }

  public togglePower(audio: AudioManager): boolean {
    if (!this.pickedUp) return this.poweredOn;
    this.poweredOn = !this.poweredOn;
    audio.playFlashlightClick();
    if (!this.poweredOn) {
      audio.stopDaisyLoop();
    }
    return this.poweredOn;
  }

  public reset(): void {
    this.pickedUp = false;
    this.poweredOn = true;
    if (this.propMesh) this.propMesh.visible = true;
    if (this.propBeacon) this.propBeacon.visible = false;
  }
}
