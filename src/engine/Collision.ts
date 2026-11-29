import * as THREE from 'three';
import { AABBCollider } from '../types/game';

export class CollisionWorld {
  public colliders: AABBCollider[] = [];
  private wallMeshes: THREE.Object3D[] = [];

  public addCollider(c: AABBCollider): void {
    this.colliders.push(c);
  }

  public addWallMesh(obj: THREE.Object3D): void {
    this.wallMeshes.push(obj);
  }

  public setColliderActive(idPrefix: string, active: boolean): void {
    for (const c of this.colliders) {
      if (c.id.includes(idPrefix)) {
        c.active = active;
      }
    }
  }

  /** Resolves XZ circle-vs-AABB collision with smooth wall sliding. */
  public resolveCircleMove(
    pos: THREE.Vector3,
    desiredX: number,
    desiredZ: number,
    radius = 0.34,
    wallsOnly = false
  ): void {
    let x = desiredX;
    let z = desiredZ;

    for (let pass = 0; pass < 2; pass++) {
      for (const box of this.colliders) {
        if (!box.active) continue;
        if (wallsOnly && !box.id.toLowerCase().includes('wall')) continue;
        const closestX = Math.max(box.minX, Math.min(x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
        const dx = x - closestX;
        const dz = z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq >= radius * radius) continue;

        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(x - box.minX);
          const penRight = Math.abs(box.maxX - x);
          const penTop = Math.abs(z - box.minZ);
          const penBottom = Math.abs(box.maxZ - z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) x = box.minX - radius;
          else if (minPen === penRight) x = box.maxX + radius;
          else if (minPen === penTop) z = box.minZ - radius;
          else z = box.maxZ + radius;
        }
      }
    }

    pos.x = Math.max(-15.9, Math.min(15.9, x));
    pos.z = Math.max(-12.2, Math.min(20.1, z));
  }

  /** Keeps third-person camera from clipping behind school walls. */
  public clipCamera(pivot: THREE.Vector3, idealCam: THREE.Vector3): THREE.Vector3 {
    const dir = new THREE.Vector3().subVectors(idealCam, pivot);
    const maxDist = dir.length();
    if (maxDist < 0.05 || this.wallMeshes.length === 0) return idealCam;

    const ray = new THREE.Raycaster(pivot, dir.normalize(), 0.1, maxDist);
    const hits = ray.intersectObjects(this.wallMeshes, true);
    if (hits.length > 0 && hits[0].distance < maxDist) {
      return pivot.clone().addScaledVector(dir, Math.max(0.45, hits[0].distance - 0.22));
    }
    return idealCam;
  }
}
