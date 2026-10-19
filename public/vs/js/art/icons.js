/**
 * 16×16 像素图标：武器 / 被动 / 超武 / 局外强化（UI 与 HUD 共用一套）
 * 通过 bake.js 烘焙后以 data URL 注入 DOM（无 canvas 环境自动回退 emoji）。
 */
import { defineSprite } from './bake.js';

defineSprite('ico_wand', {
  pal: {
    b: '#8d6e63', C: '#b388ff', W: '#ffffff', o: '#241436',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '............C...',
        '...........CWC..',
        '..........CWWWC.',
        '...........CWC..',
        '............C...',
        '...........bb...',
        '..........bb....',
        '.........bb.....',
        '........bb......',
        '.......bb.......',
        '......bb........',
        '.....bb.........',
        '....bb..........',
        '...b............',
        '................',
      ],
    ], },
});

defineSprite('ico_whip', {
  pal: {
    w: '#ff8a65', o: '#5d2c1a',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '................',
        '....oooooo......',
        '...ow....wo.....',
        '..ow......wo....',
        '..w........w....',
        '..w........w....',
        '..w.........w...',
        '...w........w...',
        '....w.......w...',
        '.....ww.....w...',
        '.......ww..ww...',
        '.........www....',
        '..........w.....',
        '.........w......',
        '................',
      ],
    ], },
});

