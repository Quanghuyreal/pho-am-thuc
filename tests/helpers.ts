import { createGame, tick } from '../src/shared/rules/engine.ts'
import type { GameState } from '../src/shared/types.ts'

export const game = (n = 2, hours = 3, seed = 42): GameState => createGame({ hours, seed, players: Array.from({ length: n }, (_, i) => ({ name: `N${i + 1}`, isAI: false })) })

/** Chạy đến khi điều kiện đúng, báo lỗi nếu quá lâu */
export function until(s: GameState, cond: () => boolean, max = 200000) {
  for (let i = 0; i < max; i++) {
    if (cond()) return
    tick(s)
  }
  throw new Error('Chạy quá lâu mà điều kiện chưa xảy ra')
}
export const toClosed = (s: GameState) => until(s, () => s.phase === 'closed' || s.status !== 'playing')
export const toDay = (s: GameState, d: number) => until(s, () => s.day >= d || s.status !== 'playing')
export const seconds = (s: GameState, sec: number) => {
  for (let i = 0; i < sec * 4; i++) tick(s)
}
/** Cho người chơi sở hữu một lô (dùng để dựng tình huống) */
export function own(s: GameState, player: number, lot: number) {
  s.lots[lot]!.owner = player
}
/** Đặt giờ đóng cửa mà không cần chạy cả ngày */
export function forceClosed(s: GameState, t = 0) {
  s.phase = 'closed'
  s.phaseTime = t
}
