# notelab-play

NoteLab C 端游戏台独立仓库（Next.js App Router + Tailwind CSS v4），监听 `127.0.0.1:3011`，经 Nginx 以 `/play/*` 前缀对外提供服务。

## 包含游戏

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
npm run dev       # http://127.0.0.1:3011/play/spire
npm run typecheck # TypeScript 类型检查
npm run build     # 生产构建
```

## 生产发布

```bash
git push origin main
ssh myapp "/root/Notelab/notelab-java/ops/sync-deploy.sh notelab-play"
```

详细架构约定与跨仓契约见 [AGENTS.md](./AGENTS.md)。
