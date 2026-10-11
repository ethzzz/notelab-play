import type { NextConfig } from "next";

// 2026-10-11（阶段 2）：/play/* 独立成 Next 应用，跑在 :3011，
// 由 nginx 把 `/play/` 与 `/play-static/` 分流到这里（主应用 :3010 不再处理这两个前缀）。
//
// assetPrefix 是 Multi-Zones 的必需项：两个 Next 应用在同一域名下，
// 各自产出的 /_next/static/* 路径会**互相覆盖**（hash 文件名相同也无法保证内容一致），
// 所以本应用的所有静态资源统一挂到 /play-static/ 下。
// ⚠️ Next 15+ 起不再需要额外的 rewrite 去转发 /play-static/_next/*（旧版才要）。
//
// nginx 侧对应配置：location ^~ /play-static/ { proxy_pass http://127.0.0.1:3011; }
const nextConfig: NextConfig = {
  assetPrefix: "/play-static",

  // 共享层是源码直引（exports 指向 .ts/.tsx，不产 dist），必须显式声明转译。
  transpilePackages: ["@notelab/shared"],

  // 旧的 /games/<game> → /play/<game> 的 308 仍留在**主应用**里：
  // 那些 URL 归 :3010 处理，若搬到这边会导致「重定向目标也在本应用」的自我跳转。
};

export default nextConfig;
