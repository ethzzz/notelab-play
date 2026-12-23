"use client"
// 《星海巡航》航空战术风格机库改装与勋章终端（脱离通用 SaaS 玻璃圆角）

import { Check, Lock, Sparkles, X } from "lucide-react"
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
  const bonusParts = [
    bonus.dmgMult > 1 ? `DMG +${Math.round((bonus.dmgMult - 1) * 100)}%` : "",
    bonus.boostMult > 1 ? `CHG +${Math.round((bonus.boostMult - 1) * 100)}%` : "",
    bonus.extraShield > 0 ? `ARMOR +${bonus.extraShield}` : "",
    bonus.extraInvuln > 0 ? `IFRAME +${bonus.extraInvuln.toFixed(2).replace(/\.?0+$/, "")}s` : "",
  ].filter(Boolean)

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/72 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="sd-panel-heavy sd-brackets w-full max-w-md p-5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-sky-200/15 pb-3">
          <div>
            <div className="font-mono text-[9.5px] font-bold tracking-[0.26em] text-sky-300/80">
              HANGAR // REFIT BAY
            </div>
            <h2 className="mt-0.5 text-lg font-black tracking-wide text-white">机库改装</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="sd-panel-sm inline-flex items-center gap-1.5 border-amber-300/40 px-2.5 py-1 font-mono text-xs font-black text-amber-300">
              <Sparkles size={11} />
              <span>{shards.toLocaleString("en-US")}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭改装"
              className="sd-panel-sm grid h-8 w-8 cursor-pointer place-items-center text-white/70 transition hover:border-sky-300/60 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {hasAny && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-l-2 border-emerald-400 bg-emerald-500/10 px-3 py-1.5 font-mono text-[10.5px] font-bold text-emerald-200">
            <span className="text-emerald-400/80">ACTIVE</span>
            <span>{bonusParts.join("  /  ")}</span>
          </div>
        )}

        <div className="mt-3.5 flex flex-col gap-2">
          {UPGRADE_SPECS.map((spec, idx) => {
            const cur = upgrades[spec.key]
            const maxed = cur >= MAX_UPGRADE_LEVEL
            const cost = maxed ? 0 : spec.costs[cur]
            const canBuy = !maxed && shards >= cost
            return (
              <div
                key={spec.key}
                className="flex items-center justify-between gap-3 border border-sky-200/14 bg-white/[0.03] px-3.5 py-3"
                style={{ borderLeftWidth: 2, borderLeftColor: cur > 0 ? spec.accent : "rgba(186,230,253,0.2)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] font-bold text-white/40">0{idx + 1}</span>
                    <span className="text-sm font-bold tracking-wide text-white">{spec.name}</span>
                    <div className="flex items-center gap-1">
                      {[0, 1, 2].map((pip) => (
                        <span
                          key={pip}
                          className="sd-seg h-2 w-4 transition"
                          style={{
                            background: pip < cur ? spec.accent : "rgba(255,255,255,0.12)",
                            boxShadow: pip < cur ? `0 0 8px ${spec.accent}99` : undefined,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="mt-1.5 pl-6 text-[11px] text-white/65">
                    {maxed ? (
                      <span className="font-mono text-emerald-300">MAXED · {spec.effectLabels[cur]}</span>
                    ) : (
                      <>
                        <span>{spec.effectLabels[cur]}</span>
                        <span className="mx-1.5 text-white/30">▸</span>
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
                  className={`inline-flex min-h-[38px] min-w-[78px] shrink-0 items-center justify-center gap-1 px-3 font-mono text-xs font-black tracking-wider transition ${
                    maxed
                      ? "border border-emerald-400/40 bg-emerald-500/12 text-emerald-300"
                      : canBuy
                        ? "sd-launch-btn cursor-pointer"
                        : "cursor-not-allowed border border-white/12 bg-white/[0.03] text-white/35"
                  }`}
                >
                  {maxed ? (
                    "MAX"
                  ) : (
                    <>
                      <Sparkles size={11} />
                      <span>{cost}</span>
                    </>
                  )}
                </button>
              </div>
            )
          })}
        </div>

        <div className="mt-3.5 flex items-center justify-between font-mono text-[9.5px] tracking-widest text-white/40">
          <span>ALL-CHASSIS SYNC</span>
          <span>作战斗争 · 特遣奖励</span>
        </div>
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
      className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/72 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="sd-panel-heavy sd-brackets w-full max-w-md p-5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-sky-200/15 pb-3">
          <div>
            <div className="font-mono text-[9.5px] font-bold tracking-[0.26em] text-amber-300/80">
              SERVICE // COMMENDATIONS
            </div>
            <h2 className="mt-0.5 text-lg font-black tracking-wide text-white">飞行勋章</h2>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs font-black text-amber-300">
              {String(count).padStart(2, "0")} / {String(ACHIEVEMENTS.length).padStart(2, "0")}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭勋章墙"
              className="sd-panel-sm grid h-8 w-8 cursor-pointer place-items-center text-white/70 transition hover:border-sky-300/60 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2">
          {ACHIEVEMENTS.map((a, idx) => {
            const ok = set.has(a.id)
            return (
              <div
                key={a.id}
                className={`relative border px-2.5 py-2.5 transition ${
                  ok ? "border-sky-200/22 bg-white/[0.06]" : "border-white/8 bg-white/[0.02] opacity-55"
                }`}
                style={{ borderTopWidth: 2, borderTopColor: ok ? a.accent : "rgba(255,255,255,0.1)" }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[9px] font-bold text-white/35">
                    M-{String(idx + 1).padStart(2, "0")}
                  </span>
                  {ok ? (
                    <span
                      className="grid h-4 w-4 place-items-center"
                      style={{ color: a.accent }}
                    >
                      <Check size={12} strokeWidth={3} />
                    </span>
                  ) : (
                    <Lock size={10} className="text-white/35" />
                  )}
                </div>
                <div className={`mt-1 truncate text-xs font-black tracking-wide ${ok ? "text-white" : "text-white/55"}`}>
                  {a.name}
                </div>
                <div className="mt-0.5 text-[10px] leading-snug text-white/50">{a.desc}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
