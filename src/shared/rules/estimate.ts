import { CONFIG } from '../config.ts'
import { CUISINES, DISH, DISHES, isSnack, SNACKS, type Scale } from '../data/dishes.ts'
import type { BuildingType, CustomerType, ShopKind } from '../types.ts'
import type { ClientView, LotView, MyBranch } from '../view.ts'
import { fairPrice, goodScale, menuFit, mixOf, taste } from './city.ts'
import { costMul } from './pace.ts'
import { bestMenu, starterMenu } from './progress.ts'
import { tableCap } from './layout.ts'
import { fame, spaceBill, spaceSat } from './restaurant.ts'

/**
 * Ước tính khách và lãi của một lô, chỉ dựa vào những gì ai cũng nhìn thấy trên bản đồ (ClientView).
 * Bảng thông tin lô đất và máy chơi dùng chung các hàm này.
 */
const D = CONFIG.demand
const TYPES = Object.keys(CONFIG.customers.types) as CustomerType[]
const nT = TYPES.length

/** Số người trung bình một nhóm */
export const GUESTS = 1.9

// ---------- lãi gộp trung bình một khách của một thực đơn ----------

/** Theo từng món: trọng số chọn món và trọng số x lãi của từng loại khách */
export const WEIGHT: Record<string, Float64Array> = Object.fromEntries(
  DISHES.map((d) => [d.id, Float64Array.from({ length: nT * 2 }, (_, k) => d.appeal * CONFIG.customers.types[TYPES[k % nT]!].scale[d.scale] * (k < nT ? 1 : d.price - d.cost))]),
)
/** Mức thu nhập làm tròn tới chục */
export const levelOf = (income: number) => Math.min(9, Math.max(0, Math.round(income / 10) - 1))
const SCALES = Object.keys(CONFIG.city.taste) as Scale[]
const LIKE = Array.from({ length: 10 }, (_, q) => Object.fromEntries(SCALES.map((s) => [s, taste(s, (q + 1) * 10)])) as Record<Scale, number>)
export type Place = Pick<LotView, 'zone' | 'income'>
const likes = (id: string, l: Place) => LIKE[levelOf(l.income)]![DISH[id]!.scale]

export function menuSum(ids: string[], l: Place) {
  const s = new Float64Array(nT * 2)
  for (const id of ids) {
    const w = WEIGHT[id]!
    const k = likes(id, l)
    for (let i = 0; i < nT * 2; i++) s[i]! += w[i]! * k
  }
  return s
}
/** Lãi gộp một khách khi thực đơn thêm món này, bỏ món kia */
export function sumMargin(s: Float64Array, l: Place, add?: string, drop?: string): number {
  const mix = mixOf(l)
  const a = add ? WEIGHT[add]! : null
  const d = drop ? WEIGHT[drop]! : null
  const ka = add ? likes(add, l) : 0
  const kd = drop ? likes(drop, l) : 0
  let total = 0
  for (let t = 0; t < nT; t++) {
    const w = s[t]! + (a ? a[t]! * ka : 0) - (d ? d[t]! * kd : 0)
    if (w > 1e-9) total += (mix[t]! * (s[t + nT]! + (a ? a[t + nT]! * ka : 0) - (d ? d[t + nT]! * kd : 0))) / w
  }
  return total
}
export const menuMargin = (ids: string[], l: Place) => sumMargin(menuSum(ids, l), l)

const fitMemo = new Map<string, Float64Array>()
/** Độ hợp của thực đơn theo 10 mức thu nhập, tính trung bình các loại khách của khu */
export function fitCurve(menu: string[], l: Place): Float64Array {
  const key = `${l.zone}|${menu.join()}`
  let f = fitMemo.get(key)
  if (!f) {
    const mix = mixOf(l)
    f = Float64Array.from({ length: 10 }, (_, q) => TYPES.reduce((a, t, i) => a + mix[i]! * menuFit(menu, t, (q + 1) * 10) * fairPrice((q + 1) * 10) ** (CONFIG.customers.types[t].priceSense * 1.6 * (50 / ((q + 1) * 10)) ** CONFIG.city.priceSenseExp), 0))
    if (fitMemo.size > 4000) fitMemo.clear()
    fitMemo.set(key, f)
  }
  return f
}

