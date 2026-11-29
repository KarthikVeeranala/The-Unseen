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
  private joltTrauma = 0;
  private antagonistBlend = 0;
  private filmGrainEnabled = true;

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
    this.filmGrainEnabled = enabled;
    this.noise.blendMode.opacity.value = enabled ? 0.038 : 0.0;
  }

  /** Instantaneous shock tremor (0..1) triggered on locker slams, blackouts, and entity lunges. */
  public triggerJolt(amount: number): void {
    this.joltTrauma = Math.min(1.0, Math.max(this.joltTrauma, amount));
  }

  /**
   * Scales subtle lens tunnel-vision, chromatic dread pulse, Antagonist screen shake,
   * and erratic flashlight sputtering when THE UNMARKED speaks or strikes.
   */
  public setFearStress(
    stress: number,
    elapsedSec: number,
    opts?: {
      dt?: number;
      antagonistActive?: boolean;
      camera?: THREE.PerspectiveCamera;
      activeFlashlight?: THREE.SpotLight;
      flashlightEnabled?: boolean;
      paranoiaTint?: boolean;
    }
  ): void {
    const dt = opts?.dt ?? 0.016;
    const antTarget = opts?.antagonistActive ? 1 : 0;
    this.antagonistBlend += (antTarget - this.antagonistBlend) * Math.min(1, dt * 8);
    this.joltTrauma = Math.max(0, this.joltTrauma - dt * 1.65);

    this.fearStress = Math.max(0, Math.min(1, stress));
    const pulse = this.fearStress > 0.05 ? Math.sin(elapsedSec * 5.2) * 0.5 + 0.5 : 0;

    // Combine ongoing stress with violent Antagonist tremor / instantaneous scare jolt
    const terror = Math.max(this.antagonistBlend * 0.82, this.joltTrauma);
    const baseVig = opts?.paranoiaTint ? 0.70 : 0.63;
    this.vignette.darkness = Math.min(
      0.96,
      baseVig + this.fearStress * 0.24 + pulse * this.fearStress * 0.05 + terror * 0.14
    );

    const glitchSpike =
      terror > 0.2 && Math.sin(elapsedSec * 41.3) * Math.sin(elapsedSec * 17.9) > 0.68 ? 0.0055 : 0;
    const chromaShift =
      this.fearStress * 0.002 + pulse * this.fearStress * 0.0012 + terror * 0.0038 + glitchSpike;
    this.chroma.offset.set(chromaShift, chromaShift * 0.65);

    if (this.filmGrainEnabled) {
      this.noise.blendMode.opacity.value = 0.038 + terror * 0.11;
    }

    // Apply physical screen shake tremor when Antagonist speaks or during shock jolts
    if (opts?.camera && terror > 0.02) {
      const shakeAmp = (this.joltTrauma * this.joltTrauma * 0.065) + (this.antagonistBlend * 0.022);
      const sx = (Math.sin(elapsedSec * 53.1) + Math.sin(elapsedSec * 31.7) * 0.5) * shakeAmp;
      const sy = (Math.cos(elapsedSec * 47.9) + Math.cos(elapsedSec * 27.3) * 0.5) * shakeAmp;
      opts.camera.position.x += sx;
      opts.camera.position.y += sy;
      opts.camera.rotation.z += Math.sin(elapsedSec * 39.4) * shakeAmp * 0.55;
    }

    // Erratic flashlight sputter when Antagonist voice interferes with electronics
    if (opts?.activeFlashlight) {
      if (!opts.flashlightEnabled) {
        opts.activeFlashlight.intensity = 0;
      } else if (this.antagonistBlend > 0.15) {
        const sputter =
          Math.sin(elapsedSec * 37.0) * Math.sin(elapsedSec * 23.0) > 0.55 ? 0.45 : 3.7;
        opts.activeFlashlight.intensity = sputter;
      } else {
        opts.activeFlashlight.intensity = 4.0;
      }
    }
  }

  public render(dt?: number): void {
    this.composer.render(dt);
  }

  public dispose(): void {
    this.composer.dispose();
  }
}
