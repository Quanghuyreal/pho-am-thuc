import { CONFIG, DISH_BY_ID } from '../config.ts'
import type { Branch, Customer, CustomerType, DayStats, GameState, LostReason, Lot, Player, Staff, Task } from '../types.ts'
import { eventEffects } from './events.ts'
import { branchTier, extrasOf, hasSchool, stationsOf, type Extras } from './land.ts'
import { cityHour, demandGrowth, repMul } from './pace.ts'
import { rnd, rndInt, rndWeighted } from './rng.ts'
import { addXp, managerBonus, workSpeed } from './staff.ts'

const T = CONFIG.time
const C = CONFIG.customers
const TYPES = Object.keys(C.types) as CustomerType[]

export const emptyStats = (): DayStats => ({
  served: 0, groups: 0, revenue: 0, takeaway: 0, ingredients: 0, wages: 0, upkeep: 0, tax: 0, interest: 0, other: 0,
  lost: { ban: 0, don: 0, goiMon: 0, bep: 0, bung: 0, thuNgan: 0 }, dishes: {}, sat: 0,
})

/** Dữ liệu tính sẵn, không lưu vào ván; làm mới mỗi giây */
interface Cache {
  sec: number
  branches: Map<number, { extras: Extras; stations: number; price: number; pull: number; owner: Player; staff: Staff[]; school: boolean }>
}
const caches = new WeakMap<GameState, Cache>()
export function dropCache(state: GameState) {
  caches.delete(state)
}

export const dishPrice = (p: Player, dish: string, b?: Branch) => Math.max(1, Math.round((p.prices[dish] ?? DISH_BY_ID[dish]!.price) * (b?.priceMul ?? 1)))

/** Mức giá trung bình so với giá gợi ý */
export function priceLevel(p: Player, b?: Branch) {
  let r = 0
  for (const d of p.menu) r += dishPrice(p, d, b) / DISH_BY_ID[d]!.price
  return p.menu.length ? r / p.menu.length : 1
}

function cacheOf(state: GameState): Cache {
  const sec = Math.floor(state.clock)
  let c = caches.get(state)
  if (c && c.sec === sec) return c
  c = { sec, branches: new Map() }
  for (const b of state.branches) {
    const owner = state.players[b.owner]!
    const extras = extrasOf(state, b)
    const variety = 1 + CONFIG.demand.menuVarietyBonus * (Math.min(owner.menu.length, CONFIG.policy.maxMenu) - 4)
    const pull =
      (owner.reputation / 3) ** CONFIG.demand.reputationExp *
      variety *
      (1 + CONFIG.demand.decorBonus * (b.equip.decor - 1)) *
      (1 + CONFIG.buildingEffect.parkingAttract * Math.min(extras.parking, CONFIG.buildingEffect.maxStack))
    c.branches.set(b.id, { extras, stations: stationsOf(b.equip.kitchen, extras.kitchen), price: priceLevel(owner, b), pull, owner, staff: owner.staff.filter((s) => s.branchId === b.id), school: hasSchool(state, owner) })
  }
  caches.set(state, c)
  return c
}

const DECAY = Array.from({ length: 30 }, (_, d) => Math.exp(-d / CONFIG.demand.distanceDecay))

export function dayCurve(phaseTime: number) {
  const c = CONFIG.demand.curve
  const x = Math.min(0.9999, phaseTime / T.openSeconds) * (c.length - 1)
  const i = Math.floor(x)
  return c[i]! + (c[i + 1]! - c[i]!) * (x - i)
}

