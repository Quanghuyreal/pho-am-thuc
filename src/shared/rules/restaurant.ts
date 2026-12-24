import { CONFIG } from '../config.ts'
import { DISH, isSnack } from '../data/dishes.ts'
import type { FxKey } from '../data/skills.ts'
import type { Branch, Customer, CustomerType, DayStats, GameState, LostReason, Player, Staff, Task, Zone } from '../types.ts'
import { eventEffects } from './events.ts'
import { dropIndex, extrasOf, hasSchool, indexKey, staffOf, type Extras } from './land.ts'
import { seating, stoveSpeeds } from './layout.ts'
import { demandGrowth, repMul } from './pace.ts'
import { addShopXp } from './progress.ts'
import { rnd, rndInt, rndWeighted } from './rng.ts'
import { addXp, managerBonus, ownFx, sharedFx, workSpeed } from './staff.ts'

const T = CONFIG.time
const C = CONFIG.customers
const D = CONFIG.demand
const TYPES = Object.keys(C.types) as CustomerType[]
const ZONES = Object.keys(CONFIG.zones) as Zone[]

export const emptyStats = (): DayStats => ({
  served: 0, groups: 0, revenue: 0, takeaway: 0, ingredients: 0, wages: 0, upkeep: 0, tax: 0, interest: 0, other: 0,
  lost: { ban: 0, don: 0, goiMon: 0, bep: 0, bung: 0, thuNgan: 0 }, dishes: {}, sat: 0,
})

interface Worker {
  s: Staff
  speed: number
  fx: Partial<Record<FxKey, number>>
}
/** Dữ liệu tính sẵn, không lưu vào ván; làm mới mỗi 2 giây hoặc khi có thay đổi */
interface BranchCache {
  b: Branch
  owner: Player
  staff: Worker[]
  managers: Staff[]
  extras: Extras
  garden: number
  fx: Record<FxKey, number>
  stoves: number[]
  speedMul: number
  kitchenMul: number
  patience: number
  price: number
  maxSeats: number
  school: boolean
  cleaner: boolean
  cashier: boolean
  ready: boolean
  /** có người vừa lên cấp, cần tính lại quán này */
  stale: boolean
  /** số nhóm khách mỗi ngày theo loại khách */
  rate: number[]
  total: number
}
interface Cache {
  slot: number
  key: object
  built: number
  list: BranchCache[]
}
const caches = new WeakMap<GameState, Cache>()
/** Giá, thực đơn, đồ đạc đổi nhưng đất và nhân sự thì không */
export const dropShops = (state: GameState) => void caches.delete(state)
export function dropCache(state: GameState) {
  caches.delete(state)
  dropIndex(state)
}

export const dishPrice = (p: Player, dish: string, b?: Branch) => Math.max(1, Math.round((p.prices[dish] ?? DISH[dish]!.price) * (b?.priceMul ?? 1)))

/** Mức giá trung bình của quán so với giá gợi ý */
export function priceLevel(p: Player, b: Branch) {
  let r = 0
  for (const d of b.menu) r += dishPrice(p, d, b) / DISH[d]!.price
  return b.menu.length ? r / b.menu.length : 1
}

// Bản đồ chia thành ô 2x2 lô để tính lượng khách quanh mỗi quán
const N = CONFIG.land.size
const G = N / 2
const DECAY: Float64Array[] = Array.from({ length: N * N }, (_, id) => {
  const x = id % N
  const y = Math.floor(id / N)
  return Float64Array.from({ length: G * G }, (_, c) => Math.exp(-(Math.abs((c % G) * 2 + 0.5 - x) + Math.abs(Math.floor(c / G) * 2 + 0.5 - y)) / D.distanceDecay))
})
const zoneCells = new WeakMap<GameState['lots'], number[][]>()
function cellsOf(state: GameState) {
  let z = zoneCells.get(state.lots)
  if (!z) {
    z = Array.from({ length: G * G }, () => ZONES.map(() => 0))
    for (const l of state.lots) z[Math.floor(l.y / 2) * G + Math.floor(l.x / 2)]![ZONES.indexOf(l.zone)]!++
    zoneCells.set(state.lots, z)
  }
  return z
}

