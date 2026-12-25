import { DISH } from '../data/dishes.ts'
import type { GameState } from '../types.ts'
import { STATE_VERSION } from './engine.ts'
import { noXp } from './investor.ts'
import { aidLimit } from './support.ts'

export const serialize = (state: GameState): string => JSON.stringify(state)

/** Bản 3 (4 người, chưa có nhà đầu tư nhỏ): chơi tiếp được, mọi tính năng coi như đã mở */
function upgrade3(s: GameState) {
  Object.assign(s, { version: 4, buyouts: [], openAll: true, mains: s.players.length, smalls: 0 })
  for (const p of s.players) {
    const level = s.branches.reduce((m, b) => (b.owner === p.id ? Math.max(m, b.level) : m), 1)
    Object.assign(p, {
      small: null, joined: 1, left: p.bankrupt ? s.day : 0, best: level, wageStart: 0, lastBuyout: -99, lastTargeted: -99, lastDefend: -99,
      rank: 1, xp: 0, xpFrom: noXp(), cardFx: '', frame: '', goal: null, goalsDone: 0, goalLog: {}, regulars: {}, metToday: [], goalsToday: 0,
    })
  }
  for (const b of s.branches) Object.assign(b, { uniform: '', sign: '', facade: '' })
}

/** Đọc ván đã lưu; báo lỗi rõ ràng nếu tệp hỏng hoặc khác phiên bản */
export function deserialize(text: string): GameState {
  let s: GameState
  try {
    s = JSON.parse(text)
  } catch {
    throw new Error('Tệp lưu bị hỏng.')
  }
  if (!s || typeof s !== 'object' || !Array.isArray(s.players) || !Array.isArray(s.lots) || !Array.isArray(s.branches)) throw new Error('Tệp lưu bị hỏng.')
  if (s.version === 3) upgrade3(s)
  if (s.version > STATE_VERSION) throw new Error('Ván này được lưu từ bản game mới hơn, hãy cập nhật game rồi mở lại.')
  if (s.version !== STATE_VERSION) throw new Error('Ván này được lưu từ bản game quá cũ nên không mở được. Tệp lưu vẫn được giữ nguyên.')
  // ván lưu trước khi có luật Bà con ủng hộ
  s.support ??= null
  if (s.support) s.support.limit ??= aidLimit(s, s.players[s.support.player]!)
  for (const b of s.branches) b.menu = b.menu.filter((d) => DISH[d])
  return s
}