/** Khách trong thành phố chọn quán theo danh tiếng, khoảng cách, giá và số bàn trống */
export function spawnCustomers(state: GameState, dt: number) {
  if (state.phaseTime > T.openSeconds - T.lastCallSeconds) return
  const cache = cacheOf(state)
  const ev = eventEffects(state)
  const zones = CONFIG.demand.perLot
  const w = { ngoaiO: zones.ngoaiO * 36, khuPho: zones.khuPho * 48 * ev.midDemand, trungTam: zones.trungTam * 16 * ev.midDemand }
  const total = (w.ngoaiO + w.khuPho + w.trungTam) * ev.demand * demandGrowth(state) * dayCurve(state.phaseTime)
  let expected = (total * dt) / (T.openSeconds - T.lastCallSeconds)
  while (expected > 0) {
    if (expected < 1 && rnd(state) > expected) break
    expected--
    const zi = rndWeighted(state, [w.ngoaiO, w.khuPho, w.trungTam])
    const lots = zoneLots(state)[zi]!
    const home = lots[Math.floor(rnd(state) * lots.length)]!
    const weights = TYPES.map((t) => C.types[t].weight[zi]! * (t === 'sanhAn' && zi > 0 ? ev.gourmet : 1))
    const type = TYPES[rndWeighted(state, weights)]!
    const def = C.types[type]
    const size = rndInt(state, def.size[0], def.size[1])
    const large = size >= C.largeTableFrom
    const utils: number[] = [CONFIG.demand.outside]
    for (const b of state.branches) {
      const cb = cache.branches.get(b.id)
      if (!cb || !cb.owner.menu.length || cb.owner.bankrupt || !cb.staff.some((s) => s.role === 'chef') || !cb.staff.some((s) => s.role === 'waiter')) {
        utils.push(0)
        continue
      }
      const l = state.lots[b.lot]!
      const d = Math.abs(l.x - home.x) + Math.abs(l.y - home.y)
      let queue = 0
      for (const c of b.customers) if (c.state === 'queue') queue++
      const free = b.tables.some((t) => t.customer === null && !t.dirty && (t.large || !large))
      const avail = free ? 1 : queue >= C.maxQueue ? 0 : CONFIG.demand.fullPenalty / (1 + CONFIG.demand.queuePenalty * queue * queue)
      utils.push(cb.pull * DECAY[d]! * avail * cb.price ** -(def.priceSense * 1.6))
    }
    const k = rndWeighted(state, utils) - 1
    if (k < 0) continue
    arrive(state, state.branches[k]!, cache.branches.get(state.branches[k]!.id)!.owner, type, size)
  }
}
const zoneCache = new WeakMap<Lot[], [Lot[], Lot[], Lot[]]>()
function zoneLots(state: GameState) {
  let z = zoneCache.get(state.lots)
  if (!z) {
    z = [state.lots.filter((l) => l.zone === 'ngoaiO'), state.lots.filter((l) => l.zone === 'khuPho'), state.lots.filter((l) => l.zone === 'trungTam')]
    zoneCache.set(state.lots, z)
  }
  return z
}

export function arrive(state: GameState, b: Branch, p: Player, type: CustomerType, size: number) {
  const def = C.types[type]
  const weights = p.menu.map((d) => {
    const dd = DISH_BY_ID[d]!
    const ratio = dishPrice(p, d, b) / dd.price
    let v = dd.appeal * ratio ** (-1.5 * def.priceSense)
    if (type === 'sanhAn') v *= (dd.price / 30) ** 0.7
    if (type === 'khachVoi') v *= 4 / dd.time
    if (type === 'binhDan') v *= (30 / dd.price) ** 0.35
    return v
  })
  const dish = p.menu[rndWeighted(state, weights)]!
  const c: Customer = {
    id: state.nextId++, type, size, look: rndInt(state, 0, 9), state: 'queue', patience: def.patience, maxPatience: def.patience,
    table: -1, dish, price: dishPrice(p, dish, b), food: 'none', quality: 0.5, costMul: 1, t: 0, claimed: false,
  }
  b.customers.push(c)
}

