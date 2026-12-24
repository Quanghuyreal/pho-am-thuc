import { CONFIG } from '../config.ts'
import { isSnack, SNACK_DISHES } from '../data/dishes.ts'
import type { Branch, GameState, Lot } from '../types.ts'
import { branchAt, branchesOf } from './land.ts'
import { bestMenu, dishFits } from './progress.ts'
import { dropCache } from './restaurant.ts'

/** Nhân viên của một quán vừa mất về quán gần đủ chỗ nhất của chủ cũ; không còn quán nào thì nghỉ việc */
export function sendHome(state: GameState, player: number, lost: Branch) {
  const p = state.players[player]!
  const homes = branchesOf(state, player).filter((b) => b !== lost)
  const count = new Map(homes.map((h) => [h.id, p.staff.filter((s) => s.branchId === h.id).length]))
  for (const s of p.staff) {
    if (s.branchId !== lost.id) continue
    s.task = null
    const h = homes.sort((a, b) => count.get(a.id)! - CONFIG.staff.cap[a.room]! - (count.get(b.id)! - CONFIG.staff.cap[b.room]!))[0]
    if (!h) continue
    s.branchId = h.id
    count.set(h.id, count.get(h.id)! + 1)
  }
  if (!homes.length) p.staff = p.staff.filter((s) => s.branchId !== lost.id)
}

/** Chủ cũ mất quán: nhân viên về quán khác, và nếu đó là nhà hàng đầu tiên thì quán cấp cao nhất còn lại thay thế */
export function loseBranch(state: GameState, player: number, b: Branch) {
  sendHome(state, player, b)
  const p = state.players[player]!
  if (p.firstBranch !== b.id) return
  p.firstBranch = branchesOf(state, player).filter((x) => x !== b).sort((x, y) => y.level - x.level)[0]?.id ?? 0
}

/** Chuyển lô (cùng công trình) cho chủ mới */
export function giveLot(state: GameState, l: Lot, to: number) {
  const from = l.owner
  const b = branchAt(state, l.id)
  if (b && from !== null) loseBranch(state, from, b)
  l.owner = to
  l.start = false
  l.protectedUntil = state.day + CONFIG.takeover.protectDays
  if (b) {
    const p = state.players[to]!
    b.owner = to
    b.customers = []
    b.delegated = false
    b.priceMul = 1
    b.criticDay = 0
    for (const t of b.tables) Object.assign(t, { customer: null, dirty: false, claimed: false })
    // chủ mới chỉ bán được món mình đã học
    if (isSnack(b.kind)) for (const d of SNACK_DISHES[b.kind].slice(0, 4)) if (!p.owned.includes(d.id)) p.owned.push(d.id)
    b.menu = b.menu.filter((d) => p.owned.includes(d) && dishFits(b, d))
    if (!b.menu.length) b.menu = bestMenu(p, b)
    if (!p.styles.includes(b.floor)) p.styles.push(b.floor)
    if (!p.styles.includes(b.wall)) p.styles.push(b.wall)
  }
  dropCache(state)
  checkLandWin(state, to)
}

export const lotsToWin = (state: Pick<GameState, 'lots'>) => Math.ceil(state.lots.length * CONFIG.win.landShare)

export function checkLandWin(state: GameState, player: number) {
  if (!state.totalDays || state.status === 'ended') return
  let n = 0
  for (const l of state.lots) if (l.owner === player) n++
  if (n >= lotsToWin(state)) {
    state.status = 'ended'
    state.winner = player
    state.endReason = 'land'
  }
}