export function dayCurve(kind: keyof typeof D.curves, phaseTime: number) {
  const c = D.curves[kind]
  const x = Math.min(0.9999, phaseTime / T.openSeconds) * (c.length - 1)
  const i = Math.floor(x)
  return c[i]! + (c[i + 1]! - c[i]!) * (x - i)
}

const ownMemo = new WeakMap<object, { n: number; fx: Worker['fx'] }>()
function ownAll(s: Staff): Worker['fx'] {
  const m = ownMemo.get(s.skills)
  if (m && m.n === s.skills.length) return m.fx
  const fx: Worker['fx'] = {}
  for (const k of ['cook', 'cookNuoc', 'cookNuong', 'cookBot', 'cookBig', 'cost', 'quality', 'take', 'serve', 'clean', 'cleanBig', 'pay', 'payBig', 'sub'] as FxKey[]) fx[k] = ownFx(s, k)
  ownMemo.set(s.skills, { n: s.skills.length, fx })
  return fx
}
function buildBranch(state: GameState, b: Branch): BranchCache {
  const owner = state.players[b.owner]!
  const all = staffOf(state, b.id)
  const extras = extrasOf(state, b)
  const fx = branchFx(state, b)
  const S = CONFIG.staff
  const seat = seating(b)
  let wp = 0
  let waiters = 0
  const managers: Staff[] = []
  const staff: Worker[] = []
  let cleaner = false
  let cashier = false
  let chef = false
  for (const s of all) {
    if (s.role === 'manager') {
      managers.push(s)
      continue
    }
    if (s.role === 'waiter') {
      waiters++
      wp += S.waiterPatience.perRarity * s.rarity + S.waiterPatience.perStar * (s.star - 1) + S.waiterPatience.perLevel * (s.level - 1)
    } else if (s.role === 'cleaner') cleaner = true
    else if (s.role === 'cashier') cashier = true
    else chef = true
    staff.push({ s, speed: workSpeed(s), fx: ownAll(s) })
  }
  const stoves = stoveSpeeds(b)
  return {
    b, owner, staff, managers, extras, garden: Math.min(extras.garden, CONFIG.buildingEffect.maxStack), fx, stoves,
    speedMul: 1 + managerBonus(managers) + fx.lead, kitchenMul: 1 + CONFIG.buildingEffect.kitchenSpeed * Math.min(extras.kitchen, CONFIG.buildingEffect.maxStack),
    patience: 1 + (waiters ? wp / waiters : 0) + fx.patience + seat.comfort, price: priceLevel(owner, b), maxSeats: seat.tables.reduce((m, t) => Math.max(m, t.seats), 0),
    school: hasSchool(state, owner), cleaner, cashier, ready: chef && waiters > 0 && !owner.bankrupt && b.menu.length > 0 && stoves.length > 0 && b.tables.length > 0, rate: [0, 0, 0, 0], total: 0, stale: false,
  }
}

/** Sức hút của một quán theo những gì ai cũng thấy được */
export const fame = (rep: number, level: number, stars: number, menu: number) => (rep / 3) ** D.reputationExp * (1 + D.levelPull * (level - 1)) * (1 + D.starPull * stars) * (1 + D.menuVarietyBonus * (menu - 4))

