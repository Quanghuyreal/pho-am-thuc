import { CONFIG, DISH_BY_ID } from '../config.ts'
import type { Action, ActionResult, BuildingType, EquipKind, GameState, Player, Role, Zone } from '../types.ts'
import { viewFor, type ClientView, type LotView, type MyBranch } from '../view.ts'
import { applyAction } from './actions.ts'
import { neighbors } from './land.ts'
import { rnd } from './rng.ts'
import { staffSpeed } from './staff.ts'

/**
 * Máy chơi. Máy chỉ nhìn `ClientView` (giống hệt dữ liệu gửi cho người) và chỉ hành động qua `applyAction`,
 * nên không thể gian lận tiền hay xem thông tin ẩn.
 */
interface Ctx {
  v: ClientView
  act: (a: Action) => ActionResult
  refresh: () => ClientView
  rand: () => number
  level: (typeof CONFIG.ai.levels)[keyof typeof CONFIG.ai.levels]
  bias: { land: number; care: number; talent: number; raid: number }
  smart: boolean
}

const cash = (v: ClientView) => Math.floor(v.me.cash) - v.me.committed
const daysLeft = (v: ClientView) => (v.totalDays ? v.totalDays - v.day + (v.phase === 'open' ? 1 : 0) : 60)
const noisy = (c: Ctx, x: number) => x * (1 + (c.rand() * 2 - 1) * c.level.noise)

/** Lãi gộp trung bình trên một nhóm khách, suy từ sổ sách của chính mình */
function marginPerGroup(v: ClientView) {
  const r = v.me.reports.slice(-3)
  let g = 0
  let m = 0
  for (const x of r) {
    g += x.stats.groups
    m += x.stats.revenue - x.stats.ingredients
  }
  return g > 5 ? m / g : 32
}

function lastStats(v: ClientView, b: MyBranch) {
  // ở giai đoạn đóng cửa, stats của chi nhánh là số liệu của ngày vừa xong
  const s = b.stats
  const lost = { tables: (s.lost.ban + s.lost.don * 0.4) / 1.7, kitchen: s.lost.bep / 1.7, service: (s.lost.goiMon + s.lost.bung + s.lost.thuNgan * 0.4 + s.lost.don * 0.6) / 1.7 }
  const all = lost.tables + lost.kitchen + lost.service
  return { served: s.groups, lost, demand: s.groups + all }
}

// ---------- mở cửa: nhân sự, thực đơn, giá ----------

function wantedStaff(v: ClientView, b: MyBranch): Record<Role, number> {
  const s = lastStats(v, b)
  const seats = b.tables * 4
  const fresh = v.phase === 'open' && v.phaseTime < 40
  const last = v.me.reports[v.me.reports.length - 1]
  // đầu ngày chưa có số liệu: dùng ngày trước chia theo số bàn
  const allTables = v.branches.reduce((a, x) => a + x.tables, 0)
  const lostAll = last ? Object.values(last.stats.lost).reduce((a, n) => a + n, 0) / 1.7 : 0
  const est = fresh || !s.demand ? ((last ? last.stats.groups + lostAll : 16) * b.tables) / allTables : s.demand
  const q = Math.min(seats, Math.max(10, est * 1.15))
  const mine = v.me.staff.filter((x) => x.branchId === b.id)
  const avg = (r: Role) => {
    const l = mine.filter((x) => x.role === r)
    return l.length ? l.reduce((a, x) => a + staffSpeed(x.star, x.level), 0) / l.length : 1.15
  }
  const kitchen = 1 + CONFIG.equipment.kitchen.speed * (b.equip.kitchen - 1)
  const chef = Math.min(b.stations, Math.max(1, Math.ceil((q * 6.4) / (avg('chef') * kitchen * 120 * 0.86) - 0.15)))
  const waiter = Math.max(1, Math.ceil((q * 3.6) / (avg('waiter') * 120 * 0.72) - 0.1))
  const cleaner = q > 11 ? Math.max(1, Math.ceil((q * 2.8) / (avg('cleaner') * 120 * 0.8) - 0.1)) : 0
  const cashier = q > 20 ? Math.max(1, Math.ceil((q * 1.6) / (avg('cashier') * 120 * 0.8) - 0.1)) : 0
  const manager = chef + waiter + cleaner + cashier >= 7 ? 1 : 0
  return { chef, waiter, cleaner, cashier, manager }
}

