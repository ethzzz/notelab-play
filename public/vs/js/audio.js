/**
 * 程序化音效（WebAudio 合成，零外部资源）
 * ------------------------------------------------------------------
 * 六类短音效：hit / pickup / levelup / chest / evolve / boss，单发时长 ≤ 0.25s。
 * 全部由振荡器 + 噪声缓冲 + 增益包络即时合成，不加载任何音频文件、不发任何网络请求。
 * 回退：无 window / 无 AudioContext / 创建失败（Node 无头自测、老浏览器、file:// 受限）
 *       → enabled=false，所有 playSfx 调用静默返回 false，绝不抛错。
 * 性能：高频音（hit/pickup）带节流；并发音硬上限；所有节点用完即断（stop + disconnect）。
 */
const THROTTLE = { hit: 0.07, pickup: 0.11, levelup: 0, chest: 0, evolve: 0, boss: 0 };
const MAX_VOICES = 14;

let ac = null, master = null, noiseBuf = null;
let enabled = false, muted = false, voices = 0;
const lastAt = { hit: -1, pickup: -1 };

/** 初始化（在用户首次交互后调用可绕过自动播放限制）；opts: { muted } */
export function initAudio(opts) {
  muted = !!(opts && opts.muted);
  if (ac) { applyMute(); return enabled; }
  try {
    const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) ||
      (typeof globalThis !== 'undefined' && globalThis.AudioContext);
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ac.destination);
    // 白噪声缓冲（0.25s）：打击/爆炸质感
    const len = Math.floor(ac.sampleRate * 0.25);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    enabled = true;
  } catch (e) {
    ac = null; master = null; enabled = false;
  }
  return enabled;
}

function applyMute() {
  try { if (master) master.gain.value = muted ? 0 : 0.5; } catch (e) { /* 静默 */ }
}

export function audioReady() { return enabled && !!ac; }
export function setMuted(v) { muted = !!v; applyMute(); return muted; }
export function isMuted() { return muted; }
/** 移动端/浏览器自动播放策略：首次交互时恢复上下文 */
export function resumeAudio() {
  try { if (ac && ac.state === 'suspended' && ac.resume) ac.resume(); } catch (e) { /* 静默 */ }
}

/* ---------------- 合成原语 ---------------- */
function env(g, t0, peak, dur) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.012, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

/** 单振荡器音：type/f0/f1(滑音)/dur/peak/delay */
function tone(o) {
  const t0 = ac.currentTime + (o.delay || 0);
  const dur = Math.min(0.25, o.dur || 0.1);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = o.type || 'square';
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
  env(g, t0, o.peak != null ? o.peak : 0.22, dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
  trackVoice(osc, g, dur);
}

/** 噪声打击：dur/peak/freq(带通中心)/q */
function noiseHit(o) {
  const t0 = ac.currentTime + (o.delay || 0);
  const dur = Math.min(0.25, o.dur || 0.06);
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ac.createBiquadFilter();
  bp.type = o.type || 'bandpass';
  bp.frequency.setValueAtTime(o.freq || 900, t0);
  if (o.freq1) bp.frequency.exponentialRampToValueAtTime(Math.max(60, o.freq1), t0 + dur);
  bp.Q.value = o.q || 1.1;
  const g = ac.createGain();
  env(g, t0, o.peak != null ? o.peak : 0.2, dur);
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(t0); src.stop(t0 + dur + 0.02);
  trackVoice(src, g, dur);
}

function trackVoice(node, gain, dur) {
  voices++;
  let released = false;
  // onended 与兜底定时器只允许释放一次，避免计数被重复扣减
  const release = () => {
    if (released) return;
    released = true;
    voices = Math.max(0, voices - 1);
    try { gain.disconnect(); } catch (e) { /* 静默 */ }
  };
  try { node.onended = release; } catch (e) { /* 静默 */ }
  if (typeof setTimeout === 'function') setTimeout(release, (dur + 0.15) * 1000);
}

/* ---------------- 六类音效 ---------------- */
const RECIPES = {
  hit() {                                            // 极短打击：噪声 + 下坠方波
    noiseHit({ dur: 0.045, peak: 0.13, freq: 1500, freq1: 500, q: 0.8 });
    tone({ type: 'square', f0: 320, f1: 150, dur: 0.05, peak: 0.07 });
  },
  pickup() {                                         // 双上行短音（宝石/拾取物/金币）
    tone({ type: 'triangle', f0: 780, dur: 0.05, peak: 0.13 });
    tone({ type: 'triangle', f0: 1180, dur: 0.06, peak: 0.11, delay: 0.045 });
  },
  levelup() {                                        // 三音琶音
    tone({ type: 'triangle', f0: 523, dur: 0.09, peak: 0.2 });
    tone({ type: 'triangle', f0: 659, dur: 0.09, peak: 0.2, delay: 0.07 });
    tone({ type: 'triangle', f0: 880, dur: 0.11, peak: 0.22, delay: 0.14 });
  },
  chest() {                                          // 低频闷响 + 金属闪光
    tone({ type: 'sine', f0: 180, f1: 90, dur: 0.12, peak: 0.24 });
    noiseHit({ dur: 0.14, peak: 0.1, freq: 2600, freq1: 1400, q: 1.6, delay: 0.03 });
    tone({ type: 'square', f0: 1046, dur: 0.07, peak: 0.09, delay: 0.09 });
  },
  evolve() {                                         // 上扫 + 噪声爆
    tone({ type: 'sawtooth', f0: 220, f1: 1320, dur: 0.24, peak: 0.16 });
    tone({ type: 'triangle', f0: 660, f1: 1760, dur: 0.22, peak: 0.12, delay: 0.02 });
    noiseHit({ dur: 0.2, peak: 0.09, freq: 700, freq1: 3200, q: 0.9 });
  },
  boss() {                                           // 低沉威胁：下坠锯齿 + 轰鸣
    tone({ type: 'sawtooth', f0: 150, f1: 48, dur: 0.25, peak: 0.26 });
    tone({ type: 'square', f0: 74, f1: 40, dur: 0.25, peak: 0.16, delay: 0.01 });
    noiseHit({ dur: 0.22, peak: 0.1, freq: 240, freq1: 90, q: 0.6, type: 'lowpass' });
  },
};

/** 播放音效；无音频环境/静音/节流中一律返回 false（不抛错） */
export function playSfx(name) {
  if (!enabled || muted || !ac) return false;
  const recipe = RECIPES[name];
  if (!recipe) return false;
  if (voices >= MAX_VOICES) return false;
  let t;
  try { t = ac.currentTime; } catch (e) { return false; }
  const th = THROTTLE[name];
  if (th) {
    if (lastAt[name] >= 0 && t - lastAt[name] < th) return false;
    lastAt[name] = t;
  }
  try { recipe(); } catch (e) { return false; }
  return true;
}

export function sfxNames() { return Object.keys(RECIPES); }
export function audioStats() { return { enabled, muted, voices, hasCtx: !!ac }; }