/** Khách trong thành phố chọn quán theo danh tiếng, khoảng cách, giá và số bàn trống */
function computeDemand(state: GameState, list: BranchCache[]) {
  const ev = eventEffects(state)
  const cells = cellsOf(state)
  const grow = ev.demand * demandGrowth(state)
  // nhu cầu của từng khu theo loại khách ở giờ này
  const zone = ZONES.map((z) => {
    const Z = CONFIG.zones[z]
    const base = Z.demand * grow * dayCurve(Z.curve, state.phaseTime) * (z === 'ngoaiO' ? 1 : ev.midDemand)
    const mix = Z.mix.map((m, i) => m * (TYPES[i] === 'sanhAn' ? ev.gourmet : 1))
    const sum = mix.reduce((a, m) => a + m, 0)
    return mix.map((m) => (base * m) / sum)
  })
  const need = cells.map((c) => TYPES.map((_, t) => c.reduce((a, n, z) => a + n * zone[z]![t]!, 0)))
  const util = list.map((c) => {
    if (!c.ready) return null
    const { b } = c
    let queue = 0
    for (const k of b.customers) if (k.state === 'queue') queue++
    const free = b.tables.some((t) => t.customer === null && !t.dirty)
    const avail = free ? 1 : queue >= C.maxQueue ? 0 : D.fullPenalty / (1 + D.queuePenalty * queue * queue)
    if (!avail) return null
    const l = state.lots[b.lot]!
    let near = 0
    for (const o of list) {
      if (o === c || o.b.kind !== b.kind) continue
      const q = state.lots[o.b.lot]!
      if (Math.abs(q.x - l.x) + Math.abs(q.y - l.y) <= D.nearDistance) near++
    }
    const pull =
      ((fame(b.reputation, b.level, b.stars, b.menu.length) * (1 + CONFIG.buildingEffect.parkingAttract * Math.min(c.extras.parking, CONFIG.buildingEffect.maxStack)) * (1 + c.fx.demand)) /
        (1 + D.sameKindNear * near)) * avail
    return TYPES.map((t) => (t === 'giaDinh' && c.maxSeats < C.familySeats ? 0 : pull * c.price ** -(C.types[t].priceSense * 1.6)))
  })
  for (const c of list) {
    c.rate = [0, 0, 0, 0]
    c.total = 0
  }
  for (const snack of [false, true]) {
    const group = list.map((_, i) => i).filter((i) => util[i] && isSnack(list[i]!.b.kind) === snack)
    if (!group.length) continue
    const decay = group.map((i) => DECAY[list[i]!.b.lot]!)
    const share = snack ? D.snackShare : 1
    for (let t = 0; t < TYPES.length; t++) {
      const u = group.map((i) => util[i]![t]!)
      for (let c = 0; c < cells.length; c++) {
        let sum = D.outside
        for (let k = 0; k < u.length; k++) sum += u[k]! * decay[k]![c]!
        const w = (need[c]![t]! * share) / sum
        for (let k = 0; k < u.length; k++) list[group[k]!]!.rate[t]! += w * u[k]! * decay[k]![c]!
      }
    }
  }
  for (const c of list) c.total = c.rate[0]! + c.rate[1]! + c.rate[2]! + c.rate[3]!
}

function cacheOf(state: GameState): Cache {
  const slot = Math.floor(state.clock / 2)
  let c = caches.get(state)
  const key = indexKey(state)
  if (c && c.key === key)
    for (let i = 0; i < c.list.length; i++) {
      const o = c.list[i]!
      if (o.stale) c.list[i] = Object.assign(buildBranch(state, o.b), { rate: o.rate, total: o.total })
    }
  if (c && c.slot === slot && c.key === key) return c
  // phần ít đổi (skill, bếp, giá) giữ lại vài nhịp, chỉ lượng khách là tính lại mỗi 2 giây
  if (c && c.key === key && slot - c.built < 6) c.slot = slot
  else c = { slot, key, built: slot, list: state.branches.map((b) => buildBranch(state, b)) }
  if (state.phase === 'open') computeDemand(state, c.list)
  caches.set(state, c)
  return c
}

function arrive(state: GameState, c: BranchCache, type: CustomerType) {
  const def = C.types[type]
  const { b, owner: p } = c
  const size = Math.min(c.maxSeats, rndInt(state, def.size[0], def.size[1]))
  const weights = b.menu.map((id) => {
    const d = DISH[id]!
    return d.appeal * def.scale[d.scale] * (dishPrice(p, id, b) / d.price) ** (-1.5 * def.priceSense) * (type === 'khachVoi' ? 5 / d.time : 1)
  })
  const dish = b.menu[rndWeighted(state, weights)]!
  const patience = def.patience
  b.customers.push({
    id: state.nextId++, type, size, look: rndInt(state, 0, 9), state: 'queue', patience, maxPatience: patience, table: -1, dish, price: dishPrice(p, dish, b), food: 'none', quality: 0.5, costMul: 1, t: 0, claimed: false,
  })
}

function rate(state: GameState, b: Branch, target: number, size: number, bonus: number) {
  const k = (CONFIG.reputation.dailyRate * repMul(state)) / Math.max(CONFIG.reputation.minGroupsPerDay, b.yesterdayGroups)
  const d = target - b.reputation
  b.reputation = Math.max(0, Math.min(CONFIG.reputation.max, b.reputation + Math.min(0.2, k * (0.8 + 0.1 * size)) * d * (d > 0 ? 1 + bonus : 1)))
}