function hire(c: Ctx) {
  let v = c.v
  const order: Role[] = ['chef', 'waiter', 'cleaner', 'chef', 'cashier', 'waiter', 'manager', 'chef', 'cleaner', 'waiter', 'cashier', 'chef']
  for (const b of v.branches) {
    const want = wantedStaff(v, b)
    const have: Record<Role, number> = { chef: 0, waiter: 0, cleaner: 0, cashier: 0, manager: 0 }
    for (const s of v.me.staff) if (s.branchId === b.id) have[s.role]++
    for (const m of v.market) if (m.myOffer !== null) have[m.role]++
    const total = () => Object.values(have).reduce((a, n) => a + n, 0)
    for (const role of order) {
      if (have[role] >= want[role]) continue
      if (total() >= b.staffCap) {
        // hết chỗ: cho người dư nhất ở vị trí khác nghỉ
        const extra = v.me.staff.filter((s) => s.branchId === b.id && have[s.role] > want[s.role] && s.role !== role).sort((x, y) => x.star - y.star)[0]
        if (!extra) break
        c.act({ type: 'fire', staff: extra.id })
        have[extra.role]--
      }
      // tiền phải đủ trả lương vài ngày
      const pick = v.market
        .filter((m) => m.role === role && m.myOffer === null && m.ask * 3 + v.me.wages * 0.4 < Math.max(cash(v), 250))
        .map((m) => {
          const sp = staffSpeed(m.star, m.level)
          const score = (sp ** (1.25 + (c.bias.talent - 0.9) * 1.6) * (m.skill ? 1.06 : 1)) / (m.ask / CONFIG.staff.baseWage[role]) ** 0.75
          return { m, score: noisy(c, score) }
        })
        .sort((x, y) => y.score - x.score)[0]
      if (!pick) continue
      const m = pick.m
      const bump = m.rivals > 0 ? 1.08 + 0.1 * c.bias.talent : 1.02
      const wage = Math.min(Math.floor(m.fair * 2.5), Math.max(m.ask, Math.round(m.fair * bump)))
      if (c.act({ type: 'hire', candidate: m.id, branch: b.id, wage }).ok) {
        have[role]++
        m.myOffer = wage
      }
    }
    // giảm biên chế nếu dư nhiều
    for (const role of ['chef', 'waiter', 'cleaner', 'cashier'] as Role[]) {
      if (have[role] <= want[role] + 1) continue
      const worst = v.me.staff.filter((s) => s.branchId === b.id && s.role === role && s.load < 0.45).sort((x, y) => x.star * 3 + x.level - y.star * 3 - y.level)[0]
      if (worst) c.act({ type: 'fire', staff: worst.id })
    }
    // thay người 1 sao bằng người giỏi hơn khi dư dả
    if (c.smart && b.staffCap > 0 && cash(v) > v.me.wages * 4) {
      const weak = v.me.staff.filter((s) => s.branchId === b.id && s.star <= (c.bias.talent > 1.2 ? 3 : 2) && s.role !== 'manager').sort((x, y) => staffSpeed(x.star, x.level) - staffSpeed(y.star, y.level))[0]
      const better = weak && v.market.filter((m) => m.role === weak.role && m.myOffer === null && staffSpeed(m.star, m.level) > staffSpeed(weak.star, weak.level) * (c.bias.talent > 1.2 ? 1.2 : 1.35)).sort((x, y) => y.star - x.star)[0]
      if (weak && better && total() < b.staffCap) {
        if (c.act({ type: 'hire', candidate: better.id, branch: b.id, wage: Math.max(better.ask, Math.round(better.fair * (better.rivals ? 1.12 : 1.02))) }).ok) better.myOffer = better.ask
      }
    }
  }
  v = c.refresh()
  // mời nhân viên bất mãn của đối thủ
  if (c.bias.talent > 1.2 || c.rand() < 0.15) {
    for (const s of v.poachable) {
      if (s.myOffer !== null || s.star < 3 || s.need > cash(v) * 0.2) continue
      const b = v.branches.find((x) => v.me.staff.filter((y) => y.branchId === x.id).length < x.staffCap)
      if (b) c.act({ type: 'poach', staff: s.id, branch: b.id, wage: Math.ceil(s.need * 1.05) })
    }
  }
}

