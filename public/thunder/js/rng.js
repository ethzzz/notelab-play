/**
 * 确定性随机数（mulberry32）
 * ------------------------------------------------------------------
 * 无头自测需要可复现：种子固定 → 掉落/弹幕/敌机行为完全一致。
 * 单例 rng 挂在 g.rng 上；所有玩法随机都必须走它，禁止直接 Math.random()
 * （仅纯视觉粒子抖动可用 Math.random，不影响逻辑断言）。
 */
export function createRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const rng = {
    seed: s,
    /** 重置到指定种子（自测复用） */
    reset(next) { s = (next >>> 0) || 0x9e3779b9; rng.seed = s; },
    /** [0,1) */
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** [a,b) */
    range(a, b) { return a + (b - a) * rng.next(); },
    /** 整数 [a,b] */
    int(a, b) { return a + Math.floor((b - a + 1) * rng.next()); },
    /** 概率命中 */
    chance(p) { return rng.next() < p; },
    /** 数组随机一项（不分配） */
    pick(arr) { return arr.length ? arr[Math.floor(rng.next() * arr.length)] : null; },
    /** 按权重表取索引：weights=[w0,w1,...] */
    weighted(weights) {
      let total = 0;
      for (let i = 0; i < weights.length; i++) total += weights[i];
      let r = rng.next() * total;
      for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
      return weights.length - 1;
    },
    /** 单位圆内随机方向（写入 out，避免返回新对象） */
    dir(out) {
      const a = rng.next() * Math.PI * 2;
      out.x = Math.cos(a); out.y = Math.sin(a);
      return out;
    },
  };
  return rng;
}