function lose(state: GameState, c: BranchCache, k: Customer) {
  const { b } = c
  const why: LostReason = k.state === 'queue' ? (b.tables.some((t) => t.dirty) ? 'don' : 'ban') : k.state === 'order' ? 'goiMon' : k.food === 'ready' || k.food === 'serving' ? 'bung' : 'bep'
  b.stats.lost[why] += k.size
  // khách chưa có bàn chỉ hơi thất vọng, khách đã ngồi mà bị bỏ quên thì giận hơn
  rate(state, b, CONFIG.reputation.lostTarget + (k.state === 'queue' ? 1.3 : 0), k.size, 0)
}

export function satisfaction(q: { quality: number; wait: number; priceRatio: number; garden: number; type: CustomerType; fx?: number }) {
  const S = CONFIG.satisfaction
  const def = C.types[q.type]
  const price = Math.max(-0.1, (q.priceRatio - 1) * S.price * def.priceSense)
  return Math.max(0, Math.min(1, S.base + S.quality * q.quality + S.wait * q.wait + S.garden * q.garden + (q.fx ?? 0) - def.picky - price))
}

function payUp(state: GameState, c: BranchCache, k: Customer) {
  const { b, owner: p, fx } = c
  const def = C.types[k.type]
  const extra = fx.sat + (k.type === 'giaDinh' ? fx.satFamily : k.type === 'sanhAn' ? fx.satGourmet : k.type === 'khachVoi' ? fx.satRush : 0)
  const sat = satisfaction({ quality: k.quality, wait: Math.max(0, k.patience / k.maxPatience), priceRatio: k.price / DISH[k.dish]!.price, garden: c.garden, type: k.type, fx: extra })
  // mỗi bậc Sao Bếp Vàng cộng thêm xu trên từng suất
  const money = Math.round(k.price * k.size * (1 + fx.bill + (sat > 0.65 ? def.tip + fx.tip : 0))) + b.stars * CONFIG.shop.star.perServing * k.size
  p.cash += money
  p.served += k.size
  b.stats.revenue += money
  b.stats.served += k.size
  b.stats.groups++
  b.stats.sat += sat
  b.stats.dishes[k.dish] = (b.stats.dishes[k.dish] ?? 0) + k.size
  rate(state, b, sat * 5, k.size, fx.rep)
  addShopXp(state, b, k.size, fx.shopXp)
}

function freeTable(b: Branch, c: Customer, dirty: boolean) {
  const t = b.tables[c.table]
  if (t) {
    t.customer = null
    t.dirty = dirty
    t.claimed = false
  }
}

