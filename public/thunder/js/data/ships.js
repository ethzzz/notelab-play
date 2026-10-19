/**
 * 三机体数据（选择界面 / 属性 / 主武器 5 级弹道表 / 副武器 / 保险）
 * ------------------------------------------------------------------
 * 弹道描述符在模块加载期一次性构造完毕（热路径零分配：开火只读表，不建对象）。
 * 角度约定：ang=0 为正上方（-y），vx = sin(ang)*speed，vy = -cos(ang)*speed。
 * 主武器 5 级：Lv1 单发 → Lv2 双直 → Lv3 双+斜 → Lv4 三+斜 → Lv5 三+宽斜+伤害提升。
 */
import { CFG } from '../config.js';

/** 由紧凑数组构造弹道表：[ox, oy, ang, dmgMul, speedMul, kind, life] */
function volley(list) {
  const out = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    out[i] = {
      ox: a[0] || 0, oy: a[1] || 0, ang: a[2] || 0,
      dmg: a[3] == null ? 1 : a[3],
      spd: a[4] == null ? 1 : a[4],
      kind: a[5] || 'shot',
      life: a[6] == null ? 1.6 : a[6],
    };
  }
  return out;
}

/** 5 级弹道生成器（三种风格共用“单→双→双+斜→三+斜→三+宽斜+加伤”骨架） */
function buildLevels(spec) {
  const lv = new Array(6);   // 索引 1..5（0 位留空，避免 lv-1 计算）
  const { gap, angA, angB, kind, dmg5, life } = spec;
  lv[1] = volley([[0, 0, 0, 1, 1, kind, life]]);
  lv[2] = volley([[-gap * 0.5, 0, 0, 1, 1, kind, life], [gap * 0.5, 0, 0, 1, 1, kind, life]]);
  lv[3] = volley([
    [-gap * 0.5, 0, 0, 1, 1, kind, life], [gap * 0.5, 0, 0, 1, 1, kind, life],
    [-gap * 0.5, 6, -angA, 0.85, 0.98, kind, life], [gap * 0.5, 6, angA, 0.85, 0.98, kind, life],
  ]);
  lv[4] = volley([
    [0, -2, 0, 1, 1.02, kind, life],
    [-gap, 2, 0, 0.95, 1, kind, life], [gap, 2, 0, 0.95, 1, kind, life],
    [-gap * 0.55, 8, -angA, 0.85, 0.98, kind, life], [gap * 0.55, 8, angA, 0.85, 0.98, kind, life],
  ]);
  lv[5] = volley([
    [0, -4, 0, dmg5, 1.04, kind, life],
    [-gap, 2, 0, dmg5 * 0.95, 1, kind, life], [gap, 2, 0, dmg5 * 0.95, 1, kind, life],
    [-gap * 0.6, 8, -angB, dmg5 * 0.8, 0.98, kind, life], [gap * 0.6, 8, angB, dmg5 * 0.8, 0.98, kind, life],
    [-gap * 1.15, 12, -angB * 1.5, dmg5 * 0.7, 0.95, kind, life], [gap * 1.15, 12, angB * 1.5, dmg5 * 0.7, 0.95, kind, life],
  ]);
  return lv;
}


/**
 * 霰弹专用等级表（堡垒）：主武器风格即“近程多弹丸”，故 Lv1 起就是扇形多丸，
 * 逐级加丸数 + 加张角；Lv5 附带伤害提升（与另两机的 Lv5 加伤规则一致）。
 * 结构仍对应任务书骨架：Lv1 基础 → Lv2 加宽 → Lv3 加斜 → Lv4 再加 → Lv5 宽斜+加伤。
 */
function buildShotgun(spec) {
  const lv = new Array(6);
  const { kind, life, dmg5 } = spec;
  const fan = (n, spread, dmg, oxSpread) => {
    const list = [];
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) : 0.5;
      list.push([(k - 0.5) * (oxSpread || 0), 0, (k - 0.5) * spread, dmg, 1, kind, life]);
    }
    return volley(list);
  };
  lv[1] = fan(3, 0.30, 1.0, 12);
  lv[2] = fan(5, 0.46, 1.0, 20);
  lv[3] = fan(7, 0.66, 1.0, 24);
  lv[4] = fan(9, 0.86, 1.02, 28);
  lv[5] = fan(11, 1.06, dmg5, 32);
  return lv;
}

