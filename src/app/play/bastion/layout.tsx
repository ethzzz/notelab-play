import RequireAuth from "@notelab/shared/ui/RequireAuth"

// /play/bastion：是否要求登录由 B 端「游戏登录管理」配置决定（缺省游客可玩）
export default function BastionLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth gameCode="bastion">{children}</RequireAuth>
}
