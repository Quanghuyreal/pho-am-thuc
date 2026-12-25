import { CONFIG } from '../config.ts'
import { isSnack, SNACK_DISHES } from '../data/dishes.ts'
import { ITEM } from '../data/shop.ts'
import type { Branch, GameState, Lot } from '../types.ts'
import { gainXp } from './investor.ts'
import { branchAt, branchesOf, staffCap } from './land.ts'
import { cleanPromos } from './marketing.ts'
import { bestMenu, dishFits } from './progress.ts'
import { dropCache } from './restaurant.ts'
import { noteLevel } from './unlock.ts'

/** Nhân viên của một quán vừa mất về quán gần đủ chỗ nhất của chủ cũ; không còn quán nào thì nghỉ việc */
export function sendHome(state: GameState, player: number, lost: Branch) {
  const p = state.players[player]!
  const homes = branchesOf(state, player).filter((b) => b !== lost)
  const count = new Map(homes.map((h) => [h.id, p.staff.filter((s) => s.branchId === h.id).length]))
  for (const s of p.staff) {
    if (s.branchId !== lost.id) continue
    s.task = null
    const h = homes.sort((a, b) => count.get(a.id)! - staffCap(a) - (count.get(b.id)! - staffCap(b)))[0]
    if (!h) continue
    s.branchId = h.id
    count.set(h.id, count.get(h.id)! + 1)
  }
  // không còn quán nào thì người tiếp thị cũng nghỉ theo
  if (!homes.length) p.staff = []
}

/** Chủ cũ mất quán: nhân viên về quán khác, và nếu đó là nhà hàng đầu tiên thì quán cấp cao nhất còn lại thay thế */
export function loseBranch(state: GameState, player: number, b: Branch) {
  sendHome(state, player, b)
  const p = state.players[player]!
  if (p.firstBranch !== b.id) return
  p.firstBranch = branchesOf(state, player).filter((x) => x !== b).sort((x, y) => y.level - x.level)[0]?.id ?? 0
}

/** Chuyển lô (cùng công trình) cho chủ mới; `withStaff`: nhân viên đi theo quán */
export function giveLot(state: GameState, l: Lot, to: number, withStaff = false) {
  const from = l.owner
  const b = branchAt(state, l.id)
  if (b && from !== null && withStaff) {
    const q = state.players[from]!
    const team = q.staff.filter((s) => s.branchId === b.id)
    q.staff = q.staff.filter((s) => s.branchId !== b.id)
    for (const s of team) s.task = null
    state.players[to]!.staff.push(...team)
  }
  if (b && from !== null) {
    loseBranch(state, from, b)
    // quà của khách quen là của riêng chủ cũ, mang về nhà hàng chính
    const gifts = b.items.filter((i) => ITEM[i.t]?.gift)
    if (gifts.length) {
      b.items = b.items.filter((i) => !gifts.includes(i))
      const home = state.branches.find((x) => x.id === state.players[from]!.firstBranch && x !== b)
      if (home) for (const g of gifts) home.items.push({ ...g, on: false })
    }
  }
  l.owner = to
  l.start = false
  l.protectedUntil = state.day + CONFIG.takeover.protectDays
  if (b) {
    const p = state.players[to]!
    b.owner = to
    b.customers = []
    b.delegated = false
    b.managerLog = []
    b.managerTip = null
    b.priceMul = 1
    b.criticDay = 0
    b.recent = []
    cleanPromos(state)
    for (const t of b.tables) Object.assign(t, { customer: null, dirty: false, claimed: false })
    // chủ mới chỉ bán được món mình đã học
    if (isSnack(b.kind)) for (const d of SNACK_DISHES[b.kind].slice(0, 4)) if (!p.owned.includes(d.id)) p.owned.push(d.id)
    b.menu = b.menu.filter((d) => p.owned.includes(d) && dishFits(b, d))
    if (!b.menu.length) b.menu = bestMenu(p, b)
    if (!p.styles.includes(b.floor)) p.styles.push(b.floor)
    if (!p.styles.includes(b.wall)) p.styles.push(b.wall)
    // đồng phục, biển hiệu, mặt tiền là đồ riêng của chủ cũ
    for (const k of ['uniform', 'sign', 'facade'] as const) if (b[k] && !p.styles.includes(b[k])) b[k] = ''
    if (!p.firstBranch) p.firstBranch = b.id
    noteLevel(state, p, b)
    gainXp(state, p, 'moQuan')
  }
  dropCache(state)
  checkLandWin(state, to)
}

/** Càng nhiều đối thủ chính thì phần đất cần để thắng ngay càng ít */
export const landShare = (mains: number) => CONFIG.win.landShare[Math.min(CONFIG.start.maxPlayers, Math.max(1, mains))]!
export const lotsToWin = (state: { lots: { length: number }; mains: number }) => Math.ceil(state.lots.length * landShare(state.mains))

export function checkLandWin(state: GameState, player: number) {
  if (!state.totalDays || state.status === 'ended' || state.players[player]!.small !== null) return
  let n = 0
  for (const l of state.lots) if (l.owner === player) n++
  if (n >= lotsToWin(state)) {
    state.status = 'ended'
    state.winner = player
    state.endReason = 'land'
  }
}