// ---------- lượng khách ----------

export type ShopLook = { reputation: number; level: number; stars: number; menu: number; price: number; fit?: Float64Array }
export type DemandMap = ReturnType<typeof makeMap>
const maps = new WeakMap<ClientView, DemandMap>()
export function demandMap(v: ClientView): DemandMap {
  let m = maps.get(v)
  if (!m) maps.set(v, (m = makeMap(v)))
  return m
}
const DECAY = Array.from({ length: 40 }, (_, d) => Math.exp(-d / D.distanceDecay))
/** Số nhóm khách mỗi ngày mà một quán như `me` đặt ở từng lô có thể có */
function makeMap(v: ClientView) {
  const shops = v.lots.filter((l) => l.shop)
  const pull = (s: ShopLook) => fame(s.reputation, s.level, s.stars, s.menu) * s.price ** -1.7
  const press = [new Float64Array(v.lots.length), new Float64Array(v.lots.length)]
  for (const s of shops) {
    const u = pull(s.shop!)
    const f = press[isSnack(s.shop!.kind) ? 1 : 0]!
    for (const l of v.lots) f[l.id]! += u * DECAY[Math.abs(l.x - s.x) + Math.abs(l.y - s.y)]!
  }
  const level = v.lots.map((l) => levelOf(l.income))
  /** `rivals` = sức ép thêm từ những quán có thể mọc lên sau này */
  return (at: LotView, kind: ShopKind, me: ShopLook, ignore?: LotView, rivals = 0) => {
    const snack = isSnack(kind)
    const u = pull(me)
    const f = press[snack ? 1 : 0]!
    const old = ignore?.shop && isSnack(ignore.shop.kind) === snack ? pull(ignore.shop) : 0
    let g = 0
    for (const l of v.lots) {
      const d = Math.abs(l.x - at.x) + Math.abs(l.y - at.y)
      if (d > 9) continue
      const w = u * DECAY[d]! * (me.fit ? me.fit[level[l.id]!]! : 1)
      g += (l.density * w) / (D.outside + rivals + f[l.id]! - (ignore ? old * DECAY[Math.abs(l.x - ignore.x) + Math.abs(l.y - ignore.y)]! : 0) + w)
    }
    let near = 0
    for (const s of shops) if (s.id !== at.id && s.shop!.kind === kind && Math.abs(s.x - at.x) + Math.abs(s.y - at.y) <= D.nearDistance) near++
    let more = 0
    if (snack) {
      // khách ăn món chính quanh đây còn ghé tiếp quán món phụ
      let mains = 0
      let snacks = 1
      for (const s of shops) if (s.id !== at.id && Math.abs(s.x - at.x) + Math.abs(s.y - at.y) <= CONFIG.trip.radius) isSnack(s.shop!.kind) ? snacks++ : mains++
      more = Math.min(16, (mains * 5) / snacks)
    }
    return (g * (snack ? D.snackShare : 1)) / (1 + D.sameKindNear * near) + more
  }
}

// ---------- xếp quán kiểu nào ----------

/** Lãi gộp một khách của quán: theo sổ hôm nay nếu đã đủ khách, không thì theo thực đơn */
export const marginOf = (v: ClientView, b: MyBranch) => (b.stats.served > 8 ? (b.stats.revenue - b.stats.ingredients) / b.stats.served : menuMargin(b.menu, v.lots[b.lot]!) * b.priceMul)
/** Số nhóm khách mỗi ngày muốn tới quán này, nếu lúc nào cũng còn bàn */
export function wantOf(v: ClientView, b: MyBranch, dm = demandMap(v)) {
  const l = v.lots[b.lot]!
  return dm(l, b.kind, { reputation: b.reputation, level: b.level, stars: b.stars, menu: b.menu.length, price: b.priceMul, fit: fitCurve(b.menu, l) }, l)
}
/**
 * Lãi gộp mỗi ngày khi quán bày `tables` bàn với độ thoáng `mood` (-1..1) và đã chạy ổn: ít bàn thì đón được ít khách,
 * thoáng thì khách hài lòng nên danh tiếng và tiền mỗi khách tăng. Tính từ độ thoáng đang có, nên so các kiểu với nhau được.
 */
