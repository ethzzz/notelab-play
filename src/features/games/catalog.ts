// 游戏中心大厅静态增强元数据（按 code 关联 @notelab/shared/games 的 GAMES）
//
// 为什么不直接修改 @notelab/shared/games 的 GameMeta 签名：
//   /me、dashboard、community/links 仅依赖 {code, name, emoji, tag, desc}，
//   大厅独有的分类、节奏、氛围色与新手引导收在 features/games/ 内，
//   既不扩大公共契约，也不触发 apps/play 的额外重建。

export type GameCategory = "all" | "strategy" | "action" | "story" | "fav"

export type GameSaveMode = "cloud" | "hybrid" | "local"

export interface GameLobbyProfile {
  /** 归属分类（不含 all / fav 虚拟分组） */
  category: Exclude<GameCategory, "all" | "fav">
  /** 存档形态：cloud=云端专属，hybrid=登录云端/游客本地，local=本机浏览器存档 */
  saveMode: GameSaveMode
  /** 是否在页面内硬性要求登录（如 TRPG 的 useRequireAuth，与后台 game_access 叠加） */
  alwaysRequireLogin?: boolean
  /** 典型单局/游玩节奏提示 */
  sessionHint: string
  /** 卡片亮点芯片（2~3 项） */
  highlights: string[]
  /** 详情弹窗中的玩法与上手说明 */
  guide: string
  /** 操作方式简要说明 */
  controls: string
  /** 浅色主题下的专属氛围强调色（稳重高对比） */
  accent: string
  /** 深色主题下的专属氛围强调色（高明度锐利易读） */
  accentDark: string
  /** 专属次级渐变色 */
  accentAlt: string
}

export interface CategoryOption {
  id: GameCategory
  label: string
}

export const GAME_CATEGORIES: CategoryOption[] = [
  { id: "all", label: "全部游戏" },
  { id: "strategy", label: "策略肉鸽" },
  { id: "action", label: "动作射击" },
  { id: "story", label: "剧情经营" },
  { id: "fav", label: "我的收藏" },
]

export const SAVE_MODE_LABEL: Record<GameSaveMode, { short: string; detail: string }> = {
  cloud: { short: "云端存档", detail: "进度实时保存在服务端账号下，换设备自动同步" },
  hybrid: { short: "云端 · 本地", detail: "登录态自动云同步，游客态独立保存在当前浏览器" },
  local: { short: "本地存档", detail: "战绩与进度保存在当前浏览器本地存储中" },
}

