import type { ReactNode } from "react"
import GamesShell from "@play/components/GamesShell"

export default function GamesLayout({ children }: { children: ReactNode }) {
  return <GamesShell>{children}</GamesShell>
}