function wages(c: Ctx) {
  for (const s of c.v.me.staff) {
    let mul = c.bias.talent > 1.2 ? 1.03 : 1
    if (s.mood < 55) mul += 0.08
    if (s.mood < 42) mul += 0.12
    if (c.v.me.cash < 0) mul = 0.95
    const w = Math.round(s.fair * mul)
    if (Math.abs(w - s.wage) >= 2 && (w > s.wage || s.wage > s.fair * 1.2 || c.v.me.cash < 0)) c.act({ type: 'setWage', staff: s.id, wage: w })
  }
}

function menu(c: Ctx) {
  const v = c.v
  const score = (id: string) => {
    const d = DISH_BY_ID[id]!
    return ((d.price - d.cost) / d.time ** 0.8) * d.appeal
  }
  const next = v.dishes.filter((d) => d.day <= v.day && !v.me.unlocked.includes(d.id))
  for (const d of next) {
    const gain = daysLeft(v) > 6
    if (gain && cash(v) > d.cost * (2.2 - c.bias.care * 0.5) + v.me.wages) {
      c.act({ type: 'unlockDish', dish: d.id })
      c.refresh()
      break
    }
  }
  // giữ khoảng 8 món lời nhất
  const best = [...c.v.me.unlocked].sort((a, b) => noisy(c, score(b)) - noisy(c, score(a))).slice(0, CONFIG.policy.menuFreeDishes)
  for (const d of best) if (!c.v.me.menu.includes(d)) c.act({ type: 'setMenu', dish: d, on: true })
  if (c.v.me.unlocked.length > CONFIG.policy.menuFreeDishes) for (const d of c.v.me.menu) if (!best.includes(d)) c.act({ type: 'setMenu', dish: d, on: false })
}

function prices(c: Ctx) {
  const v = c.v
  const last = v.me.reports[v.me.reports.length - 1]
  if (!last) return
  const lost = Object.values(last.stats.lost).reduce((a, n) => a + n, 0) / 1.7
  const seats = v.branches.reduce((a, b) => a + b.tables, 0) * 4
  const use = last.stats.groups / Math.max(1, seats)
  const now = v.me.menu.reduce((a, d) => a + (v.me.prices[d] ?? 1) / DISH_BY_ID[d]!.price, 0) / v.me.menu.length
  let want = now
  if (lost > last.stats.groups * 0.12) want += 0.05
  else if (use < 0.45) want -= 0.05
  want = Math.min(1.4, Math.max(0.85, noisy(c, 1) > 1.25 ? 1 : want))
  if (Math.abs(want - now) < 0.02) return
  for (const d of v.me.unlocked) c.act({ type: 'setPrice', dish: d, price: Math.round(DISH_BY_ID[d]!.price * want) })
}

// ---------- đóng cửa: đầu tư ----------

interface Idea {
  cost: number
  /** lợi thêm mỗi ngày */
  gain: number
  /** phần tiền không lấy lại được tính vào tài sản */
  sunk: number
  run: () => ActionResult
}

const ZONE_BRANCH: Record<Zone, number> = { ngoaiO: 19, khuPho: 31, trungTam: 44 }

function branchGain(v: ClientView, l: LotView, margin: number) {
  // các quán gần đó, kể cả quán mình, chia bớt khách
  let near = 0
  for (const o of v.lots) {
    if (o.building !== 'branch' || o.id === l.id) continue
    const d = Math.abs(o.x - l.x) + Math.abs(o.y - l.y)
    if (d <= 4) near += (o.owner === v.you ? 1 : 0.8) / (1 + d)
  }
  const groups = (ZONE_BRANCH[l.zone] * (v.me.reputation / 3) ** 1.2) / (1 + near * 0.8)
  return Math.min(groups, 27) * margin - 300 - CONFIG.buildings.branch.upkeep
}