export const GAME_PROFILES: Record<string, GameLobbyProfile> = {
  trpg: {
    category: "story",
    saveMode: "cloud",
    alwaysRequireLogin: true,
    sessionHint: "10–25 分钟",
    highlights: ["互动分支", "权威掷骰", "多结局回溯"],
    guide: "挑选已发布的互动剧本，阅读剧情并做出关键抉择。涉及技能检定将触发服务端掷骰判定，随时可离开并在时间轴中回顾已走过的分支。",
    controls: "点选剧情选项推进；上方时间轴可翻阅历史节点，进度自动云端保存。",
    accent: "#7c3aed",
    accentDark: "#a78bfa",
    accentAlt: "#6366f1",
  },
  spire: {
    category: "strategy",
    saveMode: "local",
    sessionHint: "15–30 分钟",
    highlights: ["三幕 48 层", "卡组构筑", "程序化音效"],
    guide: "选择角色踏入尖塔，自选地图路线应对普通/精英敌人、营地休整、商店与随机事件。击败每幕 BOSS 回满生命迈入下一幕，通关全部三幕即登顶。",
    controls: "点击出牌与目标结算，合理规划能量、护盾与药水时机；自动记录最深层数。",
    accent: "#d97706",
    accentDark: "#fbbf24",
    accentAlt: "#ea580c",
  },
  vs: {
    category: "action",
    saveMode: "local",
    sessionHint: "5–15 分钟",
    highlights: ["自动射击", "武器进化", "三档难度"],
    guide: "在潮水般的敌人围攻中灵活走位、拾取经验宝石升级，搭配主动武器与被动道具触发强力进化，坚持抵御首领并存活到最后。",
    controls: "键盘 WASD / 方向键移动（移动端支持触控摇杆），武器自动释放，局外可用金币永久强化。",
    accent: "#e11d48",
    accentDark: "#fb7185",
    accentAlt: "#9333ea",
  },
  thunder: {
    category: "action",
    saveMode: "local",
    sessionHint: "3–10 分钟",
    highlights: ["三架机体", "弹幕穿梭", "多关首领"],
    guide: "驾驶不同弹道特性的战机突入敌阵，拾取火力、副武器与护盾补给，在密集弹幕中精准擦弹并击破每关守关 BOSS。",
    controls: "键盘方向键 / 鼠标 / 触控拖拽操控战机，自动射击可开关，支持释放清屏核弹。",
    accent: "#0284c7",
    accentDark: "#38bdf8",
    accentAlt: "#2563eb",
  },
  dungeon: {
    category: "story",
    saveMode: "hybrid",
    sessionHint: "随时收菜",
    highlights: ["离线产金", "英雄派遣", "10 层探索"],
    guide: "建设并升级营房、锻造坊、市集等地下城设施，招募并派遣英雄小队探索更深地牢。离线期间（最长 12 小时）仍会按服务端时间累计产出。",
    controls: "点击升级设施与编队派遣；探索倒计时按服务端时钟结算，上线即可一键领取收益。",
    accent: "#059669",
    accentDark: "#34d399",
    accentAlt: "#0d9488",
  },
  loot: {
    category: "strategy",
    saveMode: "hybrid",
    sessionHint: "5–12 分钟",
    highlights: ["容器搜刮", "撤离博弈", "仓库变现"],
    guide: "携带装备进入高危地图翻找各类容器，在背包负重、战利品价值与风险之间权衡撤离时机。成功撤离战利品归入仓库，阵亡则会丢失当次携带物资。",
    controls: "选择地图入场，逐个搜刮容器并整理背包，随时决定继续深入或立刻撤离变现。",
    accent: "#ca8a04",
    accentDark: "#facc15",
    accentAlt: "#d97706",
  },
  bastion: {
    category: "strategy",
    saveMode: "hybrid",
    sessionHint: "4–10 分钟",
    highlights: ["三张地图", "四类炮塔", "倍速与快捷键"],
    guide: "沿敌方航道布置脉冲塔（连射）、冰霜塔（范围减速）、聚能炮（溅射爆炸）与轨道狙（超远破甲），支持 Lv.1–Lv.3 升级与 75% 折价出售。提前召唤下一波可获得额外金币奖励。",
    controls: "点击空地建塔、点击已建塔升级或出售；桌面端支持 1-4 选塔、Space 开波/暂停、F 切换 2× 倍速。",
    accent: "#0891b2",
    accentDark: "#22d3ee",
    accentAlt: "#2563eb",
  },
  tactics: {
    category: "strategy",
    saveMode: "hybrid",
    sessionHint: "5–12 分钟",
    highlights: ["三合一升星", "四大羁绊", "遗物三选一"],
    guide: "在 6×4 星盘上招募 8 类特色棋子并灵活摆阵，集齐 3 个同名同星棋子自动合体升星。激活铁壁、疾锋、秘法、圣光羁绊，击败第 3/6 关精英挑选星辉遗物，闯过全部 10 关击败深渊领主。",
    controls: "点选己方棋子再点目标格或备战席即可移动/换位；点击商店卡片自动买入并在凑齐 3 张时触发升星，开战后全自动释放大招。",
    accent: "#9333ea",
    accentDark: "#c084fc",
    accentAlt: "#3b82f6",
  },
  skydrift: {
    category: "action",
    saveMode: "hybrid",
    sessionHint: "3–8 分钟",
    highlights: ["3D 科幻空战", "五境多敌机", "五型 BOSS"],
    guide: "驾驭三架未来隐身翼艇进行 3D 追尾空战！切换升级三大主炮并释放双格 EMP 清屏星爆，穿梭星轨夜航、量子霓城、苍穹裂隙、渊海磁暴与恒星日冕五大空域，迎击六类敌机编队、五型特色弹幕与五大巨型战舰 BOSS。",
    controls: "键盘 WASD / 方向键操控机动，Space / Shift 释放 EMP 清屏星爆；移动端支持单指滑动跟随并点按「EMP」按钮。",
    accent: "#0284c7",
    accentDark: "#38bdf8",
    accentAlt: "#f97316",
  },
  brassdrop: {
    category: "strategy",
    saveMode: "hybrid",
    sessionHint: "4–10 分钟",
    highlights: ["物理撞钉", "连锁爆裂", "遗物构筑"],
    guide: "在胡桃木与拉丝黄铜制成的手工钉盘上投放弹珠，点亮全部黄铜核心钉或达成目标分即可过关。借翡翠倍钉叠加倍率、钴蓝齿轮触发双球分裂、琥珀火漆引爆连锁震波，落入底部移动金杯还能返还弹珠！过关进入工坊改装台选配遗物与特种球，闯过全部 8 关机关盘。",
    controls: "拖动或移动指针瞄准，松手 / Space 投放弹珠；键盘 A/D 微调角度、Q 切换弹珠、P 暂停、M 静音。",
    accent: "#b45309",
    accentDark: "#f5c25c",
    accentAlt: "#059669",
  },
  jadehand: {
    category: "strategy",
    saveMode: "hybrid",
    sessionHint: "6–15 分钟",
    highlights: ["扑克牌型", "20 枚徽章", "无尽加赛"],
    guide: "在墨绿羊毛呢绒俱乐部牌桌上选出 1–5 张扑克牌组成高牌至皇家同花顺。逐张牌、蜡封印记与最多 5 枚珐琅徽章会按顺序弹跳结算筹码 × 倍率！过盲注后进入俱乐部账房购买徽章、牌谱秘笈、定向蜡封与裁牌剪，迎战 6 幕首领并挑战无尽加赛。",
    controls: "点选最多 5 张手牌后点击「出牌」或「弃牌」；支持按点数/按花色排序、徽章左右调序，键盘 Space 出牌、D 弃牌、R 查看牌型谱与余牌、P 暂停、M 静音。",
    accent: "#047857",
    accentDark: "#34d399",
    accentAlt: "#d97706",
  },
  redline: {
    category: "action",
    saveMode: "hybrid",
    sessionHint: "4–10 分钟",
    highlights: ["3D 第一人称", "三把战术枪械", "爆头与子弹时间"],
    guide: "踏入采光中庭、落日栈桥与赤核禁室三大 3D 立体建筑竞技场！切换 MK-4 脉冲步枪、BREACH-12 破门霰弹与 RAIL-7 磁轨狙击，利用掩体与滑铲避开狙击激光，精准点射敌方头部触发双倍爆头暴击，开启子弹时间连杀并选配波间战地改装，击溃赤铁霸主首领。",
    controls: "桌面端点击锁定视角：WASD 移动、左键开火、右键开镜、Space 跳跃、Shift 滑铲、Q/E 子弹时间、R 换弹、1–3/滚轮切枪；移动端支持左摇杆 + 右滑屏瞄准与开火键。",
    accent: "#dc2626",
    accentDark: "#f87171",
    accentAlt: "#f59e0b",
  },
}

const FALLBACK_PROFILE: GameLobbyProfile = {
  category: "strategy",
  saveMode: "local",
  sessionHint: "随时开玩",
  highlights: ["即开即玩"],
  guide: "点击即可进入游玩，进度按游戏类型保存在云端或当前浏览器。",
  controls: "键鼠或触控操作，具体按键见游戏内说明。",
  accent: "#0284c7",
  accentDark: "#38bdf8",
  accentAlt: "#3b82f6",
}

export function profileOfGame(code: string): GameLobbyProfile {
  return GAME_PROFILES[code] ?? FALLBACK_PROFILE
}
