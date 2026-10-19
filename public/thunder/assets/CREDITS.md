# 素材来源与许可（CREDITS）

> 红线 1：本项目只允许使用 **CC0 / 公有领域** 素材；任何采用的外部素材都必须在此登记
> （名称 / 作者 / 许可 / 来源 URL）。下载失败一律走程序化回退，**不得**使用来历不明或需署权/付费的资源。

## 总览（阶段 3 落实）

| 类别 | 来源 | 许可 | 文件位置 | 回退 |
|---|---|---|---|---|
| 机体 / 敌机 / 玩家激光 / ★道具 贴图（11 张 PNG） | Kenney · Space Shooter Redux | **CC0 1.0 Universal** | `assets/kenney/sprites|lasers|ui/` | 程序化霓虹矢量烘焙 |
| 21 个短音效（OGG） | Kenney · Sci-Fi Sounds 1.0 | **CC0 1.0 Universal** | `assets/kenney/audio/` | WebAudio 程序化合成（23 类配方） |
| 视差星空 / 星云 / 星球 / Boss 舰体 / 弹体 / 道具徽章 / UI | 本项目自有代码（Canvas 2D 矢量烘焙） | 本项目自有 | `js/art.js` | — |
| BGM（和弦循环） | 本项目自有代码（WebAudio 合成） | 本项目自有 | `js/audio.js` | 静音 |

两条路径由 `js/art.js` / `js/audio.js` 统一出口，逻辑层不感知素材来源（红线）；
任一素材加载/解码失败 → **整包或单项静默回退**，游戏照常运行（t15 断言覆盖）。

## 已采用素材登记表 · 图像（Kenney · Space Shooter Redux）

作者：Kenney Vleugels（www.kenney.nl） · 许可：CC0 1.0 Universal（<http://creativecommons.org/publicdomain/zero/1.0/>）
来源：<https://kenney.nl/assets/space-shooter-redux>（经 OpenGameArt 镜像下载校验：<https://opengameart.org/content/space-shooter-redux>）
许可原文：`assets/kenney/LICENSE-CC0.txt`

| 仓库内文件 | 原始文件 | 用途（逻辑键） |
|---|---|---|
| `sprites/ship_falcon.png` | `PNG/playerShip1_blue.png` | 猎鹰机体（重着色为机体蓝） |
| `sprites/ship_bastion.png` | `PNG/playerShip3_orange.png` | 堡垒机体（重着色为橙） |
| `sprites/ship_phantom.png` | `PNG/playerShip2_green.png` | 幻影机体（重着色为紫） |
| `sprites/en_grunt.png` | `PNG/Enemies/enemyBlack2.png` | 突击艇（dart，三关换色） |
| `sprites/en_dive.png` | `PNG/Enemies/enemyBlack5.png` | 俯冲刃（blade） |
| `sprites/en_sine.png` | `PNG/Enemies/enemyBlack3.png` | 游荡者（wing） |
| `sprites/en_aim.png` | `PNG/Enemies/enemyBlack4.png` | 狙击荚（pod） |
| `sprites/en_gun.png` | `PNG/Enemies/enemyBlack1.png` | 炮台机（turret） |
| `sprites/en_elite.png` | `PNG/ufoRed.png` | 精英哨卫（core） |
| `lasers/p_laser.png` | `PNG/Lasers/laserBlue16.png` | 玩家直线激光弹体 |
| `ui/star.png` | `PNG/Power-ups/star_gold.png` | ★ 分数道具 |

处理方式：加载后按「亮度 → 机体配色」三段重映射（`js/art.js` `packSprite`），
保留原贴图明暗结构、统一到本项目霓虹色板；Boss 舰体因原包无对应素材，仍为程序化绘制。

## 已采用素材登记表 · 音频（Kenney · Sci-Fi Sounds 1.0）

作者：Kenney Vleugels（www.kenney.nl） · 许可：CC0 1.0 Universal
来源：<https://kenney.nl/assets/sci-fi-sounds>（直链 `kenney_sci-fi-sounds.zip`，SHA 校验 unzip -t 通过）
许可原文：`assets/kenney/LICENSE-CC0-SFX.txt`

