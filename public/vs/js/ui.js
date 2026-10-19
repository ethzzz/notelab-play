/**
 * UI：DOM 层 HUD + 弹窗（开始 / 说明 / 局外强化 / 升级三选一 / 宝箱 / 暂停 / 结算）
 * canvas 只负责世界绘制，UI 走 DOM，便于移动端排版与点击
 */
import { META_UPGRADES, metaCost } from './upgrades.js';
import { DIFFICULTIES, DIFFICULTY_IDS } from './data/difficulty-data.js';
import { iconHTML, wordmarkHTML, injectPixelCSS } from './art/uiart.js';

const $ = (id) => document.getElementById(id);
export const dom = {};
let iconSig = '';
let hudSig = '';
let lowFlag = false;
let wordDone = false;
let onDiff = null, onSound = null;

export function initUI(cb) {
  injectPixelCSS();
  const ids = ['hud', 'hpBar', 'hpFill', 'hpText', 'xpFill', 'timer', 'killBox', 'coinBox', 'lvlBadge', 'icons',
    'btnPause', 'bossBarWrap', 'bossName', 'bossFill', 'menuCoins', 'metaCoins', 'metaList', 'menuBest',
    'cardsWrap', 'chestIcon', 'chestTitle', 'chestDesc', 'resTitle', 'resSub', 'resList', 'pauseStats',
    'scrMenu', 'scrHelp', 'scrMeta', 'scrLevel', 'scrChest', 'scrPause', 'scrResult', 'diffWrap', 'btnSound'];
  for (const id of ids) dom[id] = $(id);
  const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  bind('btnStart', () => cb.onStart && cb.onStart());
  bind('btnMeta', () => cb.onMeta && cb.onMeta());
  bind('btnHelp', () => { showOnly('scrHelp'); });
  bind('btnHelpBack', () => { showOnly('scrMenu'); cb.onMenu && cb.onMenu(); });
  bind('btnMetaBack', () => cb.onMetaBack && cb.onMetaBack());
  bind('btnResume', () => cb.onResume && cb.onResume());
  bind('btnQuit', () => cb.onQuit && cb.onQuit());
  bind('btnAgain', () => cb.onAgain && cb.onAgain());
  bind('btnHome', () => cb.onHome && cb.onHome());
  bind('btnPause', () => cb.onPause && cb.onPause());
  bind('btnChestOk', () => cb.onChestOk && cb.onChestOk());
  bind('btnSound', () => { if (cb.onToggleSound) cb.onToggleSound(); });
  onDiff = cb.onDifficulty || null;
  onSound = cb.onToggleSound || null;
}

const SCREENS = ['scrMenu', 'scrHelp', 'scrMeta', 'scrLevel', 'scrChest', 'scrPause', 'scrResult'];
export function showOnly(id) { for (const s of SCREENS) if (dom[s]) dom[s].classList.toggle('hidden', s !== id); }
export function hideAllScreens() { for (const s of SCREENS) if (dom[s]) dom[s].classList.add('hidden'); }
export function setHudVisible(v) { if (dom.hud) dom.hud.classList.toggle('hidden', !v); }

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  return String((sec / 60) | 0).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}

/* ================= HUD ================= */
export function syncHud(g) {
  const p = g.player;
  if (!p) return;
  const hpR = Math.max(0, Math.min(1, p.hp / p.maxHp));
  const hpTxt = Math.max(0, Math.ceil(p.hp)) + '/' + p.maxHp;
  const sig = (hpR * 200 | 0) + '|' + hpTxt + '|' + (g.xp / g.xpNeed * 100 | 0) + '|' + g.level + '|' +
    (g.t | 0) + '|' + g.kills + '|' + g.coins;
  if (sig !== hudSig) {
    hudSig = sig;
    dom.hpFill.style.transform = 'scaleX(' + hpR + ')';
    dom.hpText.textContent = hpTxt;
    dom.xpFill.style.transform = 'scaleX(' + Math.min(1, g.xp / g.xpNeed) + ')';
    dom.lvlBadge.textContent = 'Lv.' + g.level;
    dom.timer.textContent = fmtTime(g.t);
    dom.killBox.textContent = '☠ ' + g.kills;
    dom.coinBox.textContent = '🪙 ' + g.coins;
  }
  // 低血量警告
  const low = hpR < 0.3;
  if (low !== lowFlag) { lowFlag = low; if (dom.hpBar) dom.hpBar.classList.toggle('low', low); }
  const b = g.boss;
  if (b && b.def && b.dying <= 0) {
    dom.bossBarWrap.classList.remove('hidden');
    dom.bossName.textContent = b.def.name || 'BOSS';
    dom.bossFill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, b.hp / b.maxHp)) + ')';
  } else if (!dom.bossBarWrap.classList.contains('hidden')) {
    dom.bossBarWrap.classList.add('hidden');
  }
  syncIcons(g);
}