function rate(state: GameState, p: Player, target: number, size: number) {
  const k = (CONFIG.reputation.dailyRate * repMul(state)) / Math.max(CONFIG.reputation.minGroupsPerDay, p.yesterdayGroups)
  p.reputation = Math.max(0, Math.min(CONFIG.reputation.max, p.reputation + Math.min(0.2, k * (0.8 + 0.1 * size)) * (target - p.reputation)))
}

function lose(state: GameState, b: Branch, p: Player, c: Customer) {
  const why: LostReason =
    c.state === 'queue' ? (b.tables.some((t) => t.dirty) ? 'don' : 'ban')
    : c.state === 'order' ? 'goiMon'
    : c.food === 'ready' || c.food === 'serving' ? 'bung'
    : 'bep'
  b.stats.lost[why] += c.size
  rate(state, p, CONFIG.reputation.lostTarget, c.size)
}

export function satisfaction(q: { quality: number; wait: number; priceRatio: number; decor: number; garden: number; type: CustomerType }) {
  const S = CONFIG.satisfaction
  const def = C.types[q.type]
  const price = Math.max(-0.12, (q.priceRatio - 1) * S.price * def.priceSense)
  return Math.max(0, Math.min(1, S.base + S.quality * q.quality + S.wait * q.wait + S.decor * (q.decor - 1) + S.garden * q.garden - def.picky - price))
}

function payUp(state: GameState, b: Branch, p: Player, c: Customer, garden: number) {
  const def = C.types[c.type]
  const sat = satisfaction({ quality: c.quality, wait: Math.max(0, c.patience / c.maxPatience), priceRatio: c.price / DISH_BY_ID[c.dish]!.price, decor: b.equip.decor, garden, type: c.type })
  const money = Math.round(c.price * c.size * (1 + (sat > 0.65 ? def.tip : 0)))
  p.cash += money
  b.stats.revenue += money
  b.stats.served += c.size
  b.stats.groups++
  b.stats.sat += sat
  b.stats.dishes[c.dish] = (b.stats.dishes[c.dish] ?? 0) + c.size
  rate(state, p, sat * 5, c.size)
}

function freeTable(b: Branch, c: Customer, dirty: boolean) {
  const t = b.tables[c.table]
  if (t) {
    t.customer = null
    t.dirty = dirty
    t.claimed = false
  }
}

function assign(state: GameState, b: Branch, s: Staff, has: { cleaner: boolean; cashier: boolean }, busyCooks: number, stations: number, speedMul: number, kitchenMul: number, ingredient: number, p: Player): boolean {
  const TT = CONFIG.staff.taskTime
  const sp = workSpeed(s) * speedMul
  const nimble = s.skill === 'nhanhTay' ? 1 + CONFIG.skills.nhanhTay.value : 1
  const start = (kind: Task['kind'], target: number, table: number, dur: number) => {
    s.task = { kind, target, table, t: 0, dur }
    return true
  }
  const pay = (mul: number) => {
    const c = b.customers.find((k) => k.state === 'pay' && !k.claimed)
    if (!c) return false
    c.claimed = true
    return start('pay', c.id, c.table, TT.pay / (sp * nimble * mul))
  }
  const clean = (mul: number) => {
    const i = b.tables.findIndex((t) => t.dirty && !t.claimed)
    if (i < 0) return false
    b.tables[i]!.claimed = true
    return start('clean', i, i, (TT.clean * (b.tables[i]!.large ? 1.25 : 1)) / (sp * nimble * mul))
  }
  switch (s.role) {
    case 'chef': {
      if (busyCooks >= stations) return false
      const c = b.customers.find((k) => k.state === 'waitFood' && k.food === 'queued')
      if (!c) return false
      const d = DISH_BY_ID[c.dish]!
      c.food = 'cooking'
      let k = sp * kitchenMul
      if (s.skill === 'monNuoc' && d.kind === 'nuoc') k *= 1 + CONFIG.skills.monNuoc.value
      if (s.skill === 'monNuong' && (d.kind === 'nuong' || d.kind === 'kho')) k *= 1 + CONFIG.skills.monNuong.value
      const S = CONFIG.satisfaction
      c.quality = Math.min(1, S.qualityBase + S.qualityStar * s.star + S.qualityLevel * s.level + S.qualityKitchen * b.equip.kitchen)
      const cost = Math.round(d.cost * c.size * ingredient * (s.skill === 'tietKiem' ? 1 - CONFIG.skills.tietKiem.value : 1))
      p.cash -= cost
      b.stats.ingredients += cost
      return start('cook', c.id, c.table, (d.time * (1 + C.orderSizeTime * (c.size - 1))) / k)
    }
    case 'cashier':
      return pay(1)
    case 'cleaner':
      return clean(1)
    case 'waiter': {
      const sub = CONFIG.staff.substituteSpeed
      const ready = b.customers.find((k) => k.food === 'ready')
      if (ready) {
        ready.food = 'serving'
        return start('serve', ready.id, ready.table, TT.serve / sp)
      }
      if (!has.cashier && pay(sub)) return true
      const waiting = b.customers.some((k) => k.state === 'queue')
      const free = b.tables.some((t) => t.customer === null && !t.dirty)
      if (!has.cleaner && waiting && !free && clean(sub)) return true
      const o = b.customers.find((k) => k.state === 'order' && !k.claimed)
      if (o) {
        o.claimed = true
        return start('takeOrder', o.id, o.table, TT.takeOrder / sp)
      }
      return !has.cleaner && clean(sub)
    }
    default:
      return false
  }
}

