import type { ReactNode } from "react"
import PlayShell from "@play/components/PlayShell"

export default function PlayAreaLayout({ children }: { children: ReactNode }) {
  return <PlayShell>{children}</PlayShell>
}