function syncIcons(g) {
  const parts = [];
  for (const w of g.weapons) parts.push('w' + w.id + w.level);
  for (const id in g.passives) parts.push('p' + id + g.passives[id]);
  const sig = parts.join('|');
  if (sig === iconSig) return;
  iconSig = sig;
  const WE = g.deps.WEAPONS, PA = g.deps.PASSIVES;
  let html = '';
  for (const w of g.weapons) {
    const d = WE[w.id] || { icon: '❔', name: w.id };
    const maxed = w.level >= d.maxLevel;
    html += '<div class="ico' + (d.evolved ? ' evo' : '') + '" title="' + d.name + ' Lv.' + w.level + '">' +
      (iconHTML(w.id) || d.icon) + '<b>' + (d.evolved ? '★' : maxed ? 'MAX' : w.level) + '</b></div>';
  }
  for (const id in g.passives) {
    const d = PA[id] || { icon: '❔', name: id };
    html += '<div class="ico pass" title="' + d.name + ' Lv.' + g.passives[id] + '">' +
      (iconHTML(id) || d.icon) + '<b>' + g.passives[id] + '</b></div>';
  }
  dom.icons.innerHTML = html;
}

/* ================= 升级三选一 ================= */
export function showLevelUp(choices, onPick) {
  dom.cardsWrap.innerHTML = choices.map((c, i) =>
    '<div class="card ' + (c.cls || '') + '" data-i="' + i + '">' +
    '<div class="cIcon">' + (iconHTML(c.id) || c.icon) + '</div>' +
    '<div class="cBody">' +
    '<div class="cName">' + c.name + '</div>' +
    '<div class="cLv">' + c.lv + '</div>' +
    '<div class="cDesc">' + c.desc + '</div>' +
    '<div class="cTag">' + (c.tag || '') + '</div>' +
    '</div></div>').join('');
  showOnly('scrLevel');
  const cards = dom.cardsWrap.querySelectorAll ? dom.cardsWrap.querySelectorAll('.card') : [];
  for (const el of cards) {
    el.addEventListener('click', () => onPick(choices[+el.getAttribute('data-i')]));
  }
}

/* ================= 局外强化 ================= */
export function renderMetaShop(g, onBuy) {
  let html = '';
  for (const def of META_UPGRADES) {
    const lv = g.save.meta[def.id] || 0;
    const cost = metaCost(def, lv);
    let pips = '';
    for (let i = 0; i < def.max; i++) pips += '<span class="pip' + (i < lv ? ' on' : '') + '"></span>';
    const maxed = cost === null;
    const poor = !maxed && g.save.coins < cost;
    html += '<div class="metaRow">' +
      '<div class="mIcon">' + (iconHTML(def.id) || def.icon) + '</div>' +
      '<div class="mInfo"><div class="mName">' + def.name + ' <span style="color:#9fb0c4;font-size:11px">Lv.' + lv + '/' + def.max + '</span></div>' +
      '<div class="mDesc">' + def.desc + '</div>' +
      '<div class="pips">' + pips + '</div>' +
      '<div class="mDesc" style="color:#ffd54f">' + def.text(lv) + '</div></div>' +
      '<div class="buyBtn' + (maxed ? ' max' : poor ? ' poor' : '') + '" data-id="' + def.id + '">' +
      (maxed ? '已满级' : '🪙 ' + cost) + '</div></div>';
  }
  dom.metaList.innerHTML = html;
  dom.metaCoins.textContent = g.save.coins;
  const btns = dom.metaList.querySelectorAll ? dom.metaList.querySelectorAll('.buyBtn') : [];
  for (const el of btns) {
    el.addEventListener('click', () => onBuy(el.getAttribute('data-id')));
  }
}

