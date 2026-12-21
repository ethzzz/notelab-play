# notelab-play

NoteLab 独立游戏站仓库（Next.js App Router + Tailwind CSS v4），监听 `127.0.0.1:3011`，经 Nginx 承接 `/games` 游戏大厅与 `/play/*` 全部游戏页面，并与 `notelab-c` 共用同域 `notelab_c_session` Cookie 与 `/login?next=...` 实现 SSO 单点登录。

## 包含路由

- `/games` — 游戏中心大厅（支持游客浏览、分类筛选、进度聚合、SSO 账号态与主题切换）
- `/play/spire` — 爬塔尖塔（三幕制卡牌肉鸽）
- `/play/loot` — 摸金行动（搜刮撤离）
- `/play/bastion` — 星港防线（极简战术塔防）
- `/play/tactics` — 星棋弈阵（战术自走棋肉鸽）
- `/play/dungeon` — 地牢领主
- `/play/trpg` — AI 跑团
- `/play/thunder` — 雷霆战机
- `/play/vs` — 吸血鬼幸存者

## 本地开发

```bash
npm install
npm run dev       # http://127.0.0.1:3011/games
npm run typecheck # TypeScript 类型检查
npm run build     # 生产构建
```

## 生产发布

```bash
git push origin main
ssh myapp "/root/Notelab/notelab-java/ops/sync-deploy.sh notelab-play"
```

详细架构约定与 SSO / 跨仓契约见 [AGENTS.md](./AGENTS.md)。
