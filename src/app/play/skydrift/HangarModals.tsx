"use client"
// 《星海巡航》机库改装与飞行勋章墙弹窗组件（保持主菜单 3D 视口通透零拥挤）

import { Award, CheckCircle2, Lock, Sparkles, Wrench, X } from "lucide-react"
import {
  ACHIEVEMENTS,
  calcUpgradeBonuses,
  MAX_UPGRADE_LEVEL,
  UPGRADE_SPECS,
  type UpgradeKey,
  type UpgradeLevels,
} from "@play/lib/skydrift-meta"

interface UpgradesModalProps {
  shards: number
  upgrades: UpgradeLevels
  onBuy: (key: UpgradeKey) => void
  onClose: () => void
}

export function UpgradesModal({ shards, upgrades, onBuy, onClose }: UpgradesModalProps) {
  const bonus = calcUpgradeBonuses(upgrades)
  const hasAny = upgrades.firepower > 0 || upgrades.capacitor > 0 || upgrades.armor > 0
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/62 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/25 bg-slate-950/90 p-5 text-white shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/35">
              <Wrench size={16} />
            </span>
            <div>
              <h2 className="text-base font-black">机库改装</h2>
              <p className="text-[11px] text-white/60">永久增益所有三架战机</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 font-mono text-xs font-black text-amber-200">
              <Sparkles size={12} className="text-amber-300" />
              {shards.toLocaleString("en-US")}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭改装"
              className="grid h-8 w-8 place-items-center rounded-xl border border-white/15 bg-white/5 text-white/75 transition hover:bg-white/15 hover:text-white"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {hasAny && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 font-mono text-[10.5px] font-bold text-emerald-200">
            <span className="text-emerald-300/75">当前总增益：</span>
            <span>
              {[
                bonus.dmgMult > 1 ? `火力 +${Math.round((bonus.dmgMult - 1) * 100)}%` : "",
                bonus.boostMult > 1 ? `充能 +${Math.round((bonus.boostMult - 1) * 100)}%` : "",
                bonus.extraShield > 0 ? `护盾 +${bonus.extraShield}` : "",
                bonus.extraInvuln > 0 ? `缓冲 +${bonus.extraInvuln.toFixed(2).replace(/\.?0+$/, "")}s` : "",
              ].filter(Boolean).join(" · ")}
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2.5">
          {UPGRADE_SPECS.map((spec) => {
            const cur = upgrades[spec.key]
            const maxed = cur >= MAX_UPGRADE_LEVEL
            const cost = maxed ? 0 : spec.costs[cur]
            const canBuy = !maxed && shards >= cost
            return (
              <div
                key={spec.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/5 px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{spec.name}</span>
                    <div className="flex items-center gap-1">
                      {[0, 1, 2].map((pip) => (
                        <span
                          key={pip}
                          className="h-1.5 w-4 rounded-full transition"
                          style={{
                            background: pip < cur ? spec.accent : "rgba(255,255,255,0.14)",
                            boxShadow: pip < cur ? `0 0 8px ${spec.accent}aa` : undefined,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="mt-1 text-[11px] text-white/70">
                    {maxed ? (
                      <span className="text-emerald-300">已满级 · {spec.effectLabels[cur]}</span>
                    ) : (
                      <>
                        {spec.effectLabels[cur]}
                        <span className="mx-1.5 text-white/35">→</span>
                        <span style={{ color: spec.accent }} className="font-semibold">
                          {spec.effectLabels[cur + 1]}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuy(spec.key)}
                  className={`inline-flex min-h-[38px] min-w-[78px] shrink-0 items-center justify-center gap-1 rounded-xl border px-3 font-mono text-xs font-black transition ${
                    maxed
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                      : canBuy
                        ? "cursor-pointer border-amber-300/60 bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md shadow-amber-500/25 hover:brightness-110 active:scale-95"
                        : "cursor-not-allowed border-white/12 bg-white/5 text-white/40"
                  }`}
                >
                  {maxed ? (
                    "MAX"
                  ) : (
                    <>
                      <Sparkles size={11} />
                      {cost}
                    </>
                  )}
                </button>
              </div>
            )
          })}
        </div>

        <p className="mt-3.5 text-center text-[10.5px] text-white/50">
          每次作战、击毁敌机与完成每日特遣均可获得星辉核心
        </p>
      </div>
    </div>
  )
}

interface AchievementsModalProps {
  unlocked: string[]
  onClose: () => void
}

export function AchievementsModal({ unlocked, onClose }: AchievementsModalProps) {
  const set = new Set(unlocked)
  const count = ACHIEVEMENTS.filter((a) => set.has(a.id)).length
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/62 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/25 bg-slate-950/90 p-5 text-white shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35">
              <Award size={16} />
            </span>
            <div>
              <h2 className="text-base font-black">飞行勋章墙</h2>
              <p className="font-mono text-[11px] text-amber-200">
                已解锁 {count} / {ACHIEVEMENTS.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭勋章墙"
            className="grid h-8 w-8 place-items-center rounded-xl border border-white/15 bg-white/5 text-white/75 transition hover:bg-white/15 hover:text-white"
          >
            <X size={15} />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {ACHIEVEMENTS.map((a) => {
            const ok = set.has(a.id)
            return (
              <div
                key={a.id}
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 transition ${
                  ok ? "border-white/22 bg-white/10" : "border-white/8 bg-white/[0.03] opacity-65"
                }`}
              >
                <span
                  className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg"
                  style={
                    ok
                      ? { background: `${a.accent}28`, color: a.accent, boxShadow: `0 0 10px ${a.accent}33` }
                      : { background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.35)" }
                  }
                >
                  {ok ? <CheckCircle2 size={14} /> : <Lock size={13} />}
                </span>
                <div className="min-w-0">
                  <div className={`truncate text-xs font-bold ${ok ? "text-white" : "text-white/60"}`}>
                    {a.name}
                  </div>
                  <div className="mt-0.5 text-[10px] leading-snug text-white/55">{a.desc}</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
