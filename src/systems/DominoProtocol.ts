import * as THREE from 'three';
import { ActorRig } from '../engine/CharacterController';
import { PerspectiveLayers } from '../engine/PerspectiveLayers';
import { LoadedSchoolEnvironment } from '../engine/SceneLoader';
import { DifficultyMode, StoryPhase } from '../types/game';
import { PsycheHud } from '../ui/PsycheHud';
import { AudioManager } from './AudioManager';
import { CurseAI } from './CurseAI';
import { ForkBand } from './ResonanceFork';

export interface DominoStep {
  icon: string;
  label: string;
  tone: 'env' | 'psyche' | 'entity';
}

export interface DominoOutcome {
  unlockedDoors: string[];
  entityEffect: 'STUNNED' | 'EXPOSED' | 'ALERTED';
  lowComposureHallucination: boolean;
  steps: DominoStep[];
}

export class DominoProtocol {
  public transSightRemaining = 0;
  public blackoutLocked = false;
  private blackoutRemaining = 0;
  private dimmedLights: Array<{ light: THREE.PointLight; base: number }> = [];

  public reset(perspectives: PerspectiveLayers, camera?: THREE.PerspectiveCamera): void {
    this.transSightRemaining = 0;
    this.blackoutLocked = false;
    this.blackoutRemaining = 0;
    this.restoreLights();
    perspectives.setTransPerspective(false, camera);
  }

  public update(
    dt: number,
    perspectives: PerspectiveLayers,
    camera?: THREE.PerspectiveCamera
  ): void {
    if (this.transSightRemaining > 0) {
      this.transSightRemaining = Math.max(0, this.transSightRemaining - dt);
      if (this.transSightRemaining === 0) {
        perspectives.setTransPerspective(false, camera);
      }
    }

    if (this.blackoutRemaining > 0) {
      this.blackoutRemaining = Math.max(0, this.blackoutRemaining - dt);
      if (this.blackoutRemaining === 0) {
        this.restoreLights();
      }
    }
  }

  /**
   * PATH A — THE DOMINO PROTOCOL ("The Acoustic Resonance Cascade")
   * One player action (Resonance Fork Strike / Harmonic Radio Lock) triggers 3 interconnected
   * consequences across Environment, Entity AI, and Psychological Composure/Vision.
   */
  public triggerCascade(params: {
    origin: THREE.Vector3;
    band: ForkBand;
    phase: StoryPhase;
    activeActor: ActorRig;
    env: LoadedSchoolEnvironment;
    curseAI: CurseAI;
    perspectives: PerspectiveLayers;
    camera: THREE.PerspectiveCamera;
    audio: AudioManager;
    hud: PsycheHud;
    onJolt: (amt: number) => void;
    protectedDoorIds?: Set<string>;
    difficulty?: DifficultyMode;
  }): DominoOutcome {
    const {
      origin,
      band,
      phase,
      activeActor,
      env,
      curseAI,
      perspectives,
      camera,
      audio,
      hud,
      onJolt,
      protectedDoorIds,
      difficulty = 'cold_sweat',
    } = params;

    // 1. CONSEQUENCE A (Environment Grid): Overload nearby lights + trip electromagnetic door latches
    this.restoreLights();
    let blownCount = 0;
    for (const pt of env.roomLights) {
      if (pt.position.distanceTo(origin) < 13.5) {
        const base = (pt.userData.baseIntensity as number | undefined) ?? pt.intensity;
        this.dimmedLights.push({ light: pt, base });
        pt.intensity = 0.025;
        blownCount++;
      }
    }
    this.blackoutRemaining = 7.5;

    const unlockedDoors: string[] = [];
    for (const d of env.doors) {
      if (protectedDoorIds?.has(d.id)) continue;
      const dist = Math.hypot(d.position.x - origin.x, d.position.z - origin.z);
      if (d.locked && dist < 8.0) {
        d.locked = false;
        d.lockReason = undefined;
        if (!d.isOpen) d.toggle();
        unlockedDoors.push(d.id);
        audio.playDoorRattle();
      }
    }

    // 2. CONSEQUENCE B (Entity Threat AI): Close-range Stun/Expose vs Long-range Rebar Alert
    const curseDist = origin.distanceTo(curseAI.position);
    const curseVisible = env.curseActor?.root.visible ?? false;
    let entityEffect: 'STUNNED' | 'EXPOSED' | 'ALERTED' = 'ALERTED';

    if (curseVisible && curseDist < 6.5 && curseAI.state !== 'DEAD') {
      const exposeBoss = phase === 'CURSE_ENCOUNTER' && band === 2;
      const bonusStun = difficulty === 'faint_pulse' ? 2.0 : 0;
      curseAI.stun(env.curseActor, (exposeBoss ? 6.5 : 4.5) + bonusStun, exposeBoss);
      entityEffect = exposeBoss ? 'EXPOSED' : 'STUNNED';
      audio.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect1.wav', 0.65, 1.15);
    } else if (curseAI.state !== 'DEAD') {
      curseAI.alertToPosition(env.curseActor, origin);
      entityEffect = 'ALERTED';
      audio.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect2.wav', 0.58, 0.85);
    }

    // 3. CONSEQUENCE C (Psychological Composure & Trans-Perspective Sight)
    const cost = difficulty === 'faint_pulse' ? 0.15 : difficulty === 'row_three' ? 0.30 : 0.22;
    const wasLowComposure = activeActor.composure < 0.30;
    activeActor.composure = Math.max(0.08, activeActor.composure - cost);
    hud.setComposure(activeActor.composure);
    onJolt(wasLowComposure ? 0.92 : 0.72);

    this.transSightRemaining = 6.5;
    perspectives.setTransPerspective(true, camera);

    if (wasLowComposure) {
      void audio.playPhantomStepsBehind();
    }

    const envText =
      unlockedDoors.length > 0
        ? `GRID SURGE: ${unlockedDoors.length} Latch Tripped + ${blownCount} Lights Blown`
        : `GRID SURGE: ${blownCount} Ballasts Blown into Darkness`;
    const psycheText = wasLowComposure
      ? 'RESONANCE HALLUCINATION: -22% Composure • Trans-Sight (6.5s)'
      : 'PSYCHE FRACTURE: -22% Composure • Trans-Sight (6.5s)';
    const entityText =
      entityEffect === 'EXPOSED'
        ? 'THE UNMARKED EXPOSED (6.5s) — FLASH BINDING PAPER [B/E]!'
        : entityEffect === 'STUNNED'
          ? 'THE UNMARKED STUNNED (4.5s) BY HARMONIC SHOCKWAVE'
          : 'REBAR ECHO: THE UNMARKED ALERTED -> PURSUIT!';

    const steps: DominoStep[] = [
      { icon: '⚡', label: envText, tone: 'env' },
      { icon: '👁️', label: psycheText, tone: 'psyche' },
      { icon: '⚠️', label: entityText, tone: 'entity' },
    ];

    hud.showDominoCascade(steps);

    return {
      unlockedDoors,
      entityEffect,
      lowComposureHallucination: wasLowComposure,
      steps,
    };
  }

  private restoreLights(): void {
    if (this.blackoutLocked) return;
    for (const item of this.dimmedLights) {
      item.light.intensity = item.base;
    }
    this.dimmedLights = [];
  }
}
