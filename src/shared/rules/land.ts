import { CONFIG } from '../config.ts'
import { isSnack } from '../data/dishes.ts'
import type { Branch, BuildingType, GameState, Lot, Player, Staff, Zone } from '../types.ts'
import { baseMetrics, noise } from './city.ts'
import { costMul, landGrowth, roundCost } from './pace.ts'

const N = CONFIG.land.size

/** Trung tâm ở giữa. Mọi khu đối xứng qua cả hai đại lộ, để bốn góc phố giống hệt nhau và không ai được chỗ khởi đầu tốt hơn */
export function zoneAt(x: number, y: number): Zone {
  const inside = (x0: number, y0: number, x1: number, y1: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1
  if (inside(6, 6, 9, 9)) return 'trungTam'
  if (inside(3, 4, 3, 6) || inside(12, 4, 12, 6) || inside(3, 9, 3, 11) || inside(12, 9, 12, 11)) return 'hanhChinh'
  if (inside(4, 4, 4, 6) || inside(11, 4, 11, 6) || inside(4, 9, 4, 11) || inside(11, 9, 11, 11)) return 'nhaGiau'
  if (inside(2, 2, 13, 3) || inside(2, 12, 13, 13) || inside(2, 7, 5, 8) || inside(10, 7, 13, 8)) return 'sinhVien'
  return Math.min(x, y, N - 1 - x, N - 1 - y) <= 1 ? 'ngoaiO' : 'khuPho'
}
export const isSpecial = (z: Zone) => CONFIG.zones[z].special
export const lotId = (x: number, y: number) => y * N + x
const Z = CONFIG.land.sizes
export const SIZE_NAMES = Z.names
/** Phòng ăn rộng nhất và số tầng cao nhất mà lô đất cho phép */
export const roomMax = (l: Pick<Lot, 'size'>) => Z.room[l.size]!
export const storeyMax = (l: Pick<Lot, 'size'>) => Z.storeys[l.size]!
/**
 * Diện tích từng lô theo mã ván. Trong mỗi khu, số lô nhỏ, vừa, lớn theo đúng tỉ lệ `share` và luôn có vài lô lớn;
 * những lô đối xứng nhau qua hai đại lộ mà cùng khu thì cùng cỡ, nên không ai được chỗ ngồi tốt hơn.
 */
export function lotSizes(seed: number): number[] {
  const spots = new Map<Zone, Map<number, { ids: number[]; order: number }>>()
  for (let id = 0; id < N * N; id++) {
    const x = id % N
    const y = Math.floor(id / N)
    const fx = Math.min(x, N - 1 - x)
    const fy = Math.min(y, N - 1 - y)
    const zone = zoneAt(x, y)
    if (!spots.has(zone)) spots.set(zone, new Map())
    const at = spots.get(zone)!
    const key = fy * N + fx
    if (!at.has(key)) at.set(key, { ids: [], order: noise(seed, fx, fy, 3) })
    at.get(key)!.ids.push(id)
  }
  const out = Array<number>(N * N).fill(1)
  for (const [zone, at] of spots) {
    const list = [...at.values()].sort((a, b) => a.order - b.order)
    const large = Math.max(1, Math.round(list.length * Z.share[zone][1]))
    const small = Math.round(list.length * Z.share[zone][0])
    list.forEach((s, i) => s.ids.forEach((id) => (out[id] = i < large ? 2 : i < large + small ? 0 : 1)))
  }
  return out
}
export function makeLots(seed = 0): Lot[] {
  const sizes = lotSizes(seed)
  return Array.from({ length: N * N }, (_, id) => {
    const x = id % N
    const y = Math.floor(id / N)
    const zone = zoneAt(x, y)
    return { id, x, y, zone, size: sizes[id]!, owner: null, building: null, invested: 0, start: false, protectedUntil: 0, priceMul: 1, ...baseMetrics(seed, x, y, zone) }
  })
}

const NEAR4: number[][] = []
const NEAR8: number[][] = []
for (let id = 0; id < N * N; id++) {
  const x = id % N
  const y = Math.floor(id / N)
  const at = (l: number[][]) => l.map(([dx, dy]) => [x + dx!, y + dy!]).filter(([a, b]) => a! >= 0 && b! >= 0 && a! < N && b! < N).map(([a, b]) => lotId(a!, b!))
  NEAR4.push(at([[1, 0], [-1, 0], [0, 1], [0, -1]]))
  NEAR8.push(at([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]))
}
/** 4 lô kề cạnh */
export const neighbors = (lot: number) => NEAR4[lot]!
export const isAdjacent = (state: Pick<GameState, 'lots'>, player: number, lot: number) => NEAR4[lot]!.some((n) => state.lots[n]!.owner === player)
export const isShop = (b: BuildingType | null) => b === 'branch' || b === 'snack'

/** Giá đất = giá gốc theo khu x tăng theo thời gian x mật độ và thu nhập (đuổi theo chậm) x mức phát triển xung quanh */
export function landPrice(state: GameState, lot: Lot): number {
  let dev = 0
  for (const n of NEAR8[lot.id]!) if (state.lots[n]!.building) dev++
  return Math.round((CONFIG.zones[lot.zone].price * landGrowth(state) * lot.priceMul * (1 + dev * CONFIG.land.devPerNeighbor)) / 10) * 10
}

// ---------- dữ liệu suy ra, tính một lần rồi dùng lại tới khi ván thay đổi ----------

export interface Extras {
  kitchen: number
  garden: number
  parking: number
  takeaway: Lot[]
}
interface Index {
  own: Branch[][]
  at: Map<number, Branch>
  staff: Map<number, Staff[]>
  extras: Map<number, Extras>
  school: boolean[]
}
const indexes = new WeakMap<GameState, Index>()
/** Gọi khi đất, quán, công trình hoặc nhân sự thay đổi */
export const dropIndex = (state: GameState) => indexes.delete(state)

const dist = (a: Lot, b: Lot) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
function index(state: GameState): Index {
  let ix = indexes.get(state)
  if (ix) return ix
  ix = { own: state.players.map(() => []), at: new Map(), staff: new Map(), extras: new Map(), school: state.players.map(() => false) }
  for (const b of state.branches) {
    ix.own[b.owner]?.push(b)
    ix.at.set(b.lot, b)
    ix.staff.set(b.id, [])
    ix.extras.set(b.id, { kitchen: 0, garden: 0, parking: 0, takeaway: [] })
  }
  for (const p of state.players) for (const s of p.staff) ix.staff.get(s.branchId)?.push(s)
  for (const l of state.lots) {
    if (l.owner === null || !l.building || isShop(l.building)) continue
    if (l.building === 'school') {
      ix.school[l.owner] = true
      continue
    }
    // công trình phụ phục vụ quán gần nhất của cùng chủ
    let best: Branch | null = null
    let bd = Infinity
    for (const b of ix.own[l.owner]!) {
      const d = dist(state.lots[b.lot]!, l)
      if (d < bd) {
        bd = d
        best = b
      }
    }
    if (!best) continue
    const e = ix.extras.get(best.id)!
    if (l.building === 'takeaway') {
      // mỗi quán chỉ nấu kịp cho vài quầy
      if (e.takeaway.length < CONFIG.buildingEffect.maxStack) e.takeaway.push(l)
    }
    else e[l.building as 'kitchen' | 'garden' | 'parking']++
  }
  indexes.set(state, ix)
  return ix
}
/** Đổi mỗi khi dữ liệu suy ra phải tính lại; dùng để biết bộ nhớ đệm khác còn đúng không */
export const indexKey = (state: GameState): object => index(state)
export const branchesOf = (state: GameState, player: number) => index(state).own[player]!
export const branchAt = (state: GameState, lot: number) => index(state).at.get(lot)
export const staffOf = (state: GameState, branch: number) => index(state).staff.get(branch) ?? []
export const extrasOf = (state: GameState, b: Pick<Branch, 'id'>): Extras => index(state).extras.get(b.id) ?? { kitchen: 0, garden: 0, parking: 0, takeaway: [] }
export const hasSchool = (state: GameState, p: Pick<Player, 'id'>) => index(state).school[p.id]!
export const lotsOf = (state: Pick<GameState, 'lots'>, player: number) => state.lots.filter((l) => l.owner === player)

// ---------- giá trị ----------

export const levelValue = (state: GameState, b: Branch) => Math.round(CONFIG.shop.levelValue.base * (b.level - 1) ** CONFIG.shop.levelValue.exp * costMul(state))
export const buildingValue = (state: GameState, lot: Lot) => {
  const b = isShop(lot.building) ? branchAt(state, lot.id) : undefined
  return Math.round(lot.invested * CONFIG.buildingEffect.resale) + (b ? levelValue(state, b) : 0)
}
export const lotValue = (state: GameState, lot: Lot) => landPrice(state, lot) + buildingValue(state, lot)
/** Độ dài chuỗi: nhà hàng tính 1, quán món phụ tính ít hơn */
export const chainSize = (state: GameState, player: number) => branchesOf(state, player).reduce((n, b) => n + (isSnack(b.kind) ? CONFIG.shop.snackChain : 1), 0)
/** Mở quán đắt dần theo số quán đang có */
export const buildCost = (state: GameState, type: BuildingType, player: number) => roundCost(CONFIG.buildings[type].cost * costMul(state) * (isShop(type) ? 1 + CONFIG.shop.chainCost * Math.max(0, chainSize(state, player) - 1) : 1))
export const staffCap = (b: Pick<Branch, 'room' | 'upper'>) => Math.round(CONFIG.staff.cap[b.room]! * (1 + CONFIG.shop.storey.staff * b.upper.length))
