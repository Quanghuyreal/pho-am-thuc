import { CONFIG } from '../config.ts'
import type { Branch, BuildingType, EquipKind, GameState, Lot, Player, Zone } from '../types.ts'
import { costMul, landGrowth } from './pace.ts'

const N = CONFIG.land.size

export function zoneAt(x: number, y: number): Zone {
  const d = Math.min(x, y, N - 1 - x, N - 1 - y)
  return d === 0 ? 'ngoaiO' : d <= 2 ? 'khuPho' : 'trungTam'
}
export const lotId = (x: number, y: number) => y * N + x
export function makeLots(): Lot[] {
  return Array.from({ length: N * N }, (_, id) => {
    const x = id % N
    const y = Math.floor(id / N)
    return { id, x, y, zone: zoneAt(x, y), owner: null, building: null, invested: 0, start: false, protectedUntil: 0 }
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

/** Giá đất = giá gốc theo vùng x tăng theo thời gian x mức phát triển xung quanh */
export function landPrice(state: GameState, lot: Lot): number {
  let dev = 0
  for (const n of NEAR8[lot.id]!) if (state.lots[n]!.building) dev++
  return Math.round((CONFIG.land.basePrice[lot.zone] * landGrowth(state) * (1 + dev * CONFIG.land.devPerNeighbor)) / 10) * 10
}
export const buildingValue = (lot: Lot) => Math.round(lot.invested * CONFIG.buildingEffect.resale)
export const lotValue = (state: GameState, lot: Lot) => landPrice(state, lot) + buildingValue(lot)

export const lotsOf = (state: Pick<GameState, 'lots'>, player: number) => state.lots.filter((l) => l.owner === player)
export const branchesOf = (state: Pick<GameState, 'branches'>, player: number) => state.branches.filter((b) => b.owner === player)

export const buildCost = (state: GameState, type: BuildingType) => Math.round((CONFIG.buildings[type].cost * costMul(state)) / 10) * 10
export function equipCost(state: GameState, b: Pick<Branch, 'equip'>, kind: EquipKind): number {
  const c = CONFIG.equipment[kind]
  return Math.round((c.cost * b.equip[kind] ** c.exp * costMul(state)) / 10) * 10
}

const dist = (a: Lot, b: Lot) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
/** Công trình phụ phục vụ chi nhánh gần nhất của cùng chủ */
export function servedBranch(state: Pick<GameState, 'lots' | 'branches'>, lot: Lot): Branch | null {
  let best: Branch | null = null
  let bd = Infinity
  for (const b of state.branches) {
    if (b.owner !== lot.owner) continue
    const d = dist(state.lots[b.lot]!, lot)
    if (d < bd) {
      bd = d
      best = b
    }
  }
  return best
}

export interface Extras {
  extension: number
  kitchen: number
  garden: number
  parking: number
  takeaway: Lot[]
}
/** Các công trình phụ đang giúp chi nhánh này */
export function extrasOf(state: Pick<GameState, 'lots' | 'branches'>, b: Branch): Extras {
  const e: Extras = { extension: 0, kitchen: 0, garden: 0, parking: 0, takeaway: [] }
  for (const l of state.lots) {
    if (l.owner !== b.owner || !l.building || l.building === 'branch' || l.building === 'school') continue
    if (servedBranch(state, l) !== b) continue
    if (l.building === 'takeaway') e.takeaway.push(l)
    else e[l.building]++
  }
  return e
}
export const hasSchool = (state: Pick<GameState, 'lots'>, p: Pick<Player, 'id'>) => state.lots.some((l) => l.owner === p.id && l.building === 'school')

export function tableLayout(equipTables: number, extension: number): { large: boolean }[] {
  const [s, l] = CONFIG.equipment.tableSets[equipTables - 1]!
  const [es, el] = CONFIG.buildingEffect.extensionTables
  const small = s! + es! * extension
  const large = l! + el! * extension
  return [...Array.from({ length: small }, () => ({ large: false })), ...Array.from({ length: large }, () => ({ large: true }))]
}
export const stationsOf = (kitchen: number, extra: number) => CONFIG.equipment.stationsBase + Math.floor(kitchen / CONFIG.equipment.kitchen.stationEvery) + CONFIG.buildingEffect.kitchenStations * extra - 0

export function branchTier(equip: Record<EquipKind, number>): number {
  const sum = equip.kitchen + equip.tables + equip.decor
  return sum <= 4 ? 1 : sum <= 8 ? 2 : sum <= 12 ? 3 : 4
}

/** Làm lại danh sách bàn khi nâng cấp hoặc khi công trình phụ thay đổi; giữ khách đang ngồi nếu còn chỗ */
export function refitTables(state: GameState, b: Branch) {
  const want = tableLayout(b.equip.tables, extrasOf(state, b).extension)
  if (want.length === b.tables.length && want.every((w, i) => w.large === b.tables[i]!.large)) return
  b.tables = want.map((w) => ({ large: w.large, customer: null, dirty: false, claimed: false }))
  b.customers = b.customers.filter((c) => c.state === 'queue')
  const owner = state.players[b.owner]
  if (owner) for (const s of owner.staff) if (s.branchId === b.id) s.task = null
}
export function refitAll(state: GameState, player: number) {
  for (const b of state.branches) if (b.owner === player) refitTables(state, b)
}

export function staffCap(state: GameState, b: Branch): number {
  const S = CONFIG.staff
  const e = extrasOf(state, b)
  return S.capBase + S.capPerTableLevel * (b.equip.tables - 1) + S.capPerExtension * e.extension + S.capPerKitchen * e.kitchen + Math.floor(b.equip.kitchen / 2)
}
