import { CONFIG, DISH_BY_ID } from '../config.ts'
import type { GameState } from '../types.ts'

const T = CONFIG.time
type Timed = Pick<GameState, 'totalDays' | 'paceDays' | 'day'>

export const hoursToDays = (h: number) => Math.round(h * T.daysPerHour)
export const daysToHours = (d: number) => d / T.daysPerHour
export const isEndless = (s: Pick<GameState, 'totalDays'>) => s.totalDays === 0

/** Số giờ chơi hợp lệ: số nguyên từ 1 đến 20 */
export function normalizeHours(h: unknown): number {
  const v = Math.round(Number(h))
  if (!Number.isFinite(v)) return T.defaultHours
  return Math.min(T.maxHours, Math.max(T.minHours, v))
}

export const paceRatio = (s: Timed) => Math.min(CONFIG.pace.maxRatio, Math.max(CONFIG.pace.minRatio, s.paceDays / T.referenceDays))
export const costMul = (s: Timed) => paceRatio(s) ** CONFIG.pace.costExp
export const xpMul = (s: Timed) => paceRatio(s) ** CONFIG.pace.xpExp
export const repMul = (s: Timed) => paceRatio(s) ** CONFIG.pace.repExp
/** Đã đi được bao nhiêu phần của ván chuẩn; có thể vượt 1 khi gia hạn hoặc chơi Vô tận */
export const progress = (s: Timed) => (s.day - 1) / s.paceDays
export const landGrowth = (s: Timed) => 1 + CONFIG.land.growthAtEnd * paceRatio(s) ** CONFIG.pace.landEndExp * progress(s)
export const demandGrowth = (s: Timed) => 1 + CONFIG.demand.growth * Math.min(1.5, progress(s))

export const unlockDay = (s: Timed, dish: string) => 1 + Math.floor((DISH_BY_ID[dish]?.unlockAt ?? 1) * s.paceDays)
export const unlockCost = (s: Timed, dish: string) => Math.round(((DISH_BY_ID[dish]?.unlockCost ?? 0) * costMul(s)) / 10) * 10

const DAY = T.openSeconds + T.closedSeconds
/** Giây còn lại của ván ở tốc độ x1; null nếu Vô tận */
export function secondsLeft(s: Pick<GameState, 'totalDays' | 'day' | 'phase' | 'phaseTime'>): number | null {
  if (!s.totalDays) return null
  const done = s.phase === 'open' ? s.phaseTime : T.openSeconds + s.phaseTime
  return Math.max(0, (s.totalDays - s.day + 1) * DAY - done)
}
/** 10% thời gian cuối */
export const isFinalStage = (s: Pick<GameState, 'totalDays' | 'day'>) => s.totalDays > 0 && s.day > Math.floor(s.totalDays * (1 - T.finalStageFraction))

/** Giờ hiển thị trên phố (0-24) */
export function cityHour(s: Pick<GameState, 'phase' | 'phaseTime'>): number {
  if (s.phase === 'open') return T.openHour + ((T.closeHour - T.openHour) * s.phaseTime) / T.openSeconds
  return (T.closeHour + ((24 - T.closeHour + T.openHour) * s.phaseTime) / T.closedSeconds) % 24
}
