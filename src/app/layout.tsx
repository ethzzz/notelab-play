import type { Metadata, Viewport } from "next"
import { Toaster } from "sonner"
import { ConfirmHost } from "@notelab/shared/ui/confirm"
import TrackPageView from "@notelab/shared/ui/TrackPageView"
import PlayShell from "@play/components/PlayShell"
import "./globals.css"

// 2026-10-11（阶段 2）：/play/* 从 notelab-c 主进程拆出，成为**独立 Next 应用**（:3011）。
//
// 本文件是它的**根布局**。拆出前 (play)/layout.tsx 只做 PlayShell 包裹、没有 <html>，
// 因为那时它嵌在主应用的根布局里；现在必须自带完整文档骨架。
//
// 与主应用 src/app/layout.tsx 的差异：这里不套消费级 Shell 外壳（游戏台整页即游戏区）。
// TrackPageView 必须在 —— 全屏游戏台最容易漏埋点（注释原话：「含 /play/* 全屏游戏台 —— 那里不套 Shell」）。
export const metadata: Metadata = {
  title: "NoteLab 玩家中心",
  description: "NoteLab C 端游戏台 · 卡牌构筑 / Roguelike / 文字冒险 / 弹幕射击",
}

// 全屏游戏台需要吃满屏幕并把底部安全区让给画布，
// viewport-fit=cover 之后 PlayShell 才能取到 env(safe-area-inset-*)。
export const viewport: Viewport = {
  viewportFit: "cover",
}

export default function PlayRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <PlayShell>{children}</PlayShell>
        <TrackPageView />
        <Toaster richColors position="top-center" />
        <ConfirmHost />
      </body>
    </html>
  )
}
