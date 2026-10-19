/**
 * 音频：WebAudio 程序化合成（音效 + BGM）+ 素材播放接口（阶段3）+ 静音回退
 * ------------------------------------------------------------------
 * 红线4：无 window / 无 AudioContext / 创建失败（node 无头、老浏览器、file:// 受限）
 *        → enabled=false，所有 play()/bgm 调用静默返回 false，绝不抛错。
 * 纪律：高频音（射击/命中/爆炸）带节流；并发音硬上限；节点用完即断（stop + disconnect）。
 * BGM：简单和弦循环（Am–F–C–G）+ 低音琶音，前瞻调度，独立音量。
 */
const THROTTLE = {
  shot: 0.045, shotLight: 0.032, shotHeavy: 0.07, eshot: 0.055,
  hit: 0.05, explode: 0.055, explodeBig: 0.14, coin: 0.03,
};
const MAX_VOICES = 18;

/** Kenney「Sci-Fi Sounds」CC0 → 游戏音效名映射（文件在 assets/kenney/audio/） */
const AUDIO_PACK = {
  shot: 'assets/kenney/audio/shot.ogg',
  shotLight: 'assets/kenney/audio/shot_light.ogg',
  shotHeavy: 'assets/kenney/audio/shot_heavy.ogg',
  eshot: 'assets/kenney/audio/eshot.ogg',
  hit: 'assets/kenney/audio/hit.ogg',
  explode: 'assets/kenney/audio/explode.ogg',
  explodeBig: 'assets/kenney/audio/explode_big.ogg',
  pickup: 'assets/kenney/audio/pickup.ogg',
  power: 'assets/kenney/audio/power.ogg',
  missile: 'assets/kenney/audio/missile.ogg',
  chain: 'assets/kenney/audio/chain.ogg',
  shield: 'assets/kenney/audio/shield.ogg',
  shieldBreak: 'assets/kenney/audio/shield_break.ogg',
  hurt: 'assets/kenney/audio/hurt.ogg',
  bomb: 'assets/kenney/audio/bomb.ogg',
  warning: 'assets/kenney/audio/warning.ogg',
  boss: 'assets/kenney/audio/boss.ogg',
  clear: 'assets/kenney/audio/clear.ogg',
  gameover: 'assets/kenney/audio/gameover.ogg',
  ui: 'assets/kenney/audio/ui.ogg',
  deny: 'assets/kenney/audio/deny.ogg',
};