export const SHIPS = {
  falcon: {
    id: 'falcon', name: '猎鹰', en: 'FALCON', role: '均衡型',
    speed: 5.5, hp: 3,
    color: '#4fc3f7', color2: '#e1f5fe', accent: '#0288d1',
    blurb: '蓝色直线激光 + 追踪导弹，攻守平衡，新手首选。',
    weaponName: '聚能直线激光',
    weaponDesc: 'Lv1 单发 → Lv5 三+宽斜，弹道集中、贯穿感强。',
    ending: '猎鹰的尾焰划过母舰残骸，前哨站的火光在星云里熄灭。',
    fireRate: 8.6,                 // 发/秒（Lv1 基准，随等级微调）
    bulletSpeed: 660,
    dmgBase: 1.0,
    volleys: buildLevels({ gap: 9, angA: 0.16, angB: 0.30, kind: 'laser', dmg5: 1.35, life: 1.5 }),
    rateByLv: [0, 1.00, 1.00, 1.04, 1.08, 1.14],
    sub: {
      id: 'missile', name: '追踪导弹', slot: 'S',
      desc: '每 2.0s 自动锁定最近敌机，命中溅射。',
      interval: [0, 2.0, 1.5, 1.05],          // 索引 = subLv
      dmg: [0, 3, 5, 7],
      count: [0, 1, 2, 2],
      color: '#ffca28',
    },
    bomb: {
      id: 'laserSweep', name: '激光横扫',
      desc: '巨型激光纵扫 2s：清除全屏敌弹并对沿途敌机造成高伤。',
      duration: 2.0, dmgPerSec: 130, width: 150, color: '#80d8ff',
    },
  },

  bastion: {
    id: 'bastion', name: '堡垒', en: 'BASTION', role: '重装型',
    speed: 3.8, hp: 5,
    color: '#ffb74d', color2: '#fff3e0', accent: '#ef6c00',
    blurb: '宽幅霰弹近程压制 + 正面能量盾反弹敌弹，血厚推进稳。',
    weaponName: '宽幅霰弹',
    weaponDesc: 'Lv1 三丸扇形 → Lv5 十一丸宽幅，近程压制、需前压。',
    ending: '堡垒顶住旗舰最后一轮齐射，装甲焦黑，航道却已洞开。',
    fireRate: 5.0,
    bulletSpeed: 600,
    dmgBase: 1.15,
    // 近程压制：射程 ≈ 600×0.72 ≈ 430px（约 0.54 屏高），需要堡垒主动前压
    volleys: buildShotgun({ kind: 'pellet', life: 0.72, dmg5: 1.28 }),
    rateByLv: [0, 1.00, 1.00, 1.02, 1.05, 1.08],
    sub: {
      id: 'shield', name: '正面能量盾', slot: 'S',
      desc: '机首展开能量盾，挡住并反弹正面敌弹。',
      duration: [0, 2.2, 3.0, 4.0],
      cooldown: [0, 6.0, 5.2, 4.4],
      arc: [0, 1.15, 1.35, 1.55],             // 半张角（弧度）
      color: '#ffe082',
    },
    bomb: {
      id: 'emp', name: 'EMP 新星',
      desc: '全屏电磁冲击波：高伤 + 消除全部敌弹，余波持续 3s。',
      duration: 3.0, dmg: 180, radius: 620, color: '#fff59d',
    },
  },

  phantom: {
    id: 'phantom', name: '幻影', en: 'PHANTOM', role: '高机动型',
    speed: 7.0, hp: 2,
    color: '#b388ff', color2: '#ede7f6', accent: '#5e35b1',
    blurb: '高射速双炮 + 链式闪电，纸薄但极快，高手向。',
    weaponName: '高射速双炮',
    weaponDesc: 'Lv1 双炮高射速 → Lv5 三+宽斜，弹幕覆盖、脆皮高伤。',
    ending: '幻影在雷区与激光之间穿行，旗舰核心炸开时它已在光年之外。',
    fireRate: 14.0,
    bulletSpeed: 700,
    dmgBase: 0.62,
    volleys: buildLevels({ gap: 10, angA: 0.12, angB: 0.24, kind: 'shot', dmg5: 1.4, life: 1.3 }),
    rateByLv: [0, 1.00, 1.02, 1.05, 1.09, 1.14],
    sub: {
      id: 'chain', name: '链式闪电', slot: 'S',
      desc: '电弧命中后在 3 个敌机间跳跃，伤害递减。',
      interval: [0, 2.6, 2.1, 1.6],
      dmg: [0, 4, 6, 9],
      jumps: [0, 3, 3, 4],
      range: [0, 210, 240, 270],
      color: '#e1bee7',
    },
    bomb: {
      id: 'timeStop', name: '时停力场',
      desc: '力场内敌弹减速至 0.3×，持续 4s，自身无敌。',
      duration: 4.0, timeScale: 0.3, color: '#ce93d8',
    },
  },
};

export const SHIP_IDS = ['falcon', 'bastion', 'phantom'];

export function shipOf(id) { return SHIPS[id] || SHIPS.falcon; }

/** 属性条归一化（选机界面）：速度/装甲按数值，火力/科技按设计定位标定 */
const SHIP_BARS = {
  falcon:  { speed: 0.79, armor: 0.60, power: 0.72, tech: 0.70 },
  bastion: { speed: 0.54, armor: 1.00, power: 0.86, tech: 0.82 },
  phantom: { speed: 1.00, armor: 0.40, power: 0.80, tech: 0.95 },
};
export function shipBars(id) {
  const s = shipOf(id);
  const b = SHIP_BARS[s.id] || SHIP_BARS.falcon;
  return {
    speed: b.speed, armor: b.armor, power: b.power, tech: b.tech,
  };
}

export function startState(id) {
  const s = shipOf(id);
  return {
    shipId: s.id, hp: s.hp, maxHp: s.hp,
    lives: CFG.lives.start, bombs: CFG.bombs.start,
    shields: CFG.shields.start, weaponLv: CFG.weapon.start, subLv: CFG.sub.start,
  };
}
