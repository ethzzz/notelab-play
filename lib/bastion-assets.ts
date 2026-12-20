// 《星港防线》美术素材预加载与查表（apps/play/public/bastion/*.webp）
// 原则：加载失败或尚未完成时返回 null，引擎无感回退至矢量几何绘制，绝不出现空白或破图。

export type BastionAssetKey =
  | "bgDeck"
  | "towerPulse"
  | "towerFrost"
  | "towerCannon"
  | "towerRail"
  | "baseCore"
  | "enemyScout"
  | "enemyGrunt"
  | "enemySwarm"
  | "enemyTank"
  | "enemyBoss"

export const BASTION_ASSET_URLS: Record<BastionAssetKey, string> = {
  bgDeck: "/bastion/bg-deck.webp",
  towerPulse: "/bastion/tower-pulse.webp",
  towerFrost: "/bastion/tower-frost.webp",
  towerCannon: "/bastion/tower-cannon.webp",
  towerRail: "/bastion/tower-rail.webp",
  baseCore: "/bastion/base-core.webp",
  enemyScout: "/bastion/enemy-scout.webp",
  enemyGrunt: "/bastion/enemy-grunt.webp",
  enemySwarm: "/bastion/enemy-swarm.webp",
  enemyTank: "/bastion/enemy-tank.webp",
  enemyBoss: "/bastion/enemy-boss.webp",
}

export class BastionAssets {
  private imgs = new Map<BastionAssetKey, HTMLImageElement>()

  public preload(): void {
    if (typeof window === "undefined") return
    for (const [key, url] of Object.entries(BASTION_ASSET_URLS) as Array<[BastionAssetKey, string]>) {
      if (this.imgs.has(key)) continue
      const img = new Image()
      img.decoding = "async"
      img.src = url
      this.imgs.set(key, img)
    }
  }

  public get(key: BastionAssetKey): HTMLImageElement | null {
    const img = this.imgs.get(key)
    if (!img || !img.complete || img.naturalWidth <= 0) return null
    return img
  }
}

export const TOWER_ASSET_KEY: Record<"pulse" | "frost" | "cannon" | "rail", BastionAssetKey> = {
  pulse: "towerPulse",
  frost: "towerFrost",
  cannon: "towerCannon",
  rail: "towerRail",
}

export const ENEMY_ASSET_KEY: Record<"scout" | "grunt" | "swarm" | "tank" | "boss", BastionAssetKey> = {
  scout: "enemyScout",
  grunt: "enemyGrunt",
  swarm: "enemySwarm",
  tank: "enemyTank",
  boss: "enemyBoss",
}
