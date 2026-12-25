import { CONFIG } from '../config.ts'
import { DISH } from '../data/dishes.ts'
import { ITEM, setId, SHOP } from '../data/shop.ts'
import type { Branch, GameState } from '../types.ts'
import { releaseTask } from './actions.ts'
import { STATE_VERSION } from './engine.ts'
import { noXp } from './investor.ts'
import { arrange, BALANCED, refitTables, roomSize } from './layout.ts'
import { costMul, roundCost } from './pace.ts'
import { lotSizes, staffOf } from './land.ts'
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

/** Giá bàn và ghế rời của bản 4 */
const OLD_TABLES: Record<string, { xu: number; seats: number }> = { banGo: { xu: 45, seats: 2 }, banVuong: { xu: 100, seats: 4 }, banTron: { xu: 220, seats: 4 }, banDai: { xu: 190, seats: 6 }, banDa: { xu: 420, seats: 6 } }
const OLD_CHAIRS: Record<string, number> = { gheGo: 14, gheNhua: 14, gheMay: 45, gheNem: 110, gheBoc: 260 }
/**
 * Bản 4: bàn và ghế mua rời. Mỗi bàn cùng những ghế đang xếp vào nó đổi thành bộ cùng số chỗ, cấp cao nhất mà giá không vượt quá giá trị cũ
 * (bàn thiếu ghế vẫn thành bộ gỗ đủ ghế). Phần giá trị dư, kể cả ghế thừa, trả lại chủ quán bằng xu.
 */
function upgrade4(s: GameState) {
  s.version = 5
  for (const b of s.branches as (Branch & { chairs?: Record<string, number> })[]) {
    const chairs = Object.entries(b.chairs ?? {}).filter(([k, n]) => OLD_CHAIRS[k] && n > 0).sort((x, y) => OLD_CHAIRS[y[0]]! - OLD_CHAIRS[x[0]]!).flatMap(([k, n]) => Array<number>(n).fill(OLD_CHAIRS[k]!))
    delete b.chairs
    let spare = 0
    // bàn đang bày được chia ghế trước, đúng như bản cũ
    for (const i of [...b.items].sort((x, y) => Number(y.on) - Number(x.on))) {
      const old = Object.hasOwn(OLD_TABLES, i.t) ? OLD_TABLES[i.t]! : null
      if (!old) continue
      const value = old.xu + chairs.splice(0, old.seats).reduce((a, n) => a + n, 0)
      let id = setId(old.seats, 1)
      for (const x of SHOP) if (x.group === 'ban' && x.seats === old.seats && x.xu! <= value && x.xu! > ITEM[id]!.xu!) id = x.id
      i.t = id
      spare += Math.max(0, value - ITEM[id]!.xu!)
    }
    spare += chairs.reduce((a, n) => a + n, 0)
    const back = roundCost(spare * costMul(s))
    const p = s.players[b.owner]
    if (back > 0 && p) {
      p.cash += back
      const l = s.lots[b.lot]!
      l.invested = Math.max(0, l.invested - back)
    }
    // quán để máy tự xếp thì xếp lại theo cách mới, tự bày tay thì giữ nguyên chỗ
    if (b.autoLayout !== null) {
      b.autoLayout = BALANCED
      const next = arrange(b.items, roomSize(b), BALANCED)
      if (next.every((i, k) => i.on || !b.items[k]!.on)) b.items = next
    }
    for (const x of staffOf(s, b.id)) releaseTask(s, x)
    refitTables(b)
  }
}

/** Bản 5: lô đất chưa có diện tích, quán chỉ có một tầng. Lô đang có chủ coi là lô vừa; quán đã rộng hơn mức đó thì tính là lô lớn, giữ nguyên phòng và theo số tầng của lô lớn. */
function upgrade5(s: GameState) {
  s.version = 6
  const Z = CONFIG.land.sizes
  const sizes = lotSizes(s.seed)
  for (const l of s.lots) l.size = l.owner === null ? sizes[l.id]! : Z.start
  for (const b of s.branches) {
    const l = s.lots[b.lot]!
    while (l.size < 2 && Z.room[l.size]! < b.room) l.size++
    b.upper = []
    b.lastFull = null
    b.stats = { ...b.stats, busy: 0, packed: 0 }
  }
}

/** Bản 6: chưa có nhân viên tiếp thị. Quán đã được công nhận hoặc đang có hẹn với nhà phê bình thì giữ nguyên. */
function upgrade6(s: GameState) {
  s.version = 7
  for (const p of s.players) {
    p.promos = []
    p.promoRest = {}
  }
  for (const b of s.branches) b.recent = []
}

function upgrade7(s: GameState) {
  s.version = 8
  for (const b of s.branches) {
    b.managerLog = []
    b.managerTip = null
  }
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
  if (s.version === 4) upgrade4(s)
  if (s.version === 5) upgrade5(s)
  if (s.version === 6) upgrade6(s)
  if (s.version === 7) upgrade7(s)
  if (s.version > STATE_VERSION) throw new Error('Ván này được lưu từ bản game mới hơn, hãy cập nhật game rồi mở lại.')
  if (s.version !== STATE_VERSION) throw new Error('Ván này được lưu từ bản game quá cũ nên không mở được. Tệp lưu vẫn được giữ nguyên.')
  // ván lưu trước khi có luật Bà con ủng hộ
  s.support ??= null
  if (s.support) s.support.limit ??= aidLimit(s, s.players[s.support.player]!)
  for (const b of s.branches) b.menu = b.menu.filter((d) => DISH[d])
  return s
}
