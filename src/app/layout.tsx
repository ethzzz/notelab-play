import type { Metadata, Viewport } from "next"
import { Toaster } from "sonner"
import { ConfirmHost } from "@shared/ui/confirm"
import TrackPageView from "@shared/ui/TrackPageView"
import { THEME_INIT_SCRIPT } from "@shared/theme"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "Haolo Space 游戏中心", template: "%s · Haolo Space 游戏中心" },
  description: "Haolo Space 独立游戏站 · 爬塔 / 摸金行动 / 星港防线 / 星棋弈阵 / 地牢领主 / TRPG / 弹幕 / 幸存者",
}

export const viewport: Viewport = {
  viewportFit: "cover",
}

export default function PlayRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="dark" data-palette="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased">
        {children}
        <TrackPageView />
        <Toaster richColors position="top-center" />
        <ConfirmHost />
      </body>
    </html>
  )
}
