import type { NextConfig } from "next";

// notelab-play：/play/* 独立游戏台仓，跑在 127.0.0.1:3011，
// 由 nginx 把 `/play/`、`/play-static/` 以及各游戏素材前缀（`/spire/`、`/loot/`、`/bastion/`、`/tactics/`、`/vs/`、`/thunder/`）分流到这里。
//
// assetPrefix 是 Multi-Zones 的必需项：与 notelab-c（:3010）同域名，
// 各自产出的 /_next/static/* 路径会互相覆盖，所以本应用所有静态资源统一挂到 /play-static/ 下。
// ⚠️ Next 15+ 起不再需要额外的 rewrite 去转发 /play-static/_next/*。
const nextConfig: NextConfig = {
  assetPrefix: "/play-static",
};

export default nextConfig;
