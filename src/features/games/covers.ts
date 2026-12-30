// 游戏大厅 16:9 原画封面注册表
// 通过静态 ES import 引入：Next.js 会自动打包到 /play-static/_next/static/media/ 下，
// 天然匹配 nginx Multi-Zones 前缀且自带内容哈希强缓存，无需改动 nginx 配置。

import bastionCover from "./covers/bastion.jpg"
import brassdropCover from "./covers/brassdrop.jpg"
import dungeonCover from "./covers/dungeon.jpg"
import jadehandCover from "./covers/jadehand.jpg"
import lootCover from "./covers/loot.jpg"
import redlineCover from "./covers/redline.jpg"
import skydriftCover from "./covers/skydrift.jpg"
import spireCover from "./covers/spire.jpg"
import tacticsCover from "./covers/tactics.jpg"
import thunderCover from "./covers/thunder.jpg"
import trpgCover from "./covers/trpg.jpg"
import vsCover from "./covers/vs.jpg"

export const GAME_COVERS: Record<string, string> = {
  bastion: bastionCover.src,
  brassdrop: brassdropCover.src,
  dungeon: dungeonCover.src,
  jadehand: jadehandCover.src,
  loot: lootCover.src,
  redline: redlineCover.src,
  skydrift: skydriftCover.src,
  spire: spireCover.src,
  tactics: tacticsCover.src,
  thunder: thunderCover.src,
  trpg: trpgCover.src,
  vs: vsCover.src,
}

export function coverOfGame(code: string): string | undefined {
  return GAME_COVERS[code]
}
