import type { Branch, Candidate, Customer, EquipKind, GameState, HireOffer, Lot, Player, Role, SkillId, Staff, Table, Task, Zone } from './types.ts'
import { CONFIG, DISHES } from './config.ts'
import { minNextBid } from './rules/auction.ts'
import { forecast } from './rules/events.ts'
import { committed, creditLimit, landTax, ranking, upkeep, wageBill } from './rules/finance.ts'
import { branchTier, buildCost, equipCost, extrasOf, hasSchool, landPrice, lotsOf, lotValue, staffCap, stationsOf } from './rules/land.ts'
import { isFinalStage, unlockCost, unlockDay } from './rules/pace.ts'
import { priceLevel } from './rules/restaurant.ts'
import { fairWageOf, trainCost } from './rules/staff.ts'
import { cooldownLeft, defendFee, takeoverPrice } from './rules/takeover.ts'
import type { BuildingType, DayStats, EndReason, GameEvent, GameStatus, Milestone, Notice, Personality, Ranking } from './types.ts'

export interface PublicStaff {
  id: number
  name: string
  role: Role
  star: number
  level: number
  skill: SkillId | null
  look: number
  mood: number
  task: Task | null
  branchId: number
}

/** Những gì ai đi ngang quán cũng thấy được */
export interface BranchView {
  id: number
  owner: number
  lot: number
  name: string
  zone: Zone
  tier: number
  equip: Record<EquipKind, number>
  stations: number
  tables: Table[]
  customers: Customer[]
  staff: PublicStaff[]
}

export type { Branch, Candidate, GameState, HireOffer, Lot, Player, Staff }

export interface PlayerPublic {
  id: number
  name: string
  color: number
  isAI: boolean
  substitute: boolean
  personality: Personality | null
  reputation: number
  bankrupt: boolean
  lots: number
  branches: number
  priceLevel: number
}
export interface LotView extends Omit<Lot, 'invested'> {
  price: number
  value: number
  tier: number
  branchId: number | null
}
export interface MyBranch {
  id: number
  lot: number
  name: string
  equip: Record<EquipKind, number>
  equipCost: Record<EquipKind, number>
  tier: number
  priceMul: number
  delegated: boolean
  tables: number
  stations: number
  staffCap: number
  extras: { extension: number; kitchen: number; garden: number; parking: number; takeaway: number }
  stats: DayStats
}
export interface AuctionView {
  id: number
  lot: number
  source: 'empty' | 'bankrupt'
  startPrice: number
  price: number
  leader: number | null
  participants: number[]
  myMax: number | null
  minNext: number
  endsIn: number
  log: { player: number; amount: number }[]
}
export interface MyStaff extends Staff {
  fair: number
  trainCost: number
}
/** Trạng thái gửi cho một người chơi: chỉ gồm thông tin của họ và những gì công khai. Máy cũng chỉ được dùng đúng dữ liệu này. */
export interface ClientView {
  you: number
  day: number
  totalDays: number
  paceDays: number
  phase: 'open' | 'closed'
  phaseTime: number
  clock: number
  status: GameStatus
  winner: number | null
  endReason: EndReason | null
  finalStage: boolean
  event: GameEvent | null
  forecast: GameEvent | null
  players: PlayerPublic[]
  lots: LotView[]
  me: Omit<Player, 'staff'> & { staff: MyStaff[]; committed: number; creditLimit: number; tax: number; upkeep: number; wages: number; school: boolean; takeoverWait: number }
  branches: MyBranch[]
  market: (Candidate & { fair: number; rivals: number; myOffer: number | null; endsIn: number | null })[]
  poachable: (PublicStaff & { owner: number; need: number; myOffer: number | null })[]
  buildCosts: Record<BuildingType, number>
  dishes: { id: string; day: number; cost: number }[]
  landRequests: { lot: number; players: number[]; endsIn: number }[]
  auctions: AuctionView[]
  auctionQueue: number
  takeovers: { id: number; lot: number; attacker: number; defender: number; price: number; fee: number; endsIn: number }[]
  notices: Notice[]
  milestones: Milestone[]
  ranking: Ranking[] | null
}

export const publicStaff = (s: Staff): PublicStaff => ({ id: s.id, name: s.name, role: s.role, star: s.star, level: s.level, skill: s.skill, look: s.look, mood: Math.round(s.mood), task: s.task, branchId: s.branchId })

export function branchView(state: GameState, id: number): BranchView | null {
  const b = state.branches.find((x) => x.id === id)
  if (!b) return null
  return {
    id: b.id, owner: b.owner, lot: b.lot, name: b.name, zone: state.lots[b.lot]!.zone, tier: branchTier(b.equip), equip: b.equip,
    stations: stationsOf(b.equip.kitchen, extrasOf(state, b).kitchen), tables: b.tables, customers: b.customers,
    staff: state.players[b.owner]!.staff.filter((s) => s.branchId === b.id).map(publicStaff),
  }
}

