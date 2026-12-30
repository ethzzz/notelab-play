// 全站游戏元数据（PRD-P5 抽出）：以 `code` 为主键。
//
// 为什么抽出来：原来这份数据只存在于 `/games` 页的 `GAMES` 常量里（`{href,emoji,name,tag,desc}`，
// 主键其实是 href 字符串）。个人中心要把 `c_game_save.game_code` 映射成中文名 + emoji，
// 于是成了第二个消费方 —— 按「两份就要开始抽」的惯例提到共享层，避免两边各写一套名字后漂移。
//
// ⚠️ 主键是 `code` 而不是 `href`：存档里存的是 `game_code`（`loot`/`vs`），
//    与 URL 前缀 `/play/` 是两回事，用 href 当主键就得反解字符串。
export type GameMeta = {
  /** 游戏代号：= c_game_save.game_code = /play/<code> 的路径段 */
  code: string
  name: string
  emoji: string
  /** 卡片上的分类标签 */
  tag: string
  desc: string
}

export const GAMES: GameMeta[] = [
  {
    code: "trpg", name: "TRPG 文字冒险", emoji: "🎲", tag: "互动剧情 · 多结局",
    desc: "挑一个剧本，开始你的冒险。每一次选择，都将左右命运的走向，还有掷骰检定等你挑战。",
  },
  {
    code: "spire", name: "爬塔", emoji: "🗼", tag: "卡牌构筑 · Roguelike",
    desc: "选择角色，构筑卡组，一层一层向上挑战。击败敌人、收集卡牌与药水，看看你能爬多高。",
  },
  {
    code: "vs", name: "吸血鬼幸存者", emoji: "🧛", tag: "自动战斗 · 生存",
    desc: "吸血鬼潮水般涌来，走位、升级、挑选武器强化，在包围中坚持到最后一刻。",
  },
  {
    code: "thunder", name: "雷霆战机", emoji: "✈️", tag: "纵版弹幕 · 闯关",
    desc: "驾驶战机突入敌阵，弹幕中穿梭躲闪，击败层层首领，守住最后的防线。",
  },
  {
    code: "dungeon", name: "地牢领主", emoji: "🏰", tag: "经营养成 · 派遣放置",
    desc: "建造地下城设施、招募英雄并派遣探索。离线也在产出，每天回来看一眼就够了。",
  },
  {
    code: "loot", name: "摸金行动", emoji: "🪙", tag: "搜刮撤离 · 风险博弈",
    desc: "带装备进图，在容器里摸金，决定什么时候跑。撤离成功物品进仓库，失败全丢。",
  },
  {
    code: "bastion", name: "星港防线", emoji: "🛡️", tag: "战术塔防 · 波次防守",
    desc: "在能量航道旁布置脉冲、冰霜、聚能与轨道炮塔，升级火力阻截全部波次来袭。",
  },
  {
    code: "tactics", name: "星棋弈阵", emoji: "♟️", tag: "自走棋 · 羁绊肉鸽",
    desc: "在精简星盘上抽卡买棋、三合一升星、激活 4 大羁绊并挑选星辉遗物，迎战深渊领主。",
  },
  {
    code: "skydrift", name: "星海巡航", emoji: "🛸", tag: "3D 空战 · 五境首领",
    desc: "驾驭三架隐身翼艇穿梭五大空域，升级主炮、释放 EMP 星爆，迎战六类敌机与巨型战舰首领。",
  },
  {
    code: "brassdrop", name: "黄铜落珠", emoji: "🟡", tag: "物理弹珠 · 连锁肉鸽",
    desc: "胡桃木与黄铜钉盘上的物理弹珠撞击，串联翡翠倍钉、发条分裂与琥珀爆裂，落入金杯返球爆分。",
  },
  {
    code: "jadehand", name: "翡翠牌局", emoji: "🃏", tag: "牌桌构筑 · 筹码爆分",
    desc: "墨绿呢绒上的经典扑克肉鸽：凑牌型、叠珐琅徽章与蜡封印记，逐段引爆筹码倍率冲破六幕首领。",
  },
  {
    code: "redline", name: "赤线突击", emoji: "🎯", tag: "3D 单机 FPS · 战术射击",
    desc: "日光清水混凝土立体竞技场第一人称射击：三把 3D 战术枪械、真爆头暴击、滑铲闪避与子弹时间清剿。",
  },
]

/** 游玩地址。⚠️ `/play/*` 由 apps/play 那个 Next 进程处理（Multi-Zones），跳转会整页导航 */
export function gameHref(code: string): string {
  return `/play/${code}`
}

/** 按 code 查元数据；未知 code 返回 null（调用方自行回落显示 code 原文，不要瞎猜名字） */
export function gameByCode(code: string): GameMeta | null {
  return GAMES.find((g) => g.code === code) ?? null
}