/** Giao việc tiếp theo cho một người đang rảnh */
function assign(c: BranchCache, w: Worker, cooks: number, ingredient: number): boolean {
  const { b } = c
  const TT = CONFIG.staff.taskTime
  const sp = w.speed * c.speedMul
  const f = (k: FxKey) => w.fx[k] ?? 0
  const start = (kind: Task['kind'], target: number, table: number, dur: number) => {
    w.s.task = { kind, target, table, t: 0, dur }
    return true
  }
  const pay = (mul: number) => {
    const k = b.customers.find((x) => x.state === 'pay' && !x.claimed)
    if (!k) return false
    k.claimed = true
    return start('pay', k.id, k.table, TT.pay / (sp * mul * (1 + f('pay') + (k.size >= 3 ? f('payBig') : 0))))
  }
  const clean = (mul: number) => {
    const i = b.tables.findIndex((t) => t.dirty && !t.claimed)
    if (i < 0) return false
    const t = b.tables[i]!
    t.claimed = true
    return start('clean', i, i, (TT.clean * (0.8 + 0.1 * t.seats)) / (sp * mul * (1 + f('clean') + (t.seats >= 4 ? f('cleanBig') : 0))))
  }
  switch (w.s.role) {
    case 'chef': {
      if (cooks >= c.stoves.length) return false
      const k = b.customers.find((x) => x.state === 'waitFood' && x.food === 'queued')
      if (!k) return false
      const d = DISH[k.dish]!
      const S = CONFIG.satisfaction
      k.food = 'cooking'
      const own = f('cook') + (d.cook === 'nuoc' ? f('cookNuoc') : d.cook === 'nuong' ? f('cookNuong') : d.cook === 'bot' ? f('cookBot') : 0) + (k.size >= 3 ? f('cookBig') : 0)
      k.quality = Math.min(1, S.qualityBase + S.qualityRarity * w.s.rarity + S.qualityStar * (w.s.star - 1) + S.qualityLevel * (w.s.level - 1) + f('quality'))
      const cost = Math.round(d.cost * k.size * ingredient * (1 - f('cost') - c.fx.allCost))
      c.owner.cash -= cost
      b.stats.ingredients += cost
      return start('cook', k.id, k.table, (d.time * (1 + C.orderSizeTime * (k.size - 1))) / (sp * c.kitchenMul * c.stoves[cooks]! * (1 + own)))
    }
    case 'cashier':
      return pay(1)
    case 'cleaner':
      return clean(1)
    case 'waiter': {
      const sub = CONFIG.staff.substituteSpeed * (1 + f('sub'))
      const ready = b.customers.find((k) => k.food === 'ready')
      if (ready) {
        ready.food = 'serving'
        return start('serve', ready.id, ready.table, TT.serve / (sp * (1 + f('serve'))))
      }
      if (!c.cashier && pay(sub)) return true
      if (!c.cleaner && b.customers.some((k) => k.state === 'queue') && !b.tables.some((t) => t.customer === null && !t.dirty) && clean(sub)) return true
      const o = b.customers.find((k) => k.state === 'order' && !k.claimed)
      if (o) {
        o.claimed = true
        return start('takeOrder', o.id, o.table, TT.takeOrder / (sp * (1 + f('take'))))
      }
      return !c.cleaner && clean(sub)
    }
    default:
      return false
  }
}

function finish(state: GameState, c: BranchCache, task: Task) {
  const { b } = c
  if (task.kind === 'clean') {
    const t = b.tables[task.target]
    if (t) {
      t.dirty = false
      t.claimed = false
    }
    return
  }
  const k = b.customers.find((x) => x.id === task.target)
  if (!k) return
  if (task.kind === 'takeOrder') {
    k.state = 'waitFood'
    k.food = 'queued'
    k.claimed = false
    k.patience = Math.min(k.maxPatience, k.patience + k.maxPatience * C.patienceRefill)
  } else if (task.kind === 'cook') k.food = 'ready'
  else if (task.kind === 'serve') {
    k.state = 'eat'
    k.food = 'none'
    k.t = 0
  } else if (task.kind === 'pay') {
    payUp(state, c, k)
    freeTable(b, k, true)
    b.customers.splice(b.customers.indexOf(k), 1)
  }
}

