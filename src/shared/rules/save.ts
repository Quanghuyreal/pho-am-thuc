import { DISH_BY_ID } from '../config.ts'
import type { GameState } from '../types.ts'
import { STATE_VERSION } from './engine.ts'

export const serialize = (state: GameState): string => JSON.stringify(state)

/** Đọc ván đã lưu; báo lỗi rõ ràng nếu tệp hỏng hoặc khác phiên bản */
export function deserialize(text: string): GameState {
  let s: GameState
  try {
    s = JSON.parse(text)
  } catch {
    throw new Error('Tệp lưu bị hỏng.')
  }
  if (!s || typeof s !== 'object' || !Array.isArray(s.players) || !Array.isArray(s.lots) || !Array.isArray(s.branches)) throw new Error('Tệp lưu bị hỏng.')
  if (s.version !== STATE_VERSION) throw new Error('Tệp lưu thuộc phiên bản khác.')
  for (const p of s.players) p.menu = p.menu.filter((d) => DISH_BY_ID[d])
  return s
}
