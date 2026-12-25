import { promoFx, type PromoPower } from './marketing.ts'
import { CONFIG } from '../config.ts'
import { DISH, isSnack } from '../data/dishes.ts'
import type { FxKey } from '../data/skills.ts'
import type { Branch, Customer, CustomerType, DayStats, GameState, LostReason, Player, Staff, Task, Trip, Walker, Zone } from '../types.ts'
import { fairPrice, menuFit, mixOf, takeawayIncome, taste, tierOf } from './city.ts'
import { beautyOf, itemCounts } from './beauty.ts'
import { eventEffects } from './events.ts'
import { dropIndex, extrasOf, hasSchool, indexKey, staffOf, type Extras } from './land.ts'
import { levelAt, seating, stoveSpeeds, wholeSpace } from './layout.ts'
import { demandGrowth, repMul } from './pace.ts'
import { addShopXp } from './progress.ts'
import { rnd, rndInt, rndWeighted } from './rng.ts'
import { gainXp } from './investor.ts'
import { FAVORITE, regularPaid, regularSize, rollRegular } from './regulars.ts'
import { REGULARS } from '../data/regulars.ts'
import { noteLevel } from './unlock.ts'
import { addXp, managerBonus, ownFx, sharedFx, workSpeed } from './staff.ts'

const T = CONFIG.time
const C = CONFIG.customers
const D = CONFIG.demand
const TYPES = Object.keys(C.types) as CustomerType[]
const ZONES = Object.keys(CONFIG.zones) as Zone[]