export function createAudio(env) {
  const opts = env || {};
  let ac = null, master = null, sfxBus = null, bgmBus = null, noiseBuf = null;
  let enabled = false, muted = false, volume = 0.6, bgmVol = 0.35;
  let voices = 0, plays = 0, dropped = 0;
  const lastAt = Object.create(null);
  let bgmTimer = null, bgmNext = 0, bgmStep = 0, bgmOn = false;
  const buffers = Object.create(null);          // Kenney CC0 素材解码后的 AudioBuffer

  const A = {
    get enabled() { return enabled; },
    get muted() { return muted; },
    mode: 'synth',
    packLoaded: false, packFailed: false, packCount: 0,

    init(o) {
      if (o) {
        if (typeof o.muted === 'boolean') muted = o.muted;
        if (typeof o.volume === 'number') volume = Math.max(0, Math.min(1, o.volume));
        if (typeof o.bgm === 'number') bgmVol = Math.max(0, Math.min(1, o.bgm));
      }
      if (ac) { applyVol(); return enabled; }
      try {
        const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) ||
          (typeof globalThis !== 'undefined' && globalThis.AudioContext);
        if (!AC) return false;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = muted ? 0 : 1;
        master.connect(ac.destination);
        sfxBus = ac.createGain(); sfxBus.gain.value = volume; sfxBus.connect(master);
        bgmBus = ac.createGain(); bgmBus.gain.value = bgmVol; bgmBus.connect(master);
        const len = Math.floor(ac.sampleRate * 0.3);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        enabled = true;
      } catch (e) { ac = null; master = null; enabled = false; }
      return enabled;
    },

    resume() { try { if (ac && ac.state === 'suspended' && ac.resume) ac.resume(); } catch (e) { /* 静默 */ } },
    setMuted(v) { muted = !!v; applyVol(); return muted; },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); applyVol(); return volume; },
    setBgmVolume(v) { bgmVol = Math.max(0, Math.min(1, v)); applyVol(); return bgmVol; },

    /** 播放音效；vol 为相对音量（0..1）。返回是否真的发声 */
    play(name, vol) {
      if (!enabled || muted || !ac) return false;
      if (buffers[name]) return A.playBuffer(name, vol);
      const recipe = RECIPES[name];
      if (!recipe) return false;
      if (voices >= MAX_VOICES) { dropped++; return false; }
      let t;
      try { t = ac.currentTime; } catch (e) { return false; }
      const th = THROTTLE[name];
      if (th) {
        const prev = lastAt[name];
        if (prev != null && t - prev < th) return false;
        lastAt[name] = t;
      }
      try { recipe(vol == null ? 1 : vol); plays++; } catch (e) { return false; }
      return true;
    },

    /** 注册素材音效（CC0 解码后的 buffer），注册后 play 优先走素材 */
    registerBuffer(name, buffer) { if (buffer) buffers[name] = buffer; },

    /**
     * 加载 Kenney「Sci-Fi Sounds」CC0 音效包（assets/kenney/audio/*.ogg）。
     * 无 AudioContext / fetch 失败 / 解码失败 → 返回 false，全部回退程序化合成（红线1/4）。
     */
    loadPack(base) {
      if (A.packLoaded || A.packFailed) return Promise.resolve(!!A.packLoaded);
      if (typeof fetch === 'undefined') { A.packFailed = true; return Promise.resolve(false); }
      if (!A.init()) { A.packFailed = true; return Promise.resolve(false); }
      const keys = Object.keys(AUDIO_PACK);
      return Promise.all(keys.map((name) =>
        fetch((base || '') + AUDIO_PACK[name])
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('http ' + r.status))))
          .then((ab) => new Promise((res) => {
            try { ac.decodeAudioData(ab, (buf) => res([name, buf]), () => res([name, null])); }
            catch (e) { res([name, null]); }
          }))
          .catch(() => [name, null])
      )).then((pairs) => {
        let ok = 0;
        for (const [name, buf] of pairs) { if (buf) { buffers[name] = buf; ok++; } }
        if (ok === keys.length) { A.packLoaded = true; A.mode = 'kenney+synth'; A.packCount = ok; return true; }
        // 部分缺失：已解码的仍可用，但标记失败以便 CREDITS/调试如实记录
        A.packFailed = true; A.packCount = ok;
        A.mode = ok > 0 ? 'kenney+synth' : 'synth';
        return ok > 0;
      });
    },
    playBuffer(name, vol) {
      if (!enabled || muted || !ac) return false;
      const buf = buffers[name];
      if (!buf) return false;
      try {
        const src = ac.createBufferSource();
        src.buffer = buf;
        const gn = ac.createGain();
        gn.gain.value = (vol == null ? 1 : vol) * 0.9;
        src.connect(gn); gn.connect(sfxBus);
        src.start();
        trackVoice(src, gn, buf.duration || 0.2);
        plays++;
        return true;
      } catch (e) { return false; }
    },

    /* ---- BGM：Am–F–C–G 循环（8 分音符琶音 + 长音铺底） ---- */
    startBgm() {
      if (!enabled || !ac || bgmOn) return false;
      bgmOn = true;
      bgmNext = ac.currentTime + 0.08;
      bgmStep = 0;
      if (typeof setInterval === 'function') {
        bgmTimer = setInterval(scheduler, 90);
        scheduler();
      }
      return true;
    },
    stopBgm() {
      bgmOn = false;
      if (bgmTimer != null && typeof clearInterval === 'function') clearInterval(bgmTimer);
      bgmTimer = null;
    },
    get bgmPlaying() { return bgmOn; },

    stats() { return { enabled, muted, voices, plays, dropped, bgm: bgmOn, buffers: Object.keys(buffers).length }; },
    names() { return Object.keys(RECIPES); },
  };

  function applyVol() {
    try {
      if (master) master.gain.value = muted ? 0 : 1;
      if (sfxBus) sfxBus.gain.value = volume;
      if (bgmBus) bgmBus.gain.value = bgmVol;
    } catch (e) { /* 静默 */ }
  }

  /* ---------------- 合成原语 ---------------- */
  function env(g, t0, peak, dur, attack) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t0 + (attack == null ? Math.min(0.012, dur * 0.22) : attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  function tone(o, bus, v) {
    const t0 = ac.currentTime + (o.delay || 0);
    const dur = Math.min(2.5, o.dur || 0.1);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(Math.max(20, o.f0), t0);
    if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
    env(g, t0, (o.peak != null ? o.peak : 0.2) * (v == null ? 1 : v), dur, o.attack);
    osc.connect(g); g.connect(bus || sfxBus);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
    trackVoice(osc, g, dur);
  }
  function noise(o, bus, v) {
    const t0 = ac.currentTime + (o.delay || 0);
    const dur = Math.min(1.2, o.dur || 0.06);
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 900, t0);
    if (o.freq1) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.freq1), t0 + dur);
    f.Q.value = o.q || 1.1;
    const g = ac.createGain();
    env(g, t0, (o.peak != null ? o.peak : 0.2) * (v == null ? 1 : v), dur, o.attack);
    src.connect(f); f.connect(g); g.connect(bus || sfxBus);
    src.start(t0); src.stop(t0 + dur + 0.03);
    trackVoice(src, g, dur);
  }
  function trackVoice(node, gain, dur) {
    voices++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      voices = voices > 0 ? voices - 1 : 0;
      try { gain.disconnect(); } catch (e) { /* 静默 */ }
    };
    try { node.onended = release; } catch (e) { /* 静默 */ }
    if (typeof setTimeout === 'function') setTimeout(release, (dur + 0.2) * 1000);
  }

  /* ---------------- BGM 调度 ---------------- */
  const CHORDS = [
    [220.0, 261.63, 329.63],   // Am
    [174.61, 220.0, 261.63],   // F
    [196.0, 261.63, 329.63],   // C（低八度取 G 根音感）
    [164.81, 246.94, 293.66],  // G/E 过渡
  ];
  const STEP = 0.16;            // 每步时长（约 94 BPM 的 8 分音符）
  function scheduler() {
    if (!bgmOn || !enabled || !ac) return;
    try {
      while (bgmNext < ac.currentTime + 0.35) {
        const bar = (bgmStep >> 3) % CHORDS.length;
        const idx = bgmStep & 7;
        const ch = CHORDS[bar];
        const t0 = bgmNext - ac.currentTime;
        // 琶音
        tone({ type: 'triangle', f0: ch[idx % ch.length] * 2, dur: 0.14, peak: 0.055, delay: t0 }, bgmBus);
        // 低音（每步一次，根音）
        if (idx % 2 === 0) tone({ type: 'sawtooth', f0: ch[0] * 0.5, dur: 0.22, peak: 0.05, delay: t0 }, bgmBus);
        // 每小节首拍铺底长音
        if (idx === 0) {
          for (let i = 0; i < ch.length; i++) {
            tone({ type: 'sine', f0: ch[i], dur: STEP * 7.4, peak: 0.028, delay: t0, attack: 0.25 }, bgmBus);
          }
          noise({ dur: 0.05, peak: 0.03, freq: 5200, q: 0.7, delay: t0 }, bgmBus);
        } else if (idx === 4) {
          noise({ dur: 0.045, peak: 0.022, freq: 4200, q: 0.8, delay: t0 }, bgmBus);
        }
        bgmStep++;
        bgmNext += STEP;
      }
    } catch (e) { /* 静默：BGM 失败不影响游戏 */ }
  }

  /* ---------------- 音效配方（12+ 类） ---------------- */
  const RECIPES = {
    shot(v) { tone({ type: 'square', f0: 880, f1: 320, dur: 0.055, peak: 0.055 }, null, v); },
    shotLight(v) { tone({ type: 'square', f0: 1250, f1: 620, dur: 0.035, peak: 0.04 }, null, v); },
    shotHeavy(v) {
      noise({ dur: 0.07, peak: 0.07, freq: 1400, freq1: 420, q: 0.7 }, null, v);
      tone({ type: 'sawtooth', f0: 260, f1: 110, dur: 0.075, peak: 0.05 }, null, v);
    },
    eshot(v) { tone({ type: 'triangle', f0: 420, f1: 200, dur: 0.05, peak: 0.035 }, null, v); },
    hit(v) {
      noise({ dur: 0.04, peak: 0.06, freq: 1800, freq1: 700, q: 0.9 }, null, v);
    },
    explode(v) {
      noise({ dur: 0.26, peak: 0.16, freq: 900, freq1: 90, q: 0.6 }, null, v);
      tone({ type: 'sawtooth', f0: 190, f1: 46, dur: 0.24, peak: 0.09 }, null, v);
    },
    explodeBig(v) {
      noise({ dur: 0.6, peak: 0.22, freq: 700, freq1: 60, q: 0.5 }, null, v);
      tone({ type: 'sawtooth', f0: 150, f1: 34, dur: 0.55, peak: 0.12 }, null, v);
      tone({ type: 'square', f0: 320, f1: 70, dur: 0.3, peak: 0.06, delay: 0.05 }, null, v);
    },
    coin(v) {
      tone({ type: 'triangle', f0: 1180, dur: 0.05, peak: 0.075 }, null, v);
      tone({ type: 'triangle', f0: 1760, dur: 0.07, peak: 0.06, delay: 0.045 }, null, v);
    },
    power(v) {
      tone({ type: 'square', f0: 520, f1: 1040, dur: 0.1, peak: 0.08 }, null, v);
      tone({ type: 'triangle', f0: 780, f1: 1560, dur: 0.12, peak: 0.06, delay: 0.06 }, null, v);
    },
    pickup(v) { tone({ type: 'triangle', f0: 900, f1: 1400, dur: 0.07, peak: 0.07 }, null, v); },
    missile(v) {
      noise({ dur: 0.18, peak: 0.07, freq: 600, freq1: 2400, q: 0.8 }, null, v);
      tone({ type: 'sawtooth', f0: 300, f1: 700, dur: 0.16, peak: 0.045 }, null, v);
    },
    chain(v) {
      noise({ dur: 0.14, peak: 0.08, freq: 3200, freq1: 900, q: 1.6 }, null, v);
      tone({ type: 'square', f0: 1500, f1: 480, dur: 0.12, peak: 0.05 }, null, v);
    },
    shield(v) { tone({ type: 'sine', f0: 320, f1: 720, dur: 0.22, peak: 0.09 }, null, v); },
    shieldBreak(v) {
      noise({ dur: 0.2, peak: 0.12, freq: 2600, freq1: 400, q: 0.7 }, null, v);
      tone({ type: 'triangle', f0: 900, f1: 240, dur: 0.2, peak: 0.08 }, null, v);
    },
    hurt(v) {
      tone({ type: 'sawtooth', f0: 300, f1: 90, dur: 0.22, peak: 0.12 }, null, v);
      noise({ dur: 0.16, peak: 0.1, freq: 500, freq1: 120, q: 0.6 }, null, v);
    },
    bomb(v) {
      tone({ type: 'sawtooth', f0: 90, f1: 900, dur: 0.5, peak: 0.14 }, null, v);
      noise({ dur: 0.75, peak: 0.2, freq: 400, freq1: 3200, q: 0.4 }, null, v);
      tone({ type: 'square', f0: 1400, f1: 200, dur: 0.5, peak: 0.07, delay: 0.35 }, null, v);
    },
    warning(v) {
      tone({ type: 'square', f0: 660, dur: 0.22, peak: 0.09 }, null, v);
      tone({ type: 'square', f0: 495, dur: 0.26, peak: 0.09, delay: 0.26 }, null, v);
    },
    boss(v) {
      tone({ type: 'sawtooth', f0: 70, f1: 180, dur: 0.9, peak: 0.13 }, null, v);
      noise({ dur: 1.0, peak: 0.1, freq: 300, freq1: 1200, q: 0.5 }, null, v);
    },
    clear(v) {
      const n = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < n.length; i++) tone({ type: 'triangle', f0: n[i], dur: 0.3, peak: 0.09, delay: i * 0.11 }, null, v);
    },
    gameover(v) {
      const n = [392, 329.63, 261.63, 196];
      for (let i = 0; i < n.length; i++) tone({ type: 'sawtooth', f0: n[i], dur: 0.42, peak: 0.09, delay: i * 0.2 }, null, v);
    },
    ui(v) { tone({ type: 'square', f0: 1200, dur: 0.03, peak: 0.04 }, null, v); },
    uiOk(v) {
      tone({ type: 'triangle', f0: 880, dur: 0.05, peak: 0.07 }, null, v);
      tone({ type: 'triangle', f0: 1320, dur: 0.07, peak: 0.06, delay: 0.05 }, null, v);
    },
    deny(v) { tone({ type: 'square', f0: 180, f1: 120, dur: 0.12, peak: 0.06 }, null, v); },
  };

  if (opts.autoInit !== false) A.init(opts);
  return A;
}

/** 便捷：node 无头下也能安全 import（不创建任何音频节点） */
export const AUDIO_PACK_NAMES = Object.keys(AUDIO_PACK);

export function createSilentAudio() {
  return {
    enabled: false, muted: true, mode: 'silent',
    init() { return false; }, resume() {}, setMuted(v) { return !!v; },
    setVolume(v) { return v; }, setBgmVolume(v) { return v; },
    play() { return false; }, playBuffer() { return false; }, registerBuffer() {},
    loadPack() { return Promise.resolve(false); },
    startBgm() { return false; }, stopBgm() {}, bgmPlaying: false,
    stats() { return { enabled: false, muted: true, voices: 0, plays: 0, dropped: 0, bgm: false, buffers: 0 }; },
    names() { return []; },
  };
}
