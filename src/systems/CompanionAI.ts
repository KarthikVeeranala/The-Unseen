import * as THREE from 'three';
import { CollisionWorld } from '../engine/Collision';
import { ActorRig, CharacterController } from '../engine/CharacterController';

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Drives the inactive protagonist autonomously with personality-accurate follow spacing
 * and natural neck/head bone look-at blended post-mixer.
 */
export class CompanionAI {
  public frozen = false;
  private reactionDelay = 0;
  private lookTarget = new THREE.Vector3();
  private headYaw = 0;
  private headPitch = 0;
  private idleLookTimer = 3.5;
  private lastBaseQuats = new Map<string, THREE.Quaternion>();
  private lastPostQuats = new Map<string, THREE.Quaternion>();

  public notifyDialogueBeat(delaySec = 0.32): void {
    this.reactionDelay = delaySec;
  }

  public resetLook(): void {
    this.headYaw = 0;
    this.headPitch = 0;
    this.lastBaseQuats.clear();
    this.lastPostQuats.clear();
  }

  public update(
    dt: number,
    chars: CharacterController,
    collision: CollisionWorld,
    threatPos: THREE.Vector3 | null = null
  ): void {
    const player = chars.getActive();
    const companion = chars.getCompanion();
    if (!player || !companion) return;
    if (this.frozen) {
      companion.mixer.update(dt);
      return;
    }

    this.reactionDelay = Math.max(0, this.reactionDelay - dt);

    // Distinct psychological standoff distances:
    // GUY (fear of abandonment) trails tight; GIRL (fear of attachment) keeps standoff
    const isGuy = companion.id === 'guy';
    const followStartDist = isGuy ? 2.15 : 2.95;
    const followStopDist = isGuy ? 1.65 : 2.35;
    const desiredOffsetBack = isGuy ? 1.85 : 2.65;
    const desiredSide = isGuy ? -0.68 : 0.72;

    const dx = player.position.x - companion.position.x;
    const dz = player.position.z - companion.position.z;
    const distToPlayer = Math.hypot(dx, dz);

    // Subtle personal-space pushback if active player crowds directly onto companion
    if (distToPlayer < 0.95 && distToPlayer > 0.01) {
      const pushX = (-dx / distToPlayer) * 1.65 * dt;
      const pushZ = (-dz / distToPlayer) * 1.65 * dt;
      collision.resolveCircleMove(
        companion.position,
        companion.position.x + pushX,
        companion.position.z + pushZ,
        0.34
      );
    }

    if (companion.oneShotTimer > 0) {
      companion.oneShotTimer = Math.max(0, companion.oneShotTimer - dt);
    } else if (distToPlayer > followStartDist) {
      // Move cleanly toward shoulder-behind-player follow point
      const pRightX = Math.cos(player.yaw);
      const pRightZ = -Math.sin(player.yaw);
      const pBackX = Math.sin(player.yaw);
      const pBackZ = Math.cos(player.yaw);

      const goalX = player.position.x + pBackX * desiredOffsetBack + pRightX * desiredSide;
      const goalZ = player.position.z + pBackZ * desiredOffsetBack + pRightZ * desiredSide;
      const toGoalX = goalX - companion.position.x;
      const toGoalZ = goalZ - companion.position.z;
      const goalDist = Math.hypot(toGoalX, toGoalZ);

      if (goalDist > 0.18) {
        const speed = distToPlayer > 4.8 ? 4.1 : 2.55;
        const step = Math.min(goalDist, speed * dt);
        collision.resolveCircleMove(
          companion.position,
          companion.position.x + (toGoalX / goalDist) * step,
          companion.position.z + (toGoalZ / goalDist) * step,
          0.34
        );

        const moveYaw = Math.atan2(-toGoalX, -toGoalZ);
        companion.yaw = this.dampYaw(companion.yaw, moveYaw, 7.5, dt);
        chars.playClip(companion, speed > 3.2 ? 'Run' : 'Walk', true);
      }
    } else if (distToPlayer <= followStopDist) {
      // Hold natural ~18deg shoulder offset instead of robotic full-body snap facing
      const faceYaw = Math.atan2(-dx, -dz) + (isGuy ? 0.22 : -0.32);
      companion.yaw = this.dampYaw(companion.yaw, faceYaw, 3.2, dt);

      this.idleLookTimer -= dt;
      if (this.idleLookTimer <= 0 && companion.actions.has('LookAround')) {
        this.idleLookTimer = isGuy ? 7.5 : 10.5;
        chars.playOneShot(companion, 'LookAround', 2.0);
      } else {
        chars.playClip(companion, 'Idle', true);
      }
    } else {
      chars.playClip(companion, 'Idle', true);
    }

    companion.root.rotation.y = companion.yaw;
    companion.flashlightSpot.visible = companion.flashlightEnabled;
    companion.flashlightSpot.target.position.set(0.08, 1.15, -6.0);

    // Run animation mixer first, then layer subtle natural head/neck gaze on top
    companion.mixer.update(dt);
    this.applyNaturalHeadLook(dt, companion, player, threatPos);
  }