export function tickBranch(state: GameState, b: Branch, dt: number, onLevel: (p: Player, s: Staff) => void) {
  const cb = cacheOf(state).branches.get(b.id)
  if (!cb) return
  const p = cb.owner
  const { staff, extras } = cb
  const garden = Math.min(extras.garden, CONFIG.buildingEffect.maxStack)
  const ev = eventEffects(state)

  if (extras.takeaway.length) {
    let inc = 0
    for (const l of extras.takeaway) inc += CONFIG.buildingEffect.takeawayIncome[l.zone]
    inc *= (p.reputation / 3) * ev.takeaway * demandGrowth(state) * (dt / T.openSeconds)
    p.cash += inc
    b.stats.takeaway += inc
  }

  // khách
  let wb = 0
  let waiters = 0
  let talk = 0
  let has = { cleaner: false, cashier: false }
  const managers: Staff[] = []
  for (const s of staff) {
    if (s.role === 'waiter') {
      waiters++
      wb += CONFIG.staff.waiterPatiencePerStar * (s.star - 1) + CONFIG.staff.waiterPatiencePerLevel * (s.level - 1)
    } else if (s.role === 'cleaner') has.cleaner = true
    else if (s.role === 'cashier') has.cashier = true
    else if (s.role === 'manager') managers.push(s)
    if (s.skill === 'kheoNoi') talk = CONFIG.skills.kheoNoi.value
  }
  const drain = dt / (1 + (waiters ? wb / waiters : 0) + talk)
  let gone = false
  for (const c of b.customers) {
    if (c.state === 'eat') {
      c.t += dt
      if (c.t >= C.eatTime) {
        c.state = 'pay'
        c.claimed = false
      }
      continue
    }
    if (c.food === 'serving') continue
    c.patience -= drain * (c.state === 'pay' ? C.payDrain : c.food === 'cooking' ? 0.6 : 1)
    if (c.patience > 0) continue
    gone = true
    if (c.state === 'pay') {
      // đợi tính tiền quá lâu: để tiền trên bàn rồi về, không vui
      b.stats.lost.thuNgan += c.size
      payUp(state, b, p, c, garden)
      freeTable(b, c, true)
    } else {
      lose(state, b, p, c)
      if (c.table >= 0) freeTable(b, c, false)
    }
    for (const s of staff) if (s.task && s.task.kind !== 'clean' && s.task.target === c.id) s.task = null
    c.table = -2
  }
  if (gone) b.customers = b.customers.filter((c) => c.table !== -2)

  // xếp khách vào bàn trống vừa cỡ
  for (const c of b.customers) {
    if (c.state !== 'queue') continue
    const large = c.size >= C.largeTableFrom
    let ti = -1
    for (let i = 0; i < b.tables.length; i++) {
      const t = b.tables[i]!
      if (t.customer !== null || t.dirty || (large && !t.large)) continue
      ti = i
      if (t.large === large) break
    }
    if (ti < 0) continue
    c.table = ti
    c.state = 'order'
    c.claimed = false
    c.patience = Math.min(c.maxPatience, c.patience + c.maxPatience * C.patienceRefill)
    b.tables[ti]!.customer = c.id
  }

  // nhân viên
  const speedMul = 1 + managerBonus(managers)
  const kitchenMul = (1 + CONFIG.equipment.kitchen.speed * (b.equip.kitchen - 1)) / (1 + CONFIG.policy.menuSlow * Math.max(0, p.menu.length - CONFIG.policy.menuFreeDishes))
  let cooks = 0
  for (const s of staff) if (s.task?.kind === 'cook') cooks++
  for (const s of staff) {
    if (s.role === 'manager') {
      // quản lý bận theo lượng khách trong quán
      const load = Math.min(1, b.customers.length / Math.max(1, b.tables.length))
      s.busy += dt * load * 0.8
      if (addXp(state, s, dt * load * 0.8, cb.school)) onLevel(p, s)
      continue
    }
    if (s.task) {
      s.task.t += dt
      s.busy += dt
      if (addXp(state, s, dt * CONFIG.staff.xpPerBusySecond, cb.school)) onLevel(p, s)
      if (s.task.t < s.task.dur) continue
      const task = s.task
      s.task = null
      if (task.kind === 'cook') cooks--
      finish(state, b, p, task, garden)
    }
    if (assign(state, b, s, has, cooks, cb.stations, speedMul, kitchenMul, ev.ingredient, p) && s.role === 'chef') cooks++
  }
}

