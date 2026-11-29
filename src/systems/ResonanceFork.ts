export type ForkBand = 1 | 2;

export class ResonanceFork {
  public unlocked = false;
  public band2Unlocked = false;
  public activeBand: ForkBand = 1;
  private strikeCooldown = 0;

  public reset(): void {
    this.unlocked = false;
    this.band2Unlocked = false;
    this.activeBand = 1;
    this.strikeCooldown = 0;
  }

  public update(dt: number): void {
    if (this.strikeCooldown > 0) {
      this.strikeCooldown = Math.max(0, this.strikeCooldown - dt);
    }
  }

  public toggleBand(): ForkBand {
    if (!this.band2Unlocked) return 1;
    this.activeBand = this.activeBand === 1 ? 2 : 1;
    return this.activeBand;
  }

  public canStrike(): boolean {
    return this.unlocked && this.strikeCooldown <= 0;
  }

  public consumeStrikeCooldown(seconds = 5.0): void {
    this.strikeCooldown = seconds;
  }

  public getCooldownRemaining(): number {
    return this.strikeCooldown;
  }
}
