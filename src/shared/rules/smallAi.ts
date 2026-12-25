import { CONFIG } from '../config.ts'
import { DISH, DISHES } from '../data/dishes.ts'
import { isGear, isInvest, SHOP } from '../data/shop.ts'
import { SMALL } from '../data/small.ts'
import { skillsOf } from '../data/skills.ts'
import type { Action, Branch, GameState, Player, Role } from '../types.ts'
import { applyAction, expandCost, itemCost, stoveMax, tableMax, nextGrow } from './actions.ts'
import { beautyOf, itemCounts } from './beauty.ts'
import { unsecuredLeft } from './bank.ts'
import { staffNeed } from './engine.ts'
import { available, wageBill } from './finance.ts'
import { branchesOf, buildCost, isSpecial, landPrice, lotsOf, neighbors, staffCap, staffOf } from './land.ts'
import { stoveSpeeds } from './layout.ts'
import { dishCost } from './pace.ts'
import { bestMenu, dishFits, dishLock, menuSlots } from './progress.ts'
import { fairWageOf, skillSlots, staffSpeed, starUpCost } from './staff.ts'
import { unlocked } from './unlock.ts'

/**
 * Bộ suy nghĩ gọn cho nhà đầu tư nhỏ: lo đủ người, sắm đồ khi khách bỏ về, học món đúng sở trường, mở tối đa ba quán.
 * Chỉ dùng số liệu của chính họ và giá đất ai cũng thấy, và vẫn đi qua `applyAction` như mọi người.
 */
export function thinkSmall(state: GameState, p: Player) {
  const act = (a: Action) => applyAction(state, p.id, a).ok
  const shops = () => branchesOf(state, p.id)
  const cash = () => available(state, p)
  if (state.phase === 'open') {
    for (const b of shops()) {
      const best = bestMenu(p, b)
      if (best.length !== b.menu.length || best.some((d) => !b.menu.includes(d))) act({ type: 'autoMenu', branch: b.id })
      const staff = staffOf(state, b.id)
      const need = staffNeed(state, b)
      let n = staff.length
      for (const role of ['chef', 'waiter', 'cleaner', 'cashier'] as Role[]) {
        const have = staff.filter((s) => s.role === role)
        if (have.length < need[role] && n < staffCap(b)) {
          const c = state.market
            .filter((m) => m.role === role && !state.offers.some((o) => o.candidateId === m.id) && m.ask * 4 < Math.max(200, cash()))
            .sort((x, y) => staffSpeed(y) / y.ask - staffSpeed(x) / x.ask)[0]
          if (c && act({ type: 'hire', candidate: c.id, branch: b.id, wage: Math.max(c.ask, fairWageOf(c)) })) n++
        } else if (have.length > need[role]) {
          const idle = have.filter((s) => s.load < 0.35).sort((x, y) => staffSpeed(x) - staffSpeed(y))[0]
          if (idle) act({ type: 'fire', staff: idle.id })
        }
      }
    }
    for (const s of [...p.staff]) {
      const fair = fairWageOf(s)
      const want = Math.round(fair * (s.mood < 50 ? 1.12 : 1))
      if (want > s.wage || s.wage > fair * 1.25) act({ type: 'setWage', staff: s.id, wage: want })
      if (s.skills.length < skillSlots(s.rarity)) {
        const k = skillsOf(s.role).find((x) => !s.skills.includes(x.id))
        if (k) act({ type: 'learnSkill', staff: s.id, skill: k.id })
      }
    }
    return
  }
  if (p.cash < 0 && unlocked(state, p, 'moRong') && unsecuredLeft(p) >= CONFIG.bank.minLoan) act({ type: 'borrow', amount: unsecuredLeft(p), lots: [] })
  const loan = p.loans[0]
  if (loan && cash() > loan.principal * 2 + 200) act({ type: 'repay', loan: loan.id, amount: loan.principal })
  const reserve = wageBill(p) * 1.4 + 60
  const spare = () => cash() - reserve
  if (unlocked(state, p, 'cuaHang')) for (const b of shops()) fixShop(state, p, b, spare, act)
  // thực đơn còn chỗ thì học món rẻ nhất đúng hướng
  for (const b of shops()) {
    if (b.menu.length >= menuSlots(b)) continue
    const d = DISHES.filter((x) => dishFits(b, x.id) && !p.owned.includes(x.id) && !dishLock(b, x)).sort((x, y) => x.learn - y.learn)[0]
    if (d && dishCost(state, d.id) < spare() * 0.6) act({ type: 'buyDish', dish: d.id })
  }
  if (unlocked(state, p, 'nangSao')) {
    const s = p.staff.filter((x) => x.star < CONFIG.staff.maxStar && x.load > 0.6).sort((x, y) => starUpCost(state, x) - starUpCost(state, y))[0]
    if (s && starUpCost(state, s) < spare() * 0.3) act({ type: 'starUp', staff: s.id })
  }
  grow(state, p, spare, act)
}