export function layoutGain(v: ClientView, b: MyBranch, tables: number, mood: number, want = wantOf(v, b)) {
  let turns = 0
  for (const d of b.menu) turns += CONFIG.customers.turns[DISH[d]!.scale]
  turns /= Math.max(1, b.menu.length)
  // sổ của quán đáng tin hơn bản đồ: bàn xoay nhanh hơn dự tính thì theo sổ, đang kín bàn thì khách muốn tới còn nhiều hơn số đã phục vụ
  const got = Math.max(b.stats.groups, b.yesterdayGroups)
  const now = Math.max(1, b.tables)
  if (got > 6) {
    turns = Math.max(turns, got / now)
    want = Math.max(want, got / (1 - Math.min(0.97, got / (now * turns)) ** 4) ** 0.25)
  }
  const mix = mixOf(v.lots[b.lot]!)
  let sat = 0
  let bill = 0
  TYPES.forEach((t, i) => {
    sat += mix[i]! * (spaceSat(mood, t) - spaceSat(b.mood, t))
    bill += mix[i]! * (spaceBill(mood, t) - spaceBill(b.mood, t))
  })
  const come = want * (Math.max(0.5, Math.min(5, b.reputation + sat * 5)) / b.reputation) ** D.reputationExp
  const room = tables * turns
  // gần kín bàn thì khách bắt đầu ngại vào
  const served = (come * room) / (come ** 4 + room ** 4) ** 0.25
  return served * GUESTS * marginOf(v, b) * (1 + bill)
}
/** Kiểu tự xếp lời nhất khi đã mua đủ bàn cho kiểu đó */
export function bestLayout(v: ClientView, b: MyBranch, want = wantOf(v, b)) {
  const gains = [-1, 0, 1].map((mood, style) => layoutGain(v, b, tableCap(b.room, style), mood, want))
  return { gains, style: gains.indexOf(Math.max(...gains)) }
}

// ---------- mở quán ở đâu, bán gì ----------

/** Thực đơn mẫu của một hướng theo quy mô, dùng để ước tính quán đã đứng vững */
const refMemo = new Map<string, string[]>()
export function sampleMenu(kind: ShopKind, scale: Scale): string[] {
  const key = `${kind}${scale}`
  let m = refMemo.get(key)
  if (!m) {
    const all = DISHES.filter((d) => d.cuisine === kind)
    const pick = (s: Scale, n: number) => bestMenu({ owned: all.filter((d) => d.scale === s).map((d) => d.id) }, { kind, level: 20, recognized: true }).slice(0, n)
    m = isSnack(kind) ? starterMenu(kind).concat(pick('phu', 8)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 8) : scale === 'binhDan' ? pick('binhDan', 10) : scale === 'trungLuu' ? [...pick('trungLuu', 7), ...pick('binhDan', 3)] : [...pick('sangTrong', 7), ...pick('trungLuu', 3)]
    refMemo.set(key, m)
  }
  return m
}