export const emptyStats = (): DayStats => ({
  served: 0, groups: 0, revenue: 0, takeaway: 0, ingredients: 0, wages: 0, upkeep: 0, tax: 0, interest: 0, other: 0,
  lost: { ban: 0, don: 0, goiMon: 0, bep: 0, bung: 0, thuNgan: 0 }, dishes: {}, sat: 0, tripIn: {}, tripOut: {}, tripKept: 0, busy: 0, packed: 0,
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
  /** độ thoáng, -1 rất chật tới 1 thoáng đẹp */
  space: number
  /** độ đẹp 0..1 */
  beauty: number
  school: boolean
  cleaner: boolean
  cashier: boolean
  ready: boolean
  /** có người vừa lên cấp, cần tính lại quán này */
  stale: boolean
  /** số nhóm khách mỗi ngày theo loại khách */
  rate: number[]
  total: number
  /** thu nhập trung bình của khách đến quán, theo loại khách */
  income: number[]
  /** độ hợp thực đơn và giá theo [loại khách x mức thu nhập] */
  fit: Float64Array
  /** chương trình tiếp thị đang chạy ở quán */
  promo: PromoPower
  tier: number
  /** sức hút lúc này, đã tính bàn trống; 0 = không nhận thêm khách */
  pull: number
  free: boolean
  cheapest: number
}
interface Cache {
  slot: number
  key: object
  built: number
  list: BranchCache[]
  /** các ô phố đông thêm nhờ nhiều loại quán gần nhau */
  bonus: Float64Array
}
const caches = new WeakMap<GameState, Cache>()
/** Giá, thực đơn, đồ đạc đổi nhưng đất và nhân sự thì không */
export const dropShops = (state: GameState) => void caches.delete(state)
export function dropCache(state: GameState) {
  caches.delete(state)
  cityCells.delete(state)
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
/** Mức thu nhập làm tròn tới chục, để tính trước độ hợp thực đơn */
const LEVELS = 10
const levelOf = (income: number) => Math.min(LEVELS - 1, Math.max(0, Math.round(income / 10) - 1))
interface Cell {
  /** khách mỗi ngày của ô: [khu, loại khách] */
  need: { zone: number; mix: number[] }[]
  income: number
  level: number
}
const cityCells = new WeakMap<GameState, { day: number; cells: Cell[] }>()
/** Khi mật độ, thu nhập đổi giữa ngày (chỉ xảy ra trong kiểm thử) thì gọi dropCache */
function cellsOf(state: GameState): Cell[] {
  const old = cityCells.get(state)
  if (old && old.day === state.day) return old.cells
  const cells: Cell[] = Array.from({ length: G * G }, () => ({ need: [], income: 0, level: 0 }))
  const sum = cells.map(() => 0)
  for (const l of state.lots) {
    const i = Math.floor(l.y / 2) * G + Math.floor(l.x / 2)
    const c = cells[i]!
    const zone = ZONES.indexOf(l.zone)
    let n = c.need.find((x) => x.zone === zone)
    if (!n) c.need.push((n = { zone, mix: TYPES.map(() => 0) }))
    mixOf(l).forEach((m, t) => (n.mix[t]! += m * l.density))
    c.income += l.income * l.density
    sum[i]! += l.density
  }
  cells.forEach((c, i) => {
    c.income /= sum[i]!
    c.level = levelOf(c.income)
  })
  cityCells.set(state, { day: state.day, cells })
  return cells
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
function fitTable(b: Branch, price: number) {
  const out = new Float64Array(TYPES.length * LEVELS)
  TYPES.forEach((t, i) => {
    for (let q = 0; q < LEVELS; q++) {
      const income = (q + 1) * 10
      out[i * LEVELS + q] = menuFit(b.menu, t, income) * (price / fairPrice(income)) ** -(C.types[t].priceSense * 1.6 * (50 / income) ** CONFIG.city.priceSenseExp)
    }
  })
  return out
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
  const promo = promoFx(state, owner, b.id)
  return {
    b, owner, staff, managers, extras, garden: Math.min(extras.garden, CONFIG.buildingEffect.maxStack), fx, stoves,
    promo, speedMul: 1 + managerBonus(managers) + fx.lead + promo.speed, kitchenMul: 1 + CONFIG.buildingEffect.kitchenSpeed * Math.min(extras.kitchen, CONFIG.buildingEffect.maxStack),
    patience: 1 + (waiters ? wp / waiters : 0) + fx.patience + seat.comfort, price: priceLevel(owner, b), maxSeats: seat.tables.reduce((m, t) => Math.max(m, t.seats), 0), space: wholeSpace(b).mood, beauty: beautyOf(b, itemCounts(b.items)).share,
    school: hasSchool(state, owner), cleaner, cashier, ready: chef && waiters > 0 && !owner.bankrupt && b.menu.length > 0 && stoves.length > 0 && b.tables.length > 0, rate: [0, 0, 0, 0], total: 0, stale: false,
    income: [50, 50, 50, 50], fit: fitTable(b, priceLevel(owner, b)), tier: tierOf(b), pull: 0, free: false, cheapest: b.menu.reduce((m, d) => Math.min(m, dishPrice(owner, d, b)), Infinity),
  }
}

/** Sức hút của một quán theo những gì ai cũng thấy được */
export const fame = (rep: number, level: number, stars: number, menu: number) => (rep / 3) ** D.reputationExp * (1 + D.levelPull * (level - 1)) * (1 + D.starPull * stars) * (1 + D.menuVarietyBonus * (menu - 4))

/** Khách trong thành phố chọn quán theo danh tiếng, khoảng cách, giá và số bàn trống */
function computeDemand(state: GameState, list: BranchCache[], bonus: Float64Array) {
  const ev = eventEffects(state)
  const cells = cellsOf(state)
  // khách đi tiếp quán khác cũng tiêu tiền, nên lượt khách đầu giảm bớt để tổng chi tiêu cả phố không đổi
  const grow = ev.demand * demandGrowth(state) * (CONFIG.trip.on ? state.trips.scale : 1)
  // nhu cầu theo giờ của từng khu
  const zone = ZONES.map((z) => grow * dayCurve(CONFIG.zones[z].curve, state.phaseTime) * (z === 'ngoaiO' ? 1 : ev.midDemand))
  const need = cells.map((c, i) => TYPES.map((t, k) => c.need.reduce((a, n) => a + n.mix[k]! * zone[n.zone]!, 0) * bonus[i]! * (t === 'sanhAn' ? ev.gourmet : 1)))
  const pull = list.map((c) => {
    c.pull = 0
    if (!c.ready) return 0
    const { b } = c
    let queue = 0
    for (const k of b.customers) if (k.state === 'queue') queue++
    // khách đang trên đường tới cũng sẽ cần bàn
    let room = 0
    for (const t of b.tables) if (t.customer === null && !t.dirty) room++
    for (const w of state.walkers) if (w.to === b.id) room > 0 ? room-- : queue++
    const free = (c.free = room > 0)
    const avail = free ? 1 : queue >= C.maxQueue ? 0 : D.fullPenalty / (1 + D.queuePenalty * queue * queue)
    if (!avail) return 0
    const l = state.lots[b.lot]!
    let near = 0
    for (const o of list) {
      if (o === c || o.b.kind !== b.kind) continue
      const q = state.lots[o.b.lot]!
      if (Math.abs(q.x - l.x) + Math.abs(q.y - l.y) <= D.nearDistance) near += o.tier === c.tier ? 1 : D.otherTierNear
    }
    return (c.pull =
      ((fame(b.reputation, b.level, b.stars, b.menu.length) * (1 + CONFIG.buildingEffect.parkingAttract * Math.min(c.extras.parking, CONFIG.buildingEffect.maxStack)) * (1 + c.fx.demand + c.promo.demand) * (state.support?.player === b.owner ? 1 + CONFIG.support.demand : 1)) /
        (1 + D.sameKindNear * near)) * avail)
  })
  for (const c of list) {
    c.rate = [0, 0, 0, 0]
    c.income = [0, 0, 0, 0]
    c.total = 0
  }
  for (const snack of [false, true]) {
    const group = list.filter((c, i) => pull[i] && isSnack(c.b.kind) === snack)
    if (!group.length) continue
    const decay = group.map((c) => DECAY[c.b.lot]!)
    const share = snack ? D.snackShare : 1
    for (let t = 0; t < TYPES.length; t++) {
      const family = TYPES[t] === 'giaDinh'
      const base = group.map((c) => (family && c.maxSeats < C.familySeats ? 0 : c.pull))
      const w = new Float64Array(group.length)
      for (let i = 0; i < cells.length; i++) {
        let sum = D.outside
        const at = t * LEVELS + cells[i]!.level
        for (let k = 0; k < w.length; k++) sum += w[k] = base[k]! * decay[k]![i]! * group[k]!.fit[at]!
        const n = (need[i]![t]! * share) / sum
        for (let k = 0; k < w.length; k++) {
          const v = n * w[k]!
          group[k]!.rate[t]! += v
          group[k]!.income[t]! += v * cells[i]!.income
        }
      }
    }
  }
  for (const c of list) {
    for (let t = 0; t < TYPES.length; t++) c.income[t] = c.rate[t]! > 0 ? c.income[t]! / c.rate[t]! : 50
    c.total = c.rate[0]! + c.rate[1]! + c.rate[2]! + c.rate[3]!
  }
}
/** Mỗi ô phố đông thêm chút ít nếu quanh đó có nhiều loại quán */
function mixBonus(state: GameState, list: BranchCache[]) {
  const out = new Float64Array(G * G).fill(1)
  for (let i = 0; i < out.length; i++) {
    const kinds = new Set<string>()
    for (const c of list) {
      const l = state.lots[c.b.lot]!
      if (c.ready && Math.abs((i % G) * 2 + 0.5 - l.x) + Math.abs(Math.floor(i / G) * 2 + 0.5 - l.y) <= D.nearDistance + 0.5) kinds.add(c.b.kind)
    }
    if (kinds.size > 1) out[i] = 1 + Math.min(CONFIG.city.mixMax, CONFIG.city.mixBonus * (kinds.size - 1))
  }
  return out
}

function cacheOf(state: GameState): Cache {
  const slot = Math.floor(state.clock / 2)
  let c = caches.get(state)
  const key = indexKey(state)
  if (c && c.key === key)
    for (let i = 0; i < c.list.length; i++) {
      const o = c.list[i]!
      if (o.stale) c.list[i] = Object.assign(buildBranch(state, o.b), { rate: o.rate, total: o.total, income: o.income, pull: o.pull, free: o.free })
    }
  if (c && c.slot === slot && c.key === key) return c
  // phần ít đổi (skill, bếp, giá) giữ lại vài nhịp, chỉ lượng khách là tính lại mỗi 2 giây
  if (c && c.key === key && slot - c.built < 6) c.slot = slot
  else {
    const list = state.branches.map((b) => buildBranch(state, b))
    c = { slot, key, built: slot, list, bonus: mixBonus(state, list) }
  }
  if (state.phase === 'open') computeDemand(state, c.list, c.bonus)
  caches.set(state, c)
  return c
}

const TR = CONFIG.trip
/** Độ đói và tiền mang theo của một nhóm vừa ra khỏi nhà */
function newTrip(state: GameState, type: CustomerType, income: number, snack: boolean): Trip {
  const H = TR.hunger
  const tour = state.event?.type === 'duLich' ? TR.tourHunger : 1
  const [a, b] = TR.budget.range
  return {
    hunger: Math.max(15, (H.from + H.span * rnd(state) ** H.exp) * TR.hungerType[type] * tour - (snack ? H.snackLess : 0)), income: Math.round(income), stops: 0, seen: [],
    budget: Math.round((TR.budget.base + TR.budget.perIncome * income) * (a! + (b! - a!) * rnd(state))),
  }
}
function arrive(state: GameState, c: BranchCache, type: CustomerType, from?: Walker, first = false) {
  const { b, owner: p } = c
  const reg = from ? null : first ? null : rollRegular(state, p, b)
  if (reg !== null) type = 'binhDan'
  const def = C.types[type]
  const size = from?.size ?? Math.min(c.maxSeats, reg !== null ? regularSize(p, reg) : rndInt(state, def.size[0], def.size[1]))
  const trip = from?.trip ?? newTrip(state, type, c.income[TYPES.indexOf(type)]!, isSnack(b.kind))
  const weights = b.menu.map((id) => {
    const d = DISH[id]!
    const price = dishPrice(p, id, b)
    if (price > trip.budget) return 0
    return d.appeal * def.scale[d.scale] * taste(d.scale, trip.income) * (price / d.price / fairPrice(trip.income)) ** (-1.5 * def.priceSense) * (type === 'khachVoi' ? 5 / d.time : 1)
  })
  // không món nào vừa túi tiền thì gọi món rẻ nhất; khách quen gọi món ruột nếu quán có bán
  const fav = reg === null ? undefined : FAVORITE[reg]
  const dish = fav && b.menu.includes(fav) ? fav : weights.some((w) => w > 0) ? b.menu[rndWeighted(state, weights)]! : b.menu.reduce((x, d) => (dishPrice(p, d, b) < dishPrice(p, x, b) ? d : x))
  const patience = def.patience
  trip.seen.push(b.id)
  const k: Customer = {
    id: from?.id ?? state.nextId++, type, size, look: from?.look ?? (reg === null ? rndInt(state, 0, 9) : REGULARS[reg]!.look), state: 'queue', patience, maxPatience: patience, table: -1, dish, price: dishPrice(p, dish, b), food: 'none', quality: 0.5, costMul: 1, t: 0, claimed: false, trip,
  }
  if (reg !== null) k.reg = reg
  if (first) k.first = true
  b.customers.push(k)
}

/** Nhóm khách vừa rời quán: còn đói, còn tiền thì tìm quán kế tiếp gần đó, không thì về nhà */
function leave(state: GameState, c: BranchCache, k: Pick<Customer, 'id' | 'type' | 'size' | 'look' | 'trip'>, sat: number | null) {
  const { trip } = k
  const quit = sat === null
  const done = () => {
    if (trip.stops) state.trips.count[Math.min(3, trip.stops) - 1]!++
  }
  if (!TR.on || state.phase !== 'open' || state.phaseTime > T.openSeconds - T.lastCallSeconds) return done()
  if (trip.hunger < TR.hungryFrom || trip.stops >= TR.maxStops || trip.seen.length > TR.maxStops || (k.type === 'khachVoi' && trip.stops)) return done()
  const here = state.lots[c.b.lot]!
  const t = TYPES.indexOf(k.type)
  const ateMain = !quit && !isSnack(c.b.kind)
  const list = caches.get(state)!.list
  const weights = list.map((o) => {
    if (!o.pull || trip.seen.includes(o.b.id) || o.cheapest > trip.budget || o.maxSeats < k.size) return 0
    const l = state.lots[o.b.lot]!
    const d = Math.abs(l.x - here.x) + Math.abs(l.y - here.y)
    if (d > TR.radius) return 0
    const snack = isSnack(o.b.kind)
    return o.pull * (o.free ? 1 : TR.crowded) * o.fit[t * LEVELS + levelOf(trip.income)]! * Math.exp(-d / D.distanceDecay) * (snack ? (ateMain ? TR.snackAfterMain : 1) : trip.hunger < 35 ? TR.mainWhenLight : 1) * (sat !== null && sat >= TR.happyFrom && o.b.owner === c.b.owner ? TR.sameOwner : 1)
  })
  const sum = weights.reduce((a, w) => a + w, 0)
  if (sum <= 0) return done()
  const pick = rndWeighted(state, [...weights, TR.goHome])
  const next = list[pick]
  if (!next) return done()
  const l = state.lots[next.b.lot]!
  state.walkers.push({ id: k.id, type: k.type, size: k.size, look: k.look, trip, from: c.b.id, to: next.b.id, t: 0, dur: TR.walk.base + TR.walk.perLot * (Math.abs(l.x - here.x) + Math.abs(l.y - here.y)), quit })
  const st = c.b.stats
  st.tripOut[next.b.id] = (st.tripOut[next.b.id] ?? 0) + 1
  if (next.b.owner === c.b.owner) st.tripKept++
}
function tickWalkers(state: GameState, list: BranchCache[], dt: number) {
  if (!state.walkers.length) return
  let gone = false
  for (const w of [...state.walkers]) {
    w.t += dt
    if (w.t < w.dur) continue
    gone = true
    const c = list.find((x) => x.b.id === w.to)
    if (c && c.b.customers.length > c.b.tables.length + C.maxQueue) {
      // tới nơi thì quán chật kín: xem quán khác gần đó
      w.trip.seen.push(c.b.id)
      leave(state, c, w, null)
      continue
    }
    if (!c?.ready) {
      if (w.trip.stops) state.trips.count[Math.min(3, w.trip.stops) - 1]!++
      continue
    }
    c.b.stats.tripIn[w.from] = (c.b.stats.tripIn[w.from] ?? 0) + 1
    arrive(state, c, w.type, w)
  }
  if (gone) state.walkers = state.walkers.filter((w) => w.t < w.dur)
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
  leave(state, c, k, null)
}

const SP = CONFIG.shop.space
/** Độ thoáng làm loại khách này hài lòng thêm bớt bao nhiêu, và chi thêm bớt bao nhiêu phần */
export const spaceSat = (mood: number, type: CustomerType) => mood * (mood > 0 ? SP.satAiry : SP.satTight) * SP.care[type]
export const spaceBill = (mood: number, type: CustomerType) => mood * (mood > 0 ? SP.billAiry : SP.billTight)[type]

export function satisfaction(q: { quality: number; wait: number; priceRatio: number; garden: number; type: CustomerType; fx?: number }) {
  const S = CONFIG.satisfaction
  const def = C.types[q.type]
  const price = Math.max(-0.1, (q.priceRatio - 1) * S.price * def.priceSense)
  return Math.max(0, Math.min(1, S.base + S.quality * q.quality + S.wait * q.wait + S.garden * q.garden + (q.fx ?? 0) - def.picky - price))
}

function payUp(state: GameState, c: BranchCache, k: Customer) {
  const { b, owner: p, fx } = c
  const def = C.types[k.type]
  const extra = fx.sat + (k.type === 'giaDinh' ? fx.satFamily : k.type === 'sanhAn' ? fx.satGourmet : k.type === 'khachVoi' ? fx.satRush : 0) + Math.min(CONFIG.shop.moodCap, spaceSat(c.space, k.type) + CONFIG.shop.beauty.sat * c.beauty + c.promo.sat)
  const sat = satisfaction({ quality: k.quality, wait: Math.max(0, k.patience / k.maxPatience), priceRatio: k.price / DISH[k.dish]!.price / fairPrice(k.trip.income), garden: c.garden, type: k.type, fx: extra })
  // mỗi bậc Sao Bếp Vàng cộng thêm xu trên từng suất
  let money = Math.round(k.price * k.size * (1 + fx.bill + c.promo.spend + spaceBill(c.space, k.type) + CONFIG.shop.beauty.bill * c.beauty + (sat > 0.65 ? def.tip + fx.tip : 0))) + b.stars * CONFIG.shop.star.perServing * k.size
  if (k.reg !== undefined) money += regularPaid(state, p, k.reg, sat, money)
  p.cash += money
  p.served += k.size
  gainXp(state, p, 'khach', k.size)
  if (sat >= CONFIG.investor.happyFrom) gainXp(state, p, 'haiLong', k.size)
  b.stats.revenue += money
  b.stats.served += k.size
  b.stats.groups++
  b.stats.sat += sat
  b.stats.dishes[k.dish] = (b.stats.dishes[k.dish] ?? 0) + k.size
  rate(state, b, sat * 5, k.size, fx.rep + c.promo.rep)
  if (addShopXp(state, b, k.size, fx.shopXp)) {
    noteLevel(state, p, b)
    gainXp(state, p, 'capQuan')
  }
  const { trip } = k
  if (trip.stops || trip.seen.length > 1) state.trips.more += money
  else state.trips.first += money
  trip.stops++
  trip.hunger -= TR.fill[DISH[k.dish]!.scale]
  trip.budget -= k.price
  leave(state, c, k, sat)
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
  // lên lầu ghi món, bưng món, dọn bàn thì lâu hơn; nấu và tính tiền ở tầng trệt
  const start = (kind: Task['kind'], target: number, table: number, time: number) => {
    const f = kind === 'cook' || kind === 'pay' ? 0 : levelAt(b.tables[table] ?? {})
    const dur = time * (1 + CONFIG.shop.storey.slow * f)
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
      if (!k.charged) {
        c.owner.cash -= cost
        b.stats.ingredients += cost
        k.charged = true
      }
      return start('cook', k.id, k.table, ((k.first ? CONFIG.start.firstCook : 1) * d.time * (1 + C.orderSizeTime * (k.size - 1))) / (sp * c.kitchenMul * c.stoves[cooks]! * (1 + own)))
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
    k.charged = false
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
    for (const l of c.extras.takeaway) inc += takeawayIncome(l)
    inc *= (b.reputation / 3) * ev.takeaway * demandGrowth(state) * (dt / T.openSeconds)
    p.cash += inc
    b.stats.takeaway += inc
  }
  // khách đầu tiên tới ngay khi vừa mở cửa hàng, để người mới thấy quán chạy liền
  if (state.phaseTime <= 1 && state.day === p.joined && b.id === p.firstBranch && !b.customers.length && !b.stats.groups && b.tables.length) arrive(state, c, 'binhDan', undefined, true)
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
      if (k.t >= C.eatTime[DISH[k.dish]!.scale] * (k.first ? CONFIG.start.firstEat : 1)) {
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
      // cùng cỡ thì ngồi tầng thấp trước
      if (ti < 0 || t.seats < b.tables[ti]!.seats || (t.seats === b.tables[ti]!.seats && levelAt(t) < levelAt(b.tables[ti]!))) ti = i
    }
    if (ti < 0) continue
    k.table = ti
    k.state = 'order'
    k.claimed = false
    k.patience = Math.min(k.maxPatience, k.patience + k.maxPatience * C.patienceRefill)
    b.tables[ti]!.customer = k.id
  }

  let used = 0
  for (const t of b.tables) if (t.customer !== null || t.dirty) used++
  if (b.tables.length) b.stats.busy += (dt * used) / b.tables.length
  if (used === b.tables.length) b.stats.packed += dt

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
  const { list } = cacheOf(state)
  tickWalkers(state, list, dt)
  for (const c of list) if (!c.owner.bankrupt) tickBranch(state, c, dt, ev, onLevel)
}

/** Hết giờ: khách đang ăn trả tiền rồi về, khách chưa có món về mà không trừ danh tiếng */
export function closeBranches(state: GameState) {
  for (const w of state.walkers) if (w.trip.stops) state.trips.count[Math.min(3, w.trip.stops) - 1]!++
  state.walkers = []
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
    b.recent = [...b.recent, { day: state.day, groups: b.stats.groups, sat: b.stats.groups ? b.stats.sat / b.stats.groups : 0, lost: { ...b.stats.lost } }].slice(-CONFIG.marketing.recentDays)
    b.lastFull = [Math.min(1, b.stats.busy / CONFIG.time.openSeconds), Math.min(1, b.stats.packed / CONFIG.time.openSeconds), b.stats.lost.ban + b.stats.lost.don]
    b.yesterdayGroups = b.stats.groups + Math.round(Object.values(b.stats.lost).reduce((a, n) => a + n, 0) / 1.7)
  }
}
/** Đầu ngày: chỉnh lượng khách ban đầu theo phần chi tiêu của các lượt ghé tiếp hôm qua */
export function resetTrips(state: GameState) {
  const { first, more, scale } = state.trips
  const want = first > 0 ? first / (first + more) : 1
  state.trips = { first: 0, more: 0, count: [0, 0, 0], scale: Math.round((scale * 0.4 + want * 0.6) * 1e4) / 1e4 }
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