function fixShop(state: GameState, p: Player, b: Branch, spare: () => number, act: (a: Action) => boolean) {
  const L = b.stats.lost
  const chefs = staffOf(state, b.id).filter((s) => s.role === 'chef').length
  const stoves = stoveSpeeds(b).length
  if (L.bep > 2 && chefs >= stoves && stoves < stoveMax(state, b) && spare() > itemCost(state, 'bepDon')) act({ type: 'buyItem', branch: b.id, item: 'bepDon' })
  if (L.ban + L.don > 3 && b.tables.length < tableMax(b) && spare() > itemCost(state, 'banVuong')) act({ type: 'buyItem', branch: b.id, item: 'banVuong' })
  else if (L.ban > 8 && b.tables.length >= tableMax(b) && (nextGrow(state, b) === 'phong' ? b.room < 2 : b.upper.length < 1) && spare() > expandCost(state, b) * 1.3) act({ type: 'expandRoom', branch: b.id })
  // dư tiền thì trang trí dần, món rẻ trước
  if (b.stats.groups > 6 && beautyOf(b, itemCounts(b.items)).share < 1) {
    const d = SHOP.filter((x) => x.beauty && isInvest(x.id) && !isGear(x.id) && b.level >= (x.level ?? 1) && !b.items.some((i) => i.t === x.id)).sort((x, y) => x.xu! - y.xu!)[0]
    if (d && spare() > itemCost(state, d.id) * 4) act({ type: 'buyItem', branch: b.id, item: d.id })
  }
}

/** Mở quán thứ hai, thứ ba đúng sở trường, trên lô đông khách nhất kề bên */
function grow(state: GameState, p: Player, spare: () => number, act: (a: Action) => boolean) {
  const S = CONFIG.small
  const kind = SMALL[p.small!]!.kind
  const type = DISH[bestMenu(p, { kind, level: 1, recognized: false })[0] ?? '']?.scale === 'phu' ? 'snack' : 'branch'
  if (branchesOf(state, p.id).length >= S.maxShops || !unlocked(state, p, 'moRong') || !unlocked(state, p, 'banDo')) return
  if (state.totalDays && state.totalDays - state.day < 8) return
  const mine = lotsOf(state, p.id)
  const cost = buildCost(state, type, p.id)
  const empty = mine.find((l) => !l.building)
  if (empty) {
    if (spare() > cost) act({ type: 'build', lot: empty.id, building: type, shop: kind })
    return
  }
  const near = [...new Set(mine.flatMap((l) => neighbors(l.id)))].map((id) => state.lots[id]!).filter((l) => l.owner === null && !isSpecial(l.zone))
  const l = near.sort((x, y) => y.density / landPrice(state, y) - x.density / landPrice(state, x))[0]
  if (l && spare() > cost * 0.6 + landPrice(state, l)) act({ type: 'buyLot', lot: l.id })
}
