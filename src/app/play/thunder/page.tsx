"use client"
// 雷霆战机：C 端包装页（登录墙由 thunder/layout.tsx 挂 RequireAuth，与 /vs 同款）。
//
// 游戏本体是**零构建静态 H5**（原生 ESM + Canvas 2D，480×800 竖版），代码在
// `apps/play/public/thunder/` —— 2026-10-19 从独立仓 `thunder-h5` 并入本仓，
// 此前由 nginx 直接从 `/var/www/thunder` 静态服务（那份副本已删）。
//
// ⚠️ iframe 用 `/thunder/index.html` 而不是 `/thunder/`：Next 的 `public/` 只按**精确路径**
//   服务，没有目录索引（`/thunder/` 会 404）。相对路径不受影响：文档 URL 仍是 `/thunder/` 前缀，
//   游戏里的 `js/main.js`、`assets/*` 照常解析。
export default function ThunderPage() {
  // ⚠️ 2026-10-01：全屏游戏台下不再留页内标题行（原来 h1 + 副标题要吃掉约 60px，
  //    iframe 只吃到 93% 高度）。「新窗口打开」改挂到 iframe 右下角浮标，不占文档流高度。
  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-black/10 bg-black shadow-xl">
      <iframe src="/thunder/index.html" title="雷霆战机" className="h-full w-full border-0" allow="fullscreen" />
      <a href="/thunder/index.html" target="_blank" rel="noreferrer"
        className="absolute bottom-3 right-3 z-10 rounded-xl border border-black/5 bg-white/70 px-3 py-1.5 text-xs font-medium text-indigo-500 shadow-sm backdrop-blur transition hover:bg-white">
        新窗口打开 ↗
      </a>
    </div>
  )
}
