# notelab-play —— C 端游戏台独立仓库

> 本文件只写「本仓特有、不知道就会出错」的信息。全局规范（服务器、纪律、提交格式）见根 `../AGENTS.md`。
> 🎨 **统一 UI 与高级布局规范**：本仓已同步内置 Skill [`.agents/skills/haolo-ui-layout/SKILL.md`](./.agents/skills/haolo-ui-layout/SKILL.md)（唯一编辑真源在 `notelab-c`，改真源后跑 `notelab-c/ops/sync-skills.ps1` 同步）。新建页面或调整布局/配色/动效前必读（对外品牌统一 **Haolo Space**）。

## 定位

完全独立的 NoteLab 游戏站（Next.js App Router）：**游戏大厅 `/games` + 8 款游戏本体 `/play/*`**（原位于 `notelab-c`，2026-12-21 完整拆分为独立 Git 仓库）。
`notelab-c`（`:3010`）不再包含任何游戏大厅或游戏页面，仅保留指向 `/games` 的跨应用原生入口；两端同域分前缀协作，通过共享 `notelab_c_session` Cookie + C 端统一登录页（`/login?next=...`）实现 SSO 单点登录。

| 项 | 值 |
|---|---|
| 服务器目录 | `/root/Notelab/notelab-play` |
| pm2 进程 | `notelab-play` |
| 端口 | **127.0.0.1:3011** |
| nginx 前缀 | `/games`、`/play/`、`/play-static/`、`/spire/`、`/loot/`、`/bastion/`、`/tactics/`、`/vs/`、`/thunder/` |
| GitHub | `git@github.com:ethzzz/notelab-play.git`（main） |
| 静态资源隔离 | `next.config.ts` 强制设置 `assetPrefix: "/play-static"`（与 `notelab-c` 同域 Multi-Zones 必需） |

## 路由清单

| 路径 | 内容 | 备注 |
|---|---|---|
| `/` | 跳转 `/games` | 本地开发或裸访问默认落大厅 |
| `/games` | 游戏中心大厅 | 套 `GamesShell`（顶栏、主题切换、SSO 账号态、返回 NoteLab 入口），允许游客浏览 |
| `/play/spire` | 爬塔尖塔（三幕制） | 套 `PlayShell` 全屏游戏台，消费 `/api/c/spire/content` 与 `public/spire/` |
| `/play/loot` | 摸金行动 | 消费 `/api/c/loot/content` 与 `public/loot/` |
| `/play/bastion` | 星港防线（战术塔防） | 消费 `public/bastion/` WebP 素材，云端/本地双轨存档 |
| `/play/tactics` | 星棋弈阵（自走棋肉鸽） | 消费 `public/tactics/` WebP 素材，云端/本地双轨存档 |
| `/play/dungeon` | 地牢领主 | 服务端校验与进度存档 |
| `/play/trpg` `/play/trpg/play` | AI 跑团 | 剧本选择与流式跑团游玩 |
| `/play/thunder` | 雷霆战机 | iframe 内嵌 `public/thunder/index.html` |
| `/play/vs` | 吸血鬼幸存者 | iframe 内嵌 `public/vs/index.html` |

## SSO 统一登录与内部共享层（`src/shared/`）

- 本仓所需的 C 端基础工具已内收至 `src/shared/`（路径别名 `@shared/*`），包含 `api`、`auth`、`gameAccess`、`gameSave`、`games`、`track`、`theme`、`themes`、`community` 与 `ui/` 组件。
- **SSO 约定**：
  - 认证完全复用 NoteLab C 端体系（同域 `notelab_c_session` Cookie + `/api/c/auth/*`），本仓不维护独立的登录页或账号库；
  - 大厅 `/games` 允许游客浏览；按 B 端「游戏登录管理」动态开关控制需登录的游戏，未登录时由 `RequireAuth` / `useRequireAuth` 统一调用 `redirectToSsoLogin()` 整页跳往 `/login?next=<当前路径>`，登录完成后由 `notelab-c` 的 `/login` 自动回跳；
  - ⚠️ **跨应用链接红线**：所有跳往 `notelab-c` 路由（`/`、`/login`、`/me`、`/community*`）的链接**必须使用原生 `<a>`**，绝不能用 Next `<Link>`（本仓没有这些路由，软导航会 404）。只有 `/games` ↔ `/play/*` 站内跳转可用 `<Link>`。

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
