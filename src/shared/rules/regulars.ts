import { CONFIG } from '../config.ts'
import { DISHES } from '../data/dishes.ts'
import { keepsakeId, REGULARS } from '../data/regulars.ts'
import type { Branch, GameState, Placed, Player } from '../types.ts'
import { notify } from './events.ts'
import { arrange, groupOf, placeFree, roomSize } from './layout.ts'
import { rnd, rndWeighted } from './rng.ts'

const R = CONFIG.regular
/** Mã món ưa thích của từng khách quen */
export const FAVORITE: (string | undefined)[] = REGULARS.map((r) => DISHES.find((d) => d.name === r.dish && d.cuisine === r.kind)?.id)
/** Đã nghe được mấy đoạn chuyện, 0..3 */
export const chapters = (visits: number) => R.steps.filter((n) => visits >= n).length

/** Nhóm khách mới này có phải khách quen không: càng thân với nhiều người thì họ càng hay ghé */
export function rollRegular(state: GameState, p: Player, b: Branch): number | null {
  if (p.small !== null) return null
  const bond = Object.values(p.regulars).reduce((a, n) => a + Math.min(3, chapters(n)), 0)
  if (rnd(state) >= Math.min(R.maxChance, R.chance + R.perBond * bond)) return null
  const w = REGULARS.map((r) => (p.metToday.includes(r.id) ? 0 : (r.kind === b.kind ? 1 : 0) * (1 + 0.4 * chapters(p.regulars[r.id] ?? 0))))
  if (!w.some((x) => x > 0)) return null
  const i = rndWeighted(state, w)
  p.metToday.push(REGULARS[i]!.id)
  return i
}
/** Khách thân rủ thêm một người bạn */
export const regularSize = (p: Player, i: number) => ((p.regulars[REGULARS[i]!.id] ?? 0) >= R.friendFrom ? 2 : 1)

/** Khách quen trả tiền; trả về tiền thưởng thêm */
export function regularPaid(state: GameState, p: Player, i: number, sat: number, money: number): number {
  const r = REGULARS[i]!
  if (sat < R.happyFrom) return 0
  const n = (p.regulars[r.id] = (p.regulars[r.id] ?? 0) + 1)
  const c = R.steps.indexOf(n)
  if (c >= 0) {
    if (!p.isAI) notify(state, p.id, `${r.name}: ${r.story[c]}`, 'tot')
    if (c === R.steps.length - 1) giveKeepsake(state, p, r.id)
  }
  return n >= R.steps[1]! ? Math.round(money * R.tip) : 0
}
function giveKeepsake(state: GameState, p: Player, id: string) {
  const b = state.branches.find((x) => x.id === p.firstBranch)
  if (b) hang(state, b, { id: state.nextId++, t: keepsakeId(id), x: 0, y: 0, r: 0, on: true })
}
/** Treo quà lên tường nếu còn chỗ, không thì cất kho */
export function hang(state: GameState, b: Branch, item: Placed) {
  void state
  const used = b.items.filter((i) => i.on && groupOf(i.t) === 'tuong').length
  item.on = used < CONFIG.shop.wallDecorMax[b.room]!
  b.items.push(item)
  if (!item.on) return
  if (b.autoLayout !== null) b.items = arrange(b.items, roomSize(b), b.autoLayout)
  else placeFree(b, item)
}
