import * as THREE from 'three';
import {
  BloomEffect,
  ChromaticAberrationEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  VignetteEffect,
} from 'postprocessing';

export class PostFX {
  public composer: EffectComposer;
  private vignette: VignetteEffect;
  private noise: NoiseEffect;
  private chroma: ChromaticAberrationEffect;
  private bloom: BloomEffect;
  private fearStress = 0;

  public constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ) {
    this.composer = new EffectComposer(renderer, { multisampling: 4 });
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloom = new BloomEffect({
      luminanceThreshold: 0.7,
      mipmapBlur: true,
      intensity: 0.45,
    });

    this.vignette = new VignetteEffect({
      darkness: 0.66,
      offset: 0.28,
    });

    this.noise = new NoiseEffect({
      premultiply: true,
    });
    this.noise.blendMode.opacity.value = 0.038;

    this.chroma = new ChromaticAberrationEffect({
      offset: new THREE.Vector2(0, 0),
      radialModulation: true,
      modulationOffset: 0.35,
    });

    const pass = new EffectPass(
      camera,
      this.bloom,
      this.vignette,
      this.noise,
      this.chroma
    );
    pass.renderToScreen = true;
    this.composer.addPass(pass);
  }

  public setSize(width: number, height: number): void {
    this.composer.setSize(width, height, false);
  }

  public setFilmGrain(enabled: boolean): void {
    this.noise.blendMode.opacity.value = enabled ? 0.038 : 0.0;
  }

  /** Scales subtle lens tunnel-vision and chromatic dread pulse (0 = calm, 1 = fractured). */
  public setFearStress(stress: number, elapsedSec: number): void {
    this.fearStress = Math.max(0, Math.min(1, stress));
    const pulse = this.fearStress > 0.05 ? Math.sin(elapsedSec * 5.2) * 0.5 + 0.5 : 0;
    this.vignette.darkness = 0.64 + this.fearStress * 0.26 + pulse * this.fearStress * 0.06;

    const chromaShift = this.fearStress * 0.0022 + pulse * this.fearStress * 0.0014;
    this.chroma.offset.set(chromaShift, chromaShift * 0.6);
  }

  public render(dt?: number): void {
    this.composer.render(dt);
  }

  public dispose(): void {
    this.composer.dispose();
  }
}