| 仓库内文件 | 原始文件 | 游戏音效名 |
|---|---|---|
| `audio/shot.ogg` | `laserSmall_000.ogg` | shot（猎鹰主武器） |
| `audio/shot_light.ogg` | `laserRetro_000.ogg` | shotLight（幻影主武器） |
| `audio/shot_heavy.ogg` | `laserLarge_000.ogg` | shotHeavy（堡垒主武器） |
| `audio/eshot.ogg` | `laserRetro_002.ogg` | eshot（敌弹） |
| `audio/hit.ogg` | `impactMetal_000.ogg` | hit（命中） |
| `audio/explode.ogg` | `explosionCrunch_000.ogg` | explode（小怪爆炸） |
| `audio/explode_big.ogg` | `lowFrequency_explosion_000.ogg` | explodeBig（精英/Boss 爆炸） |
| `audio/pickup.ogg` | `computerNoise_000.ogg` | pickup（道具拾取） |
| `audio/power.ogg` | `doorOpen_000.ogg` | power（武器升级） |
| `audio/missile.ogg` | `thrusterFire_000.ogg` | missile（追踪导弹） |
| `audio/chain.ogg` | `forceField_001.ogg` | chain（链式闪电） |
| `audio/shield.ogg` | `forceField_000.ogg` | shield（能量盾展开） |
| `audio/shield_break.ogg` | `forceField_003.ogg` | shieldBreak（护盾破碎） |
| `audio/hurt.ogg` | `impactMetal_002.ogg` | hurt（受击） |
| `audio/bomb.ogg` | `spaceEngineLarge_000.ogg` | bomb（保险发动） |
| `audio/warning.ogg` | `computerNoise_002.ogg` | warning（Boss 预警） |
| `audio/boss.ogg` | `spaceEngineLarge_002.ogg` | boss（Boss 登场/换阶段） |
| `audio/clear.ogg` | `doorOpen_001.ogg` | clear（过关） |
| `audio/gameover.ogg` | `spaceEngineLow_002.ogg` | gameover |
| `audio/ui.ogg` | `computerNoise_001.ogg` | ui / uiOk |
| `audio/deny.ogg` | `doorClose_001.ogg` | deny |

未列出的音效（coin 等）与全部 BGM 仍为 WebAudio 程序化合成；素材命中时 `play()` 优先播放素材，
否则回退合成配方（`js/audio.js`）。

## 程序化资产清单（无外部来源）

| 类别 | 实现 | 代码位置 |
|---|---|---|
| 6 种 Boss 舰体（装甲分层/霓虹描边/能量核心/炮管） | Canvas 2D 矢量烘焙 | `js/art.js` `bossSprite` |
| 弹体（orb/shell/shard/pellet/missile）、道具徽章（P/S/B/♥/◇） | 矢量 + 径向辉光烘焙 | `js/art.js` |
| 3 层视差星空 + 星云 + 星球 | seeded RNG 布点 + 离屏烘焙 | `js/art.js` `initBackground` |
| 23 类合成音效配方 + Am–F–C–G 和弦 BGM | WebAudio 振荡器/噪声/包络 | `js/audio.js` |
| CPU 光栅化器（开发工具，不入库） | Canvas2D 子集软件实现 + PNG 编解码 + TTF 字形光栅化 | `/tmp/th/raster/` |

## 下载与校验记录（2026-09-16）

- `kenney.nl/assets/space-shooter-redux` 直连 404（站点改版）→ 改用 OpenGameArt 镜像
  `SpaceShooterRedux.zip`（327 文件，含 `license.txt` 明示 CC0）→ `unzip -t` 校验通过。
- `kenney.nl` Sci-Fi Sounds 直链 zip（5,875,104 字节）断点续传下载完成 → `unzip -t` 校验通过。
- 仅抽取上表所列文件入库（图像 11 + 音频 21 + 许可 2），合计约 1.4 MB。