defineSprite('ico_knife', {
  pal: {
    o: '#263238', s: '#cfd8e3', S: '#ffffff', W: '#ffffff',
    b: '#6d4c41',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '................',
        '................',
        '...ooooooo......',
        '..bboSWssssso...',
        '..bboSssssso....',
        '...ooooooo......',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_garlic', {
  pal: {
    o: '#4e5d43', W: '#f4f1e4', d: '#c9c2a6', g: '#7cb342',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '................',
        '......gg........',
        '......gg........',
        '.....oWWo.......',
        '....oWWWWo......',
        '...oWWWWWWo.....',
        '...oWWWWWWo.....',
        '...oWdWWdWo.....',
        '...oWdWWdWo.....',
        '....oWWWWo......',
        '.....oooo.......',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_axe', {
  pal: {
    o: '#26221c', s: '#b0bec5', W: '#ffffff', b: '#8d6e63',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.....ooo........',
        '....oWWso.......',
        '...oWWWsso......',
        '...oWWsssboo....',
        '...oWssssboo....',
        '...oosssboo.....',
        '....osbboo......',
        '.....obbo.......',
        '.....obbo.......',
        '....obbo........',
        '....oo..........',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_bible', {
  pal: {
    o: '#1a237e', b: '#3949ab', W: '#f5f5f5', k: '#ffd54f',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '...oooooooo.....',
        '...obbbbbbo.....',
        '...obWWWWbo.....',
        '...obWkkWbo.....',
        '...obWkkWbo.....',
        '...obWkkWbo.....',
        '...obWWWWbo.....',
        '...obbbbbbo.....',
        '...oooooooo.....',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_holywand', {
  pal: {
    g: '#ffb300', k: '#ffd54f', W: '#ffffff', o: '#5d4300',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '...........k....',
        '..........kWk...',
        '.........kWWWk..',
        '..........kWk...',
        '...........k....',
        '..........gg....',
        '.........gg.....',
        '........gg......',
        '.......gg.......',
        '......gg........',
        '.....gg.........',
        '....gg..........',
        '...gg...........',
        '..g.............',
        '................',
      ],
    ], },
});

defineSprite('ico_thousandEdge', {
  pal: {
    s: '#fff176', S: '#ffffff', b: '#6d4c41',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '......S.........',
        '.....s.s........',
        '....s...s.......',
        '...s..s..s......',
        '..s..s.s..s.....',
        '..s.s.s.s.s.....',
        '..ss..s..ss.....',
        '......s.........',
        '.....bbb........',
        '....bbb.........',
        '...bb...........',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_corruptAura', {
  pal: {
    g: '#c0ca33', p: '#7b1fa2', e: '#ffeb3b', o: '#33691e',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '....gggg........',
        '..gg....gg......',
        '.g..pppp..g.....',
        '.g.pppppp.g.....',
        '.g.peppep.g.....',
        '.g.pppppp.g.....',
        '.g..pppp..g.....',
        '..gg....gg......',
        '....gggg........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_heart', {
  pal: {
    o: '#4a0d12', R: '#e53935', W: '#ff8a80',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '................',
        '...oo....oo.....',
        '..oRRo..oRRo....',
        '..oRWRRRRRRo....',
        '..oRRRRRRRRo....',
        '...oRRRRRRo.....',
        '....oRRRRo......',
        '.....oRRo.......',
        '......oo........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_heartCross', {
  pal: {
    o: '#4a0d12', R: '#e53935', W: '#ffffff',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '................',
        '...oo....oo.....',
        '..oRRo..oRRo....',
        '..oRRRWWRRRo....',
        '..oRRWWWWRRo....',
        '...oRWWWWRo.....',
        '....oRRRRo......',
        '.....oRRo.......',
        '......oo........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_hourglass', {
  pal: {
    b: '#8d6e63', k: '#ffd54f', o: '#3e2723',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '..oooooooo......',
        '..okkkkkko......',
        '...okkkko.......',
        '....okko........',
        '.....kk.........',
        '....okko........',
        '...okkko........',
        '..okkkkko.......',
        '..oooooooo......',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_boot', {
  pal: {
    b: '#5d4037', B: '#8d6e63', o: '#26170f', W: '#eceff1',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '..W.............',
        '.WW......obb....',
        'WW.......obb....',
        '.W.......obb....',
        '.........obb....',
        '.........obbo...',
        '........obbbo...',
        '........obbbo...',
        '.......obbbbo...',
        '.......oooooo...',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_ring', {
  pal: {
    p: '#b388ff', P: '#7c4dff', o: '#311b92',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '....pppp........',
        '..pp....pp......',
        '.p...PP...p.....',
        '.p..P..P..p.....',
        '.p..P..P..p.....',
        '.p...PP...p.....',
        '..pp....pp......',
        '....pppp........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_arrow', {
  pal: {
    c: '#4dd0e1', C: '#b2ebf2', o: '#006064',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '......c.........',
        '.....cCc........',
        '..cc.cCc.cc.....',
        '.c..cCcCc..c....',
        '..cc.cCc.cc.....',
        '.....cCc........',
        '......c.........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_swords', {
  pal: {
    s: '#cfd8e3', S: '#ffffff', b: '#6d4c41', g: '#ffd54f',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.S..........S...',
        '.ss........ss...',
        '..ss......ss....',
        '...ss....ss.....',
        '....ss..ss......',
        '.....ssss.......',
        '.....ssss.......',
        '....gs..sg......',
        '...b......b.....',
        '..b........b....',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_star', {
  pal: {
    k: '#ffd54f', W: '#fff8e1', o: '#5d4300',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.......k........',
        '......kWk.......',
        '.....kWWWk......',
        '....kWWWWWk.....',
        '.....kWWWk......',
        '......kWk.......',
        '.......k........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_skull', {
  pal: {
    o: '#263238', w: '#eceff1', e: '#ff1744', r: '#546e7a',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '....oooooo......',
        '...owwwwwwo.....',
        '...oweewweo.....',
        '...owwwwwwo.....',
        '....owrrwo......',
        '....owwwwo......',
        '.....oooo.......',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});



/* ============ 第三轮新增图标（新武器/新被动/拾取物/难度/音效） ============ */

defineSprite('ico_nova', {
  pal: {
    o: '#062a33', C: '#6ee7ff', W: '#e8fbff',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.....oooooo.....',
        '...ooCCCCCCoo...',
        '..oCC......CCo..',
        '.oCC..WWW...CCo.',
        '.oC...WWW....Co.',
        '.oC..WWWW....Co.',
        '.oC....WW....Co.',
        '.oC...WW.....Co.',
        '.oC..WW......Co.',
        '.oCC..W.....CCo.',
        '..oCC......CCo..',
        '...ooCCCCCCoo...',
        '.....oooooo.....',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_boomerang', {
  pal: {
    o: '#241505', s: '#c98f2b', S: '#ffd54f',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.oo..........oo.',
        '.oSo........oSo.',
        '.oSso......osso.',
        '..oSso....osso..',
        '...oSso..osso...',
        '....oSsoosso....',
        '.....oSsSo......',
        '......oSSo......',
        '.......oo.......',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_thunderWrath', {
  pal: {
    o: '#1c0b30', C: '#c9a2ff', W: '#ffffff',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.....oooooo.....',
        '...ooCCCCCCoo...',
        '..oCC......CCo..',
        '.oCC..WWW...CCo.',
        '.oC..WWWW....Co.',
        '.oC..WWWW....Co.',
        '.oC....WW....Co.',
        '.oC...WW.....Co.',
        '.oC..WWW.....Co.',
        '.oCC..W.....CCo.',
        '..oCC......CCo..',
        '...ooCCCCCCoo...',
        '.....oooooo.....',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_bladeFan', {
  pal: {
    o: '#2b2405', S: '#fff59d', s: '#d9c24a',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.......oo.......',
        '......oSSo......',
        '.oo...oSSo...oo.',
        '.oSSo.oSSo.oSSo.',
        '..oSSooSSooSSo..',
        '...oSSSSSSSSo...',
        '....oSSSSSSo....',
        '.....oSSSSo.....',
        '......oSSo......',
        '.......oo.......',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_crit', {
  pal: {
    o: '#8a5a00', W: '#ffd54f', C: '#ffb300', K: '#ffffff',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '.......oo.......',
        '.......WW.......',
        '......oWWo......',
        '..o...oWWo...o..',
        '...o.oWWWWo.o...',
        '....oWWCCWWo....',
        '.ooWWCCKKCCWWoo.',
        '.ooWWCCKKCCWWoo.',
        '....oWWCCWWo....',
        '...o.oWWWWo.o...',
        '..o...oWWo...o..',
        '......oWWo......',
        '.......WW.......',
        '.......oo.......',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_vamp', {
  pal: {
    o: '#2a0508', R: '#c62828', W: '#ffffff',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '...oooooooooo...',
        '..oRRRRRRRRRRo..',
        '..oRRRRRRRRRRo..',
        '..oRWWRRRRWWRo..',
        '..oRRWWRRWWRRo..',
        '..oRRRWWWWRRRo..',
        '..oRRRRWWRRRRo..',
        '...oRRRRRRRRo...',
        '....oRRRRRRo....',
        '......oRRo......',
        '.......oo.......',
        '.......RR.......',
        '......oRRo......',
        '.......oo.......',
        '................',
      ],
    ], },
});

defineSprite('ico_magnet', {
  pal: {
    o: '#20101a', R: '#e05252', S: '#cfd8e3',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '...oooo..oooo...',
        '..oRRRRooRRRRo..',
        '..oRRRRooRRRRo..',
        '..oRRRRooRRRRo..',
        '..oRRRRooRRRRo..',
        '..oSSSSooSSSSo..',
        '..oSSSSooSSSSo..',
        '...oSSooooSSo...',
        '....oSSSSSSo....',
        '.....oooooo.....',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_bomb', {
  pal: {
    o: '#101010', b: '#37474f', B: '#78909c', g: '#ffd54f',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '..........oo....',
        '.........oggo...',
        '........oo......',
        '.....ooo........',
        '....obbbbo......',
        '...obBBBbbo.....',
        '...obBBBbbo.....',
        '...obbbbbo......',
        '....obbbo.......',
        '.....ooo........',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_diff_normal', {
  pal: {
    o: '#0d2b26', M: '#8fe3d4',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.....oooooo.....',
        '...ooMMMMMMoo...',
        '..oMMMMMMMMMo...',
        '.oMMMMMMMMMMo...',
        '.oMMMMMMMMo.....',
        '.oMMMMMMMo......',
        '.oMMMMMMo.......',
        '.oMMMMMMo.......',
        '.oMMMMMMMo......',
        '.oMMMMMMMMo.....',
        '.oMMMMMMMMMMo...',
        '..oMMMMMMMMMo...',
        '...ooMMMMMMoo...',
        '.....oooooo.....',
        '................',
      ],
    ], },
});

defineSprite('ico_diff_hard', {
  pal: {
    o: '#3a1505', R: '#ff7043', Y: '#ffd54f',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '.......o........',
        '......oRo.......',
        '.....oRRo....o..',
        '.....oRRo...oRo.',
        '....oRRRRo..oRo.',
        '....oRRRRo.oRRo.',
        '...oRRRRRRooRRo.',
        '...oRRYYRRRRRRo.',
        '..oRRYYYYRRRRo..',
        '..oRYYYYYYRRRo..',
        '..oRYYYYYYRRRo..',
        '...oYYYYYYRRo...',
        '....oYYYYYo.....',
        '.....ooooo......',
        '................',
      ],
    ], },
});

defineSprite('ico_diff_hell', {
  pal: {
    o: '#2a0505', R: '#ff5252', e: '#1a0000', r: '#b71c1c',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '....oooooooo....',
        '...oRRRRRRRRo...',
        '..oRRRRRRRRRRo..',
        '..oReeRRRReeRo..',
        '..oReeRRRReeRo..',
        '..oRRRRrrRRRRo..',
        '...oRRrrrrRRo...',
        '...oRRRRRRRRo...',
        '....oRrRRrRo....',
        '....oRRRRRRo....',
        '.....oooooo.....',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_sound_on', {
  pal: {
    o: '#101820', W: '#cfd8e3', s: '#8fe3d4',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '...oo...........',
        '..oWWo....s.....',
        '..oWWWo..s.s....',
        '.ooWWWWo.s..s...',
        '.ooWWWWo.s..s...',
        '..oWWWo..s.s....',
        '..oWWo....s.....',
        '...oo...........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

defineSprite('ico_sound_off', {
  pal: {
    o: '#101820', W: '#cfd8e3', R: '#ff5252',
  },
  outline: 'o', ss: 2, dw: 1, fps: 1,
  anims: { idle: [
      [
        '................',
        '...oo...........',
        '..oWWo....R..R..',
        '..oWWWo....RR...',
        '.ooWWWWo...RR...',
        '.ooWWWWo...RR...',
        '..oWWWo....RR...',
        '..oWWo....R..R..',
        '...oo...........',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
    ], },
});

/** 游戏内 id → 图标精灵名（UI/HUD/卡片/局外强化共用） */
export const ICON_OF = {
  wand: 'ico_wand', whip: 'ico_whip', knife: 'ico_knife', garlic: 'ico_garlic', axe: 'ico_axe', bible: 'ico_bible',
  holywand: 'ico_holywand', thousandEdge: 'ico_thousandEdge', corruptAura: 'ico_corruptAura',
  might: 'ico_heart', cooldown: 'ico_hourglass', move: 'ico_boot', area: 'ico_ring', proj: 'ico_arrow', vitality: 'ico_heartCross',
  atk: 'ico_swords', hp: 'ico_heart', spd: 'ico_boot', revive: 'ico_star',
  coin: 'coin', chest: 'chest', skull: 'ico_skull',
  nova: 'ico_nova', boomerang: 'ico_boomerang', thunderWrath: 'ico_thunderWrath', bladeFan: 'ico_bladeFan',
  crit: 'ico_crit', vamp: 'ico_vamp', magnet: 'ico_magnet', bomb: 'ico_bomb',
  diff_normal: 'ico_diff_normal', diff_hard: 'ico_diff_hard', diff_hell: 'ico_diff_hell',
  soundOn: 'ico_sound_on', soundOff: 'ico_sound_off',
};
export function iconSpriteName(id) { return ICON_OF[id] || null; }