function finish(state: GameState, b: Branch, p: Player, task: Task, garden: number) {
  if (task.kind === 'clean') {
    const t = b.tables[task.target]
    if (t) {
      t.dirty = false
      t.claimed = false
    }
    return
  }
  const c = b.customers.find((k) => k.id === task.target)
  if (!c) return
  const refill = () => (c.patience = Math.min(c.maxPatience, c.patience + c.maxPatience * C.patienceRefill))
  if (task.kind === 'takeOrder') {
    c.state = 'waitFood'
    c.food = 'queued'
    c.claimed = false
    refill()
  } else if (task.kind === 'cook') c.food = 'ready'
  else if (task.kind === 'serve') {
    c.state = 'eat'
    c.food = 'none'
    c.t = 0
  } else if (task.kind === 'pay') {
    payUp(state, b, p, c, garden)
    freeTable(b, c, true)
    b.customers.splice(b.customers.indexOf(c), 1)
  }
}

/** Hết giờ: khách đang ăn trả tiền rồi về, khách chưa có món về mà không trừ danh tiếng */
export function closeBranch(state: GameState, b: Branch) {
  const p = state.players[b.owner]!
  const garden = Math.min(extrasOf(state, b).garden, CONFIG.buildingEffect.maxStack)
  for (const c of b.customers) if (c.state === 'eat' || c.state === 'pay' || c.food === 'ready' || c.food === 'serving') payUp(state, b, p, c, garden)
  b.customers = []
  for (const t of b.tables) {
    t.customer = null
    t.dirty = false
    t.claimed = false
  }
  for (const s of p.staff) if (s.branchId === b.id) s.task = null
}

export const isLunch = (state: GameState) => {
  const h = cityHour(state)
  return h >= 11 && h < 13
}
export { branchTier }
