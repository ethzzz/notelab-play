import type { NextConfig } from "next";

// notelab-play：独立游戏站（游戏大厅 /games + 8 款游戏本体 /play/*），监听 127.0.0.1:3011。
// 由 nginx 将 `/games`、`/play/`、`/play-static/` 以及各游戏素材前缀（`/spire/`、`/loot/`、`/bastion/`、`/tactics/`、`/vs/`、`/thunder/`）分流到此。
//
// assetPrefix 是 Multi-Zones 的必需项：与 notelab-c（:3010）同域，隔离静态资源命名空间避免 chunk 覆盖。
const nextConfig: NextConfig = {
  assetPrefix: "/play-static",

  async redirects() {
    return [
      // 历史旧游戏路径 308 兜底到 /play/*
      { source: "/games/spire", destination: "/play/spire", permanent: true },
      { source: "/games/vs", destination: "/play/vs", permanent: true },
      { source: "/games/thunder", destination: "/play/thunder", permanent: true },
      { source: "/games/dungeon", destination: "/play/dungeon", permanent: true },
      { source: "/games/trpg", destination: "/play/trpg", permanent: true },
      { source: "/games/trpg/play", destination: "/play/trpg/play", permanent: true },
      // 历史工具旧前缀 308 回到 notelab-c 的 /tools/*
      { source: "/games/utils", destination: "/tools", permanent: true },
      { source: "/games/utils/", destination: "/tools", permanent: true },
      { source: "/games/utils/translate", destination: "/tools/translate", permanent: true },
      { source: "/games/utils/flashcards", destination: "/tools/flashcards", permanent: true },
      { source: "/games/utils/excerpts", destination: "/tools/excerpts", permanent: true },
      { source: "/games/utils/snippets", destination: "/tools/snippets", permanent: true },
      { source: "/games/utils/habits", destination: "/tools/habits", permanent: true },
    ];
  },
};

export default nextConfig;