function extraGain(c: Ctx, b: MyBranch, type: BuildingType, zone: Zone, margin: number): number {
  const v = c.v
  const s = lastStats(v, b)
  const seats = b.tables * 4
  const up = CONFIG.buildings[type].upkeep
  switch (type) {
    case 'extension':
      return Math.min(s.lost.tables, 15) * margin * 0.8 - up
    case 'kitchen':
      return Math.min(s.lost.kitchen, 24) * margin * 0.8 - up
    case 'parking':
      return b.extras.parking >= 2 ? -1 : Math.min(s.demand * 0.17, Math.max(0, seats - s.served)) * margin * 0.8 - up
    case 'garden':
      return b.extras.garden >= 2 ? -1 : (Math.min(s.demand * 0.12, Math.max(4, seats - s.served)) * margin + 10) * 0.8 * c.bias.care - up
    case 'takeaway':
      return CONFIG.buildingEffect.takeawayIncome[zone] * (v.me.reputation / 3) - up
    case 'school':
      return v.me.school ? -1 : v.me.staff.length * 9 * c.bias.talent - up
    default:
      return 0
  }
}

function servedBy(v: ClientView, l: LotView): MyBranch | null {
  let best: MyBranch | null = null
  let bd = 99
  for (const b of v.branches) {
    const x = v.lots[b.lot]!
    const d = Math.abs(x.x - l.x) + Math.abs(x.y - l.y)
    if (d < bd) {
      bd = d
      best = b
    }
  }
  return best
}

const EXTRA: BuildingType[] = ['extension', 'kitchen', 'parking', 'garden', 'takeaway', 'school']

function bestBuilding(c: Ctx, l: LotView, margin: number): { type: BuildingType; gain: number; cost: number } {
  const v = c.v
  let best = { type: 'branch' as BuildingType, gain: branchGain(v, l, margin), cost: v.buildCosts.branch + 900 }
  const b = servedBy(v, l)
  if (b)
    for (const t of EXTRA) {
      const gain = extraGain(c, b, t, l.zone, margin)
      const cost = v.buildCosts[t]
      if (gain / cost > best.gain / best.cost) best = { type: t, gain, cost }
    }
  return best
}

export const adjacentLots = (v: ClientView, you: number, free: boolean) =>
  v.lots.filter((l) => (free ? l.owner === null : l.owner !== null && l.owner !== you) && neighbors(l.id).some((n) => v.lots[n]!.owner === you))

/** Lãi mỗi ngày nhờ đất tăng giá, sau thuế */
function landDrift(v: ClientView, l: LotView) {
  const r = Math.min(CONFIG.pace.maxRatio, Math.max(CONFIG.pace.minRatio, v.paceDays / CONFIG.time.referenceDays))
  const mine = v.players[v.you]!.lots
  return (CONFIG.land.basePrice[l.zone] * CONFIG.land.growthAtEnd * r ** CONFIG.pace.landEndExp) / v.paceDays - l.price * CONFIG.land.taxRate * (1 + CONFIG.land.taxPerExtraLot * mine)
}

