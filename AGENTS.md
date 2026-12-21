# notelab-play —— C 端游戏台独立仓库

> 本文件只写「本仓特有、不知道就会出错」的信息。全局规范（服务器、纪律、提交格式）见根 `../AGENTS.md`。

## 定位

承载 NoteLab 全部 8 款 H5 / Roguelike / 跑团游戏的独立 Next.js App Router 应用（原位于 `notelab-c/apps/play`，2026-12-21 拆分为独立 Git 仓库）。
游戏大厅（`/games`）与账号登录（`/login`）仍在 `notelab-c`（`:3010`），两者同域分前缀协作、共享 `notelab_c_session` Cookie。

| 项 | 值 |
|---|---|
| 服务器目录 | `/root/Notelab/notelab-play` |
| pm2 进程 | `notelab-play` |
| 端口 | **127.0.0.1:3011** |
| nginx 前缀 | `/play/`、`/play-static/`、`/spire/`、`/loot/`、`/bastion/`、`/tactics/`、`/vs/`、`/thunder/` |
| GitHub | `git@github.com:ethzzz/notelab-play.git`（main） |
| 静态资源隔离 | `next.config.ts` 强制设置 `assetPrefix: "/play-static"`（与 `notelab-c` 同域 Multi-Zones 必需） |

## 路由清单

| 路径 | 游戏 | 备注 |
|---|---|---|
| `/play/spire` | 爬塔尖塔（三幕制） | 消费 B 端下发配置（`/api/c/spire/content`）与 `public/spire/` 素材 |
| `/play/loot` | 摸金行动 | 消费 B 端下发配置（`/api/c/loot/content`）与 `public/loot/` 素材 |
| `/play/bastion` | 星港防线（战术塔防） | 消费 `public/bastion/` WebP 素材，支持云端/本地双轨存档 |
| `/play/tactics` | 星棋弈阵（自走棋肉鸽） | 消费 `public/tactics/` WebP 素材，支持云端/本地双轨存档 |
| `/play/dungeon` | 地牢领主 | 服务端校验与进度存档 |
| `/play/trpg` `/play/trpg/play` | AI 跑团 | 剧本选择与流式跑团游玩 |
| `/play/thunder` | 雷霆战机 | iframe 内嵌 `public/thunder/index.html` |
| `/play/vs` | 吸血鬼幸存者 | iframe 内嵌 `public/vs/index.html` |

## 内部共享层（`src/shared/`）

拆仓后不再依赖外部 workspace 包，本仓所需的 C 端基础工具已内收至 `src/shared/`（路径别名 `@shared/*`）：
- `api.ts` / `auth.ts` / `gameAccess.ts` / `gameSave.ts` / `track.ts`
- `ui/`: `RequireAuth.tsx`、`TrackPageView.tsx`、`TypingText.tsx`、`modal.tsx`、`confirm.tsx`

⚠️ **跨端跳登录页红线**：`/login` 位于 `notelab-c`，本应用没有 `/login` 路由，因此 `RequireAuth.tsx` 必须使用 `window.location.replace("/login")` 整页跳转，绝不能改用 `next/navigation` 的 `router.replace`。

## 与后端 / B 端的跨仓契约

1. **素材扫盘目录**：`notelab-java` 的 `AppConfig.spireAssetRoot()`（默认 `/root/Notelab/notelab-play/public/spire`）和 `lootAssetRoot()`（默认 `/root/Notelab/notelab-play/public/loot`）直接扫本仓 `public/` 供 B 端工坊选择。新增素材放进 `public/` 并部署本仓后，`pm2 restart notelab-play` 即可生效。
2. **新增/下线游戏时**：需同步更新 `notelab-c/packages/shared/games.ts`（以及 `notelab-c/src/features/games/catalog.ts`），否则 `/games` 大厅与 `/me` 个人页不会列出该游戏。
3. **爬塔槽位 key 与地图 JSON 结构**：`lib/spire-assets.ts`、`lib/spire-maps.ts` 与 `notelab-b` 的工坊注册表为隐式跨端契约，不可单边改名。

## 构建与发布

```bash
# 本地改完提交推送
git push origin main
# 服务器同步 + 隔离构建 + 重启 + 探活
bash ../notelab-java/ops/sync-notelab-play.sh
# 或直连服务器
ssh myapp "/root/Notelab/notelab-java/ops/sync-deploy.sh notelab-play"
```

- **不要在 `/root/Notelab/notelab-play` 手改代码**：服务器是只读部署目标，工作区脏会被 `sync-deploy.sh` 拒绝。
- **只用 npm，不要用 pnpm**。
- `public/**` 变动虽无需改代码，但 Next 启动时索引静态文件，需重启 `notelab-play`。