export function viewFor(state: GameState, you: number): ClientView {
  const p = state.players[you]!
  const school = hasSchool(state, p)
  const showRank = state.status !== 'playing' || isFinalStage(state)
  const { staff, ...rest } = p
  const poachable: ClientView['poachable'] = []
  for (const q of state.players) {
    if (q.id === you || q.bankrupt) continue
    for (const s of q.staff)
      if (s.mood < CONFIG.mood.poachBelow)
        poachable.push({ ...publicStaff(s), task: null, owner: q.id, need: Math.ceil(Math.max(s.wage * CONFIG.mood.poachMinRaise, fairWageOf(s))), myOffer: state.poaches.find((o) => o.staffId === s.id && o.playerId === you)?.wage ?? null })
  }
  return {
    you, day: state.day, totalDays: state.totalDays, paceDays: state.paceDays, phase: state.phase, phaseTime: state.phaseTime, clock: state.clock,
    status: state.status, winner: state.winner, endReason: state.endReason, finalStage: isFinalStage(state), event: state.event, forecast: forecast(state),
    players: state.players.map((q) => ({
      id: q.id, name: q.name, color: q.color, isAI: q.isAI, substitute: q.substitute, personality: q.isAI ? q.personality : null, reputation: Math.round(q.reputation * 100) / 100, bankrupt: q.bankrupt,
      lots: lotsOf(state, q.id).length, branches: state.branches.filter((b) => b.owner === q.id).length, priceLevel: Math.round(priceLevel(q) * 20) / 20,
    })),
    lots: state.lots.map((l) => {
      const b = l.building === 'branch' ? state.branches.find((x) => x.lot === l.id) : undefined
      return { id: l.id, x: l.x, y: l.y, zone: l.zone, owner: l.owner, building: l.building, start: l.start, protectedUntil: l.protectedUntil, price: landPrice(state, l), value: lotValue(state, l), tier: b ? branchTier(b.equip) : 0, branchId: b?.id ?? null }
    }),
    me: {
      ...rest, staff: staff.map((s) => ({ ...s, fair: fairWageOf(s), trainCost: trainCost(state, s, school) })),
      committed: committed(state, you), creditLimit: creditLimit(state, p), tax: landTax(state, p), upkeep: upkeep(state, p), wages: wageBill(p), school, takeoverWait: cooldownLeft(state, p),
    },
    branches: state.branches.filter((b) => b.owner === you).map((b) => {
      const e = extrasOf(state, b)
      return {
        id: b.id, lot: b.lot, name: b.name, equip: b.equip, equipCost: { kitchen: equipCost(state, b, 'kitchen'), tables: equipCost(state, b, 'tables'), decor: equipCost(state, b, 'decor') },
        tier: branchTier(b.equip), priceMul: b.priceMul, delegated: b.delegated, tables: b.tables.length, stations: stationsOf(b.equip.kitchen, e.kitchen), staffCap: staffCap(state, b),
        extras: { extension: e.extension, kitchen: e.kitchen, garden: e.garden, parking: e.parking, takeaway: e.takeaway.length }, stats: b.stats,
      }
    }),
    market: state.market.map((c) => {
      const os = state.offers.filter((o) => o.candidateId === c.id)
      return { ...c, fair: fairWageOf(c), rivals: os.filter((o) => o.playerId !== you).length, myOffer: os.find((o) => o.playerId === you)?.wage ?? null, endsIn: state.offerEnds[c.id] ?? null }
    }),
    poachable,
    buildCosts: Object.fromEntries((Object.keys(CONFIG.buildings) as BuildingType[]).map((k) => [k, buildCost(state, k)])) as Record<BuildingType, number>,
    dishes: DISHES.map((d) => ({ id: d.id, day: unlockDay(state, d.id), cost: unlockCost(state, d.id) })),
    landRequests: state.landRequests,
    auctions: state.auctions.map((a) => ({ id: a.id, lot: a.lot, source: a.source, startPrice: a.startPrice, price: a.price, leader: a.leader, participants: a.participants, myMax: a.maxBids[you] ?? null, minNext: minNextBid(a), endsIn: a.endsIn, log: a.log })),
    auctionQueue: state.auctionQueue.length,
    takeovers: state.takeovers.map((t) => ({ ...t, fee: defendFee(t) })),
    notices: state.notices.filter((n) => n.player === null || n.player === you).slice(-30),
    milestones: state.milestones,
    ranking: showRank ? ranking(state) : null,
  }
}
export { takeoverPrice }