function ideas(c: Ctx): Idea[] {
  const v = c.v
  const m = marginPerGroup(v)
  const list: Idea[] = []
  for (const b of v.branches) {
    const s = lastStats(v, b)
    const spare = Math.max(0, b.tables * 4 - s.served)
    const add = (equip: EquipKind, gain: number) => {
      if (b.equip[equip] < CONFIG.equipment.maxLevel) list.push({ cost: b.equipCost[equip], gain: gain * c.bias.care - 6, sunk: 0.25, run: () => c.act({ type: 'equip', branch: b.id, equip }) })
    }
    add('tables', Math.min(s.lost.tables, 8) * m * 0.85 + 6)
    add('kitchen', (Math.min(s.lost.kitchen, 14) * 0.85 + s.demand * 0.045) * m)
    add('decor', Math.min(s.demand * 0.1, spare + 2) * m)
  }
  for (const l of v.lots) {
    if (l.owner !== v.you || l.building) continue
    const b = bestBuilding(c, l, m)
    if (b.gain > 0) list.push({ cost: b.cost, gain: b.gain, sunk: 0.25, run: () => c.act({ type: 'build', lot: l.id, building: b.type }) })
  }
  const emptyMine = v.lots.filter((l) => l.owner === v.you && !l.building).length
  for (const l of adjacentLots(v, v.you, true)) {
    if (v.auctions.some((a) => a.lot === l.id) || v.landRequests.some((r) => r.lot === l.id && r.players.includes(v.you))) continue
    const b = bestBuilding(c, l, m)
    const use = emptyMine >= 2 ? 0 : Math.max(0, b.gain)
    // đất là bàn đạp để vào vùng đông khách hơn
    const reach = (l.zone === 'trungTam' ? 45 : l.zone === 'khuPho' ? 22 : 4) * (c.bias.land - 0.4) +
      // muốn thâu tóm thì phải có đất kề bên
      (c.bias.raid >= 1 ? neighbors(l.id).filter((n) => v.lots[n]!.owner !== null && v.lots[n]!.owner !== v.you && !v.lots[n]!.start).length * 35 : 0)
    list.push({
      cost: l.price + (use > 0 ? b.cost : 0), gain: (use + landDrift(v, l) + reach) * c.bias.land, sunk: use > 0 ? (0.25 * b.cost) / (l.price + b.cost) : 0,
      run: () => {
        if (cash(c.v) < l.price) return { ok: false, msg: '' }
        const r = c.act({ type: 'buyLot', lot: l.id })
        if (r.ok && use > 0 && c.refresh().lots[l.id]!.owner === v.you) c.act({ type: 'build', lot: l.id, building: b.type })
        return r
      },
    })
  }
  for (const s of v.me.staff) {
    if (s.level >= CONFIG.staff.maxLevel || s.trainedDay === v.day) continue
    const gain = (s.role === 'chef' ? 11 : 6) * s.load * (0.8 + 0.12 * s.star) * c.bias.talent
    list.push({ cost: s.trainCost, gain, sunk: 1, run: () => c.act({ type: 'train', staff: s.id }) })
  }
  return list
}

function invest(c: Ctx, saving = 0) {
  // đang để dành cho một vụ thâu tóm thì chỉ làm những việc nhỏ
  const cap = saving ? saving * 0.12 : Infinity
  let budget = c.level.invests
  for (let guard = 0; guard < 14 && budget > 0; guard++) {
    const v = c.refresh()
    const left = daysLeft(v)
    const reserve = Math.min((v.me.wages + v.me.upkeep + v.me.tax) * (1 + c.level.reserve * 2), 200 + v.me.wages * 2)
    const scored = ideas(c)
      .map((i) => ({ i, roi: noisy(c, i.gain / Math.max(50, i.cost)) }))
      .filter(({ i, roi }) => i.cost <= cap && i.gain > 0 && roi > 0 && i.gain * (left - 1) > i.cost * i.sunk * 1.15)
      .sort((a, b) => b.roi - a.roi)
    let done = false
    for (const { i, roi } of scored.slice(0, 6)) {
      let have = cash(v) - reserve
      if (have < i.cost && c.smart && roi > 0.055 && left > 9) {
        // vay để đầu tư khi lợi suất cao hơn hẳn lãi vay
        const room = v.me.creditLimit * 0.75 - v.me.debt
        const need = Math.ceil((i.cost - have) / 100) * 100
        if (need <= room && c.act({ type: 'borrow', amount: need }).ok) have += need
      }
      if (have < i.cost) {
        // để dành tiền cho ý tưởng tốt nhất nếu sắp đủ
        if (roi > 0.055 && have > i.cost * 0.35) return
        continue
      }
      if (i.run().ok) {
        done = true
        budget--
        break
      }
    }
    if (!done) break
  }
  const v = c.refresh()
  const spare = cash(v) - (v.me.wages + v.me.upkeep + v.me.tax) * 1.6
  if (v.me.debt > 0 && spare > 200) c.act({ type: 'repay', amount: Math.min(v.me.debt, Math.floor(spare * 0.6)) })
}