  private applyNaturalHeadLook(
    dt: number,
    companion: ActorRig,
    player: ActorRig,
    threatPos: THREE.Vector3 | null
  ): void {
    if (!companion.headBone && !companion.neckBone) return;

    // Prioritize Curse / threat whenever within 8m
    const threatDist = threatPos ? companion.position.distanceTo(threatPos) : Infinity;
    if (threatPos && threatDist < 8.0) {
      this.lookTarget.set(threatPos.x, threatPos.y + 1.45, threatPos.z);
    } else if (this.reactionDelay <= 0) {
      this.lookTarget.set(player.position.x, player.position.y + 1.52, player.position.z);
    }

    const vx = this.lookTarget.x - companion.position.x;
    const vz = this.lookTarget.z - companion.position.z;
    const horizDist = Math.hypot(vx, vz);
    if (horizDist < 0.25) return;

    const worldTargetYaw = Math.atan2(-vx, -vz);
    const localRelYaw = normalizeAngle(worldTargetYaw - companion.yaw);
    // Strict +/-22 deg subtle natural head turn only (never behind shoulders!)
    const clampedYaw = Math.max(-0.38, Math.min(0.38, localRelYaw));
    const clampedPitch = Math.max(-0.22, Math.min(0.22, (this.lookTarget.y - 1.5) / Math.max(1, horizDist)));

    const rate = 1 - Math.exp(-6.5 * dt);
    this.headYaw += (clampedYaw - this.headYaw) * rate;
    this.headPitch += (clampedPitch - this.headPitch) * rate;

    // Rotate ONLY headBone gently around true parent-space world UP so neck_01 stays sealed inside collar
    const head = companion.headBone;
    if (!head || !head.parent) return;

    // Anti-accumulation guard: restore base pose if mixer didn't overwrite head.quaternion (with wider 0.02 rad tolerance)
    const prevPost = this.lastPostQuats.get(companion.id);
    const prevBase = this.lastBaseQuats.get(companion.id);
    if (prevPost && prevBase && head.quaternion.angleTo(prevPost) < 0.02) {
      head.quaternion.copy(prevBase);
    }
    this.lastBaseQuats.set(companion.id, head.quaternion.clone());

    if (Math.abs(this.headYaw) > 1e-4) {
      companion.root.updateMatrixWorld(true);
      const parentQuat = new THREE.Quaternion();
      head.parent.getWorldQuaternion(parentQuat);
      const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(parentQuat.invert()).normalize();
      const qDelta = new THREE.Quaternion().setFromAxisAngle(localUp, this.headYaw * 0.65);
      head.quaternion.copy(this.lastBaseQuats.get(companion.id)!).premultiply(qDelta);
    }
    this.lastPostQuats.set(companion.id, head.quaternion.clone());
  }

  private dampYaw(current: number, target: number, speed: number, dt: number): number {
    const diff = normalizeAngle(target - current);
    return current + diff * (1 - Math.exp(-speed * dt));
  }
}