/** Phố rồi sẽ đông quán hơn bây giờ */
const FUTURE = 1.6
export const chainOf = (v: ClientView) => v.branches.reduce((n, b) => n + (isSnack(b.kind) ? CONFIG.shop.snackChain : 1), 0)
export interface LotPlan {
  shop: ShopKind
  type: BuildingType
  scale: Scale
  /** số khách và lãi mỗi ngày khi quán đã đứng vững */
  guests: number
  gain: number
  /** vốn xây, mở rộng, sắm đồ và học món, chưa kể tiền đất */
  cost: number
}
/** Quán đứng vững (cấp 10, danh tiếng 3,8, phòng vừa với lượng khách) bán quy mô món này ở lô này thì lời bao nhiêu */
export function matureShop(v: ClientView, l: LotView, shop: ShopKind, scale: Scale, dm = demandMap(v)): LotPlan {
  const snack = isSnack(shop)
  const menu = sampleMenu(shop, scale)
  const H = CONFIG.shop
  // quán đứng vững đặt giá theo túi tiền của khu
  const fair = fairPrice(l.income)
  const want = dm(l, shop, { reputation: 3.8, level: 10, stars: 0, menu: menu.length, price: fair, fit: fitCurve(menu, l) }, undefined, FUTURE)
  const margin = GUESTS * menuMargin(menu, l) * (1 + (fair - 1) * 1.55) * 0.85
  const W = CONFIG.staff.baseWage
  // món càng cầu kỳ càng lâu nấu nên cần thêm bếp và người
  const time = menu.reduce((a, d) => a + DISH[d]!.time, 0) / menu.length
  const k = costMul(v)
  const learn = snack ? 160 : menu.reduce((a, d) => a + (v.me.owned.includes(d) ? 0 : DISH[d]!.learn), 0) * 0.6 * k
  let best: LotPlan | null = null
  let build = v.buildCosts[snack ? 'snack' : 'branch'] + learn
  // phòng rộng tới đâu là vừa với lượng khách của lô
  for (let r = 0; r < (snack ? 1 : H.rooms.length); r++) {
    const room = H.rooms[r]!
    build += room.cost * k
    const g = Math.min(want, room.tables * CONFIG.customers.turns[scale])
    const gain = g * margin - W.chef - W.waiter - g * (snack ? 2 : 2.3 + 0.2 * time) - H.upkeepBase - H.upkeepPerRoom * r - H.chainUpkeep * chainOf(v) * (snack ? H.snackChain : 1)
    const cost = build + g * (snack ? 16 : 26) * k
    const p: LotPlan = { shop, type: snack ? 'snack' : 'branch', scale, guests: Math.round(g * GUESTS), gain, cost }
    if (!best || gain / (cost + l.price) > best.gain / (best.cost + l.price)) best = p
  }
  return best!
}
/** Phương án lời nhất trên vốn (kể cả tiền đất) cho một lô */
export function bestPlan(v: ClientView, l: LotView, dm = demandMap(v)): LotPlan {
  let best: LotPlan | null = null
  let top = -Infinity
  for (const shop of [...CUISINES, ...SNACKS] as ShopKind[])
    for (const scale of isSnack(shop) ? (['phu'] as Scale[]) : (['binhDan', 'trungLuu', 'sangTrong'] as Scale[])) {
      const p = matureShop(v, l, shop, scale, dm)
      const s = p.gain / (p.cost + l.price)
      if (s > top) {
        top = s
        best = p
      }
    }
  return best!
}
/** Số ngày thu hồi vốn cả đất lẫn quán */
export const payback = (l: Pick<LotView, 'price'>, p: LotPlan) => (p.gain > 0 ? (l.price + p.cost) / p.gain : Infinity)

/** Tóm tắt cho người chơi xem: khoảng lãi, đối thủ gần đó, quy mô món hợp */
export function lotAdvice(v: ClientView, l: LotView) {
  const plan = bestPlan(v, l)
  const near = v.lots.filter((x) => x.shop && x.id !== l.id && x.owner !== v.you && Math.abs(x.x - l.x) + Math.abs(x.y - l.y) <= D.nearDistance)
  const tens = (n: number) => Math.round(n / 10) * 10
  return { plan, scale: goodScale(l.income), rivals: near, low: tens(plan.gain * 0.6), high: tens(plan.gain * 1.2), payback: payback(l, plan) }
}
/** Sức ép cạnh tranh quanh một lô: tổng số quán trong bán kính 3 lô */
export const crowd = (v: ClientView, l: LotView) => v.lots.reduce((n, x) => n + (x.shop && Math.abs(x.x - l.x) + Math.abs(x.y - l.y) <= D.nearDistance ? 1 : 0), 0)