/** Thu nhập ước lượng của lô đối thủ, chỉ dựa vào thứ nhìn thấy được trên bản đồ */
function rivalLotGain(c: Ctx, l: LotView, margin: number) {
  if (l.building === 'branch') {
    // quán đã nâng cấp phục vụ được nhiều khách hơn hẳn một quán mới mở
    const crowd = (ZONE_BRANCH[l.zone] + 7 * (l.tier - 1)) * (c.v.me.reputation / 3) ** 1.1
    return Math.min(crowd, 18 + 9 * l.tier) * margin - 330 - CONFIG.buildings.branch.upkeep
  }
  if (l.building === 'takeaway') return CONFIG.buildingEffect.takeawayIncome[l.zone] * (c.v.me.reputation / 3)
  return l.building ? 60 : 15
}

/** Thâu tóm nếu đáng; trả về số tiền nên để dành khi mục tiêu tốt mà chưa đủ tiền */
function raid(c: Ctx): number {
  const v = c.v
  if (v.me.takeoverWait > 1 || c.bias.raid < 0.35) return 0
  const m = marginPerGroup(v)
  const left = daysLeft(v)
  const best = adjacentLots(v, v.you, false)
    .filter((l) => !l.start && l.protectedUntil <= v.day && !v.takeovers.some((t) => t.lot === l.id))
    .map((l) => {
      const price = l.value * CONFIG.takeover.priceFactor
      return { l, price, worth: rivalLotGain(c, l, m) * left * 0.55 * c.bias.raid + (l.zone === 'trungTam' ? 1500 : 400) * c.bias.raid }
    })
    // nửa giá là phần mất đi (trả gấp đôi giá trị), nên lãi về sau phải bù được phần đó
    .filter((x) => noisy(c, x.worth) > x.price * 0.55)
    .sort((a, b) => b.worth / b.price - a.worth / a.price)[0]
  if (!best) return 0
  const short = best.price - (cash(v) - v.me.wages)
  if (short <= 0) {
    if (v.me.takeoverWait === 0) c.act({ type: 'takeover', lot: best.l.id })
    return 0
  }
  const income = v.me.reports.slice(-3).reduce((a, x) => a + x.profit, 0) / 3
  const room = v.me.creditLimit * 0.5 - v.me.debt
  if (v.me.takeoverWait === 0 && c.bias.raid >= 1 && short < room && left > 8) {
    if (c.act({ type: 'borrow', amount: Math.ceil(short / 100) * 100 }).ok) c.act({ type: 'takeover', lot: best.l.id })
    return 0
  }
  return c.bias.raid >= 1 && short < income * 4 ? best.price : 0
}

/** Giá trị một lô với riêng mình, dùng khi đấu giá */
function lotWorth(c: Ctx, l: LotView, hasBuilding: boolean) {
  const v = c.v
  const m = marginPerGroup(v)
  const left = daysLeft(v)
  const b = bestBuilding(c, l, m)
  const gain = hasBuilding ? rivalLotGain(c, l, m) : Math.max(0, b.gain) * 0.5
  return l.value + Math.max(0, Math.min(l.value * 0.6, (gain + landDrift(v, l)) * left * 0.22)) * c.bias.land
}

function react(c: Ctx) {
  const v = c.v
  const reserve = v.me.wages * 0.8
  for (const r of v.landRequests) {
    if (r.players.includes(v.you)) continue
    const l = v.lots[r.lot]!
    if (!neighbors(l.id).some((n) => v.lots[n]!.owner === v.you)) continue
    if (cash(v) - reserve < l.price * 1.05) continue
    const eager = 0.16 + 0.35 * (c.bias.land - 0.9) + (l.zone === 'trungTam' ? 0.25 : l.zone === 'khuPho' ? 0.1 : 0)
    if (c.rand() < eager) c.act({ type: 'buyLot', lot: l.id })
  }
  for (const a of v.auctions) {
    if (a.myMax !== null || a.leader === v.you && a.log.length > 1 || !a.participants.includes(v.you)) continue
    const l = v.lots[a.lot]!
    const max = Math.floor(Math.min(cash(v) + (a.leader === v.you ? a.price : 0) - reserve, noisy(c, lotWorth(c, l, a.source === 'bankrupt'))))
    if (max >= a.minNext) c.act({ type: 'maxBid', auction: a.id, amount: max })
  }
  for (const t of v.takeovers) {
    if (t.defender !== v.you || t.endsIn > CONFIG.takeover.defendSeconds - 4) continue
    const l = v.lots[t.lot]!
    const gain = l.building === 'branch' ? rivalLotGain(c, l, marginPerGroup(v)) : 70
    // giữ lại thì mất phí và mất phần tiền chênh; chỉ đáng nếu lô còn sinh lời lâu
    const keep = gain * daysLeft(v) * 0.7 > t.fee + (t.price - l.value) && cash(v) - reserve > t.fee
    c.act({ type: 'defend', takeover: t.id, keep })
    return
  }
}