/* ================= 开始页：难度三卡 + 音效开关 ================= */
export function renderDifficulty(g) {
  const prefs = g.prefs || { difficulty: 'normal', muted: false };
  if (dom.diffWrap) {
    const cur = prefs.difficulty;
    let html = '';
    for (const id of DIFFICULTY_IDS) {
      const d = DIFFICULTIES[id];
      const on = id === cur;
      html += '<div class="diffCard d-' + id + (on ? ' on' : '') + '" data-diff="' + id + '" style="border-color:' +
        (on ? d.border : 'rgba(255,255,255,.14)') + '">' +
        '<div class="dIcon">' + (iconHTML('diff_' + id) || d.icon) + '</div>' +
        '<div class="dName" style="color:' + (on ? d.color : '#c8d4e2') + '">' + d.name + '</div>' +
        '<div class="dDesc">' + d.detail + '</div></div>';
    }
    dom.diffWrap.innerHTML = html;
    const cards = dom.diffWrap.querySelectorAll ? dom.diffWrap.querySelectorAll('.diffCard') : [];
    for (const el of cards) {
      el.addEventListener('click', () => { if (onDiff) onDiff(el.getAttribute('data-diff')); });
    }
  }
  if (dom.btnSound) {
    const m = !!prefs.muted;
    dom.btnSound.innerHTML = (iconHTML(m ? 'soundOff' : 'soundOn') || (m ? '🔇' : '🔊')) + ' 音效：' + (m ? '关' : '开');
  }
}

export function renderMenu(g) {
  dom.menuCoins.textContent = g.save.coins;
  renderDifficulty(g);
  if (dom.menuWord && !wordDone) {
    wordDone = true;
    const wm = wordmarkHTML();
    if (wm) dom.menuWord.innerHTML = wm;
  }
  const s = g.save.stats;
  dom.menuBest.innerHTML = '已进行 ' + s.runs + ' 局 · 胜利 ' + s.wins + ' 次 · 最佳存活 ' +
    fmtTime(s.bestTime) + ' · 总击杀 ' + s.totalKills;
}

/* ================= 宝箱 ================= */
export function showChest(info) {
  const im = iconHTML(info.pix || 'chest');
  dom.chestIcon.innerHTML = im || '';
  if (!im) dom.chestIcon.textContent = info.icon || '🎁';
  dom.chestTitle.textContent = info.title || '获得宝箱';
  dom.chestDesc.innerHTML = (info.evolve
    ? '<div class="evoCard">' + (iconHTML(info.pix) || '') +
      '<div style="font-size:16px;font-weight:900;color:#ffd54f;letter-spacing:2px">' + (info.evoName || '超武') + '</div>' +
      '<div style="font-size:10px;color:#c9b3ff;letter-spacing:1px;margin-top:2px">EVOLUTION · 超武觉醒</div></div>'
    : '') + (info.desc || '');
  showOnly('scrChest');
}

/* ================= 暂停面板 ================= */
export function renderPauseStats(g) {
  if (!dom.pauseStats) return;
  const diffName = g.diff ? (g.diff.icon + ' ' + g.diff.name + '难度') : '';
  dom.pauseStats.innerHTML =
    (diffName ? '🔥 难度 <b style="float:right">' + diffName + '</b><br>' : '') +
    '⏱ 存活时间 <b style="float:right">' + fmtTime(g.t) + ' / 10:00</b><br>' +
    '☠ 击杀数 <b style="float:right">' + g.kills + '</b><br>' +
    '⭐ 等级 <b style="float:right">Lv.' + g.level + '</b><br>' +
    '🪙 本局金币 <b style="float:right">' + g.coins + '</b><br>' +
    '👹 场上敌人 <b style="float:right">' + g.enemies.length + '</b><br>' +
    '📈 FPS <b style="float:right">' + Math.round(g.fps) + '</b>';
}

/* ================= 结算 ================= */
export function showResult(g, res) {
  const rows = [
    ['存活时间', fmtTime(res.time)],
    ['击杀数', res.kills],
    ['达到等级', 'Lv.' + res.level],
    ['本局金币', '🪙 ' + res.coins],
    ['存档金币', '🪙 ' + g.save.coins],
    ['历史最佳存活', fmtTime(g.save.stats.bestTime)],
    ['累计击杀', g.save.stats.totalKills],
  ];
  if (g.diff) rows.splice(1, 0, ['难度', (g.diff.icon || '') + ' ' + g.diff.name]);
  if (res.revived) rows.push(['复活次数', res.revived]);
  if (res.evolves && res.evolves.length) rows.push(['武器进化', res.evolves.join('、')]);
  dom.resList.innerHTML = rows.map(r => '<div class="resRow"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
  dom.resTitle.textContent = res.win ? '胜 利 ！' : '你 死 了';
  dom.resTitle.className = 'resTitle ' + (res.win ? 'win' : 'lose');
  dom.resSub.textContent = res.win ? '你在暗夜中存活了整整 10 分钟' : '暗夜吞噬了你…再接再厉';
  showOnly('scrResult');
}