function tickBranch(state: GameState, c: BranchCache, dt: number, ev: ReturnType<typeof eventEffects>, onLevel: (p: Player, s: Staff) => void) {
  const { b, owner: p } = c
  if (c.extras.takeaway.length) {
    let inc = 0
    for (const l of c.extras.takeaway) inc += CONFIG.buildingEffect.takeawayIncome[l.zone]
    inc *= (b.reputation / 3) * ev.takeaway * demandGrowth(state) * (dt / T.openSeconds)
    p.cash += inc
    b.stats.takeaway += inc
  }
  // khách mới
  if (state.phaseTime <= T.openSeconds - T.lastCallSeconds && c.total > 0) {
    const e = (c.total * dt) / (T.openSeconds - T.lastCallSeconds)
    let n = Math.floor(e) + (rnd(state) < e % 1 ? 1 : 0)
    while (n-- > 0) arrive(state, c, TYPES[rndWeighted(state, c.rate)]!)
  }

  const drain = dt / c.patience
  let gone = false
  for (const k of b.customers) {
    if (k.state === 'eat') {
      k.t += dt
      if (k.t >= C.eatTime) {
        k.state = 'pay'
        k.claimed = false
      }
      continue
    }
    if (k.food === 'serving') continue
    k.patience -= drain * (k.state === 'pay' ? C.payDrain : k.food === 'cooking' ? 0.6 : 1)
    if (k.patience > 0) continue
    gone = true
    if (k.state === 'pay') {
      // đợi tính tiền quá lâu: để tiền trên bàn rồi về, không vui
      b.stats.lost.thuNgan += k.size
      payUp(state, c, k)
      freeTable(b, k, true)
    } else {
      lose(state, c, k)
      if (k.table >= 0) freeTable(b, k, false)
    }
    for (const w of c.staff) if (w.s.task && w.s.task.kind !== 'clean' && w.s.task.target === k.id) w.s.task = null
    k.table = -2
  }
  if (gone) b.customers = b.customers.filter((k) => k.table !== -2)

  // xếp khách vào bàn trống vừa cỡ nhất
  for (const k of b.customers) {
    if (k.state !== 'queue') continue
    let ti = -1
    for (let i = 0; i < b.tables.length; i++) {
      const t = b.tables[i]!
      if (t.customer !== null || t.dirty || t.seats < k.size) continue
      if (ti < 0 || t.seats < b.tables[ti]!.seats) ti = i
    }
    if (ti < 0) continue
    k.table = ti
    k.state = 'order'
    k.claimed = false
    k.patience = Math.min(k.maxPatience, k.patience + k.maxPatience * C.patienceRefill)
    b.tables[ti]!.customer = k.id
  }

  let cooks = 0
  for (const w of c.staff) if (w.s.task?.kind === 'cook') cooks++
  const ingredient = ev.ingredient
  for (const w of c.staff) {
    const s = w.s
    // người nhanh có thể làm xong vài việc trong một nhịp, thời gian thừa được tính tiếp
    let left = dt
    let worked = 0
    for (let guard = 0; guard < 8 && left > 0; guard++) {
      if (!s.task) {
        if (!assign(c, w, cooks, ingredient)) break
        if (s.role === 'chef') cooks++
      }
      const t: Task = s.task!
      const use = Math.min(left, t.dur - t.t)
      t.t += use
      left -= use
      worked += use
      if (t.t < t.dur - 1e-9) break
      s.task = null
      if (t.kind === 'cook') cooks--
      finish(state, c, t)
    }
    if (!worked) continue
    s.busy += worked
    if (addXp(state, s, worked, c.school, c.fx.teach)) {
      onLevel(p, s)
      c.stale = true
      w.speed = workSpeed(s)
    }
  }
  if (c.managers.length) {
    // quản lý bận theo lượng khách trong quán
    const load = Math.min(1, b.customers.length / Math.max(1, b.tables.length)) * 0.8 * dt
    for (const s of c.managers) {
      s.busy += load
      if (addXp(state, s, load, c.school, c.fx.teach)) onLevel(p, s)
    }
  }
}

export function tickBranches(state: GameState, dt: number, onLevel: (p: Player, s: Staff) => void) {
  const ev = eventEffects(state)
  for (const c of cacheOf(state).list) if (!c.owner.bankrupt) tickBranch(state, c, dt, ev, onLevel)
}

/** Hết giờ: khách đang ăn trả tiền rồi về, khách chưa có món về mà không trừ danh tiếng */
export function closeBranches(state: GameState) {
  for (const c of cacheOf(state).list) {
    const { b } = c
    for (const k of b.customers) if (k.state === 'eat' || k.state === 'pay' || k.food === 'ready' || k.food === 'serving') payUp(state, c, k)
    b.customers = []
    for (const t of b.tables) {
      t.customer = null
      t.dirty = false
      t.claimed = false
    }
    for (const s of staffOf(state, b.id)) s.task = null
    b.yesterdayGroups = b.stats.groups + Math.round(Object.values(b.stats.lost).reduce((a, n) => a + n, 0) / 1.7)
  }
}
/** Tác dụng chung của quán, dùng khi chốt sổ */
const fxMemo = new WeakMap<object, Map<number, Record<FxKey, number>>>()
export function branchFx(state: GameState, b: Branch) {
  const key = indexKey(state)
  let m = fxMemo.get(key)
  if (!m) fxMemo.set(key, (m = new Map()))
  let fx = m.get(b.id)
  if (!fx) m.set(b.id, (fx = sharedFx(staffOf(state, b.id))))
  return fx
}
/** Số khách dự kiến mỗi ngày của một quán ở thời điểm này, dùng cho kiểm thử */
export const demandOf = (state: GameState, id: number) => cacheOf(state).list.find((c) => c.b.id === id)?.total ?? 0