function survive(c: Ctx) {
  const v = c.v
  if (v.me.cash >= 0) return
  const room = v.me.creditLimit - v.me.debt
  const need = Math.ceil((-v.me.cash + v.me.wages) / 100) * 100
  if (room > 0) c.act({ type: 'borrow', amount: Math.min(room, need) })
  if (c.refresh().me.cash < 0 && v.phase === 'closed') {
    const l = c.v.lots.filter((x) => x.owner === v.you && !x.start && x.building !== 'branch').sort((a, b) => b.value - a.value)[0]
    if (l) c.act({ type: 'sellLot', lot: l.id })
  }
}

// ---------- lịch suy nghĩ ----------

const BALANCED = { land: 1, care: 1, talent: 1, raid: 0.3 }

export function thinkFor(state: GameState, p: Player, log?: (a: Action, r: ActionResult) => void) {
  const level = CONFIG.ai.levels[p.isAI ? p.aiLevel : 'vua']
  const ctx: Ctx = {
    v: viewFor(state, p.id),
    act: (a) => {
      const r = applyAction(state, p.id, a)
      log?.(a, r)
      return r
    },
    refresh: () => (ctx.v = viewFor(state, p.id)),
    rand: () => rnd(state),
    level,
    bias: p.isAI ? CONFIG.ai.personalities[p.personality] : BALANCED,
    smart: !p.isAI || p.aiLevel !== 'de',
  }
  survive(ctx)
  if (state.phase === 'open') {
    if (state.phaseTime < 45) {
      if (rnd(state) >= level.skipDay * 0.5) {
        menu(ctx)
        ctx.refresh()
        prices(ctx)
      }
      wages(ctx)
      ctx.refresh()
    }
    hire(ctx)
  } else if (rnd(state) >= level.skipDay) {
    const saving = raid(ctx)
    ctx.refresh()
    invest(ctx, saving)
  }
}

/** Gọi sau mỗi nhịp: cho các máy (và người mất kết nối) hành động */
export function aiTick(state: GameState) {
  if (state.status !== 'playing') return
  const hot = state.landRequests.length || state.auctions.length || state.takeovers.length
  const second = state.clock % 1 === 0
  for (const p of state.players) {
    if (p.bankrupt || !(p.isAI || p.substitute)) continue
    if (hot && second && (state.clock + p.id) % 3 === 0) {
      const ctx: Ctx = {
        v: viewFor(state, p.id), act: (a) => applyAction(state, p.id, a), refresh: () => (ctx.v = viewFor(state, p.id)), rand: () => rnd(state),
        level: CONFIG.ai.levels[p.isAI ? p.aiLevel : 'vua'], bias: p.isAI ? CONFIG.ai.personalities[p.personality] : BALANCED, smart: true,
      }
      react(ctx)
      if (state.status !== 'playing') return
    }
    if (state.clock < p.nextThink) continue
    // hai lần lúc mở cửa, hai lần lúc đóng cửa; giờ giấc lệch nhau để không ai luôn được đi trước
    const jitter = Math.floor(rnd(state) * 8)
    const t = state.phaseTime
    if (state.phase === 'open') p.nextThink = state.clock + (t < 50 ? 60 - Math.min(t, 50) + jitter : CONFIG.time.openSeconds - t + 3 + jitter)
    else p.nextThink = state.clock + (t < 28 ? 30 + jitter : CONFIG.time.closedSeconds - t + 3 + jitter)
    thinkFor(state, p)
    if (state.status !== 'playing') return
  }
}
