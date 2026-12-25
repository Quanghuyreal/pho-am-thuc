import { promoCrew } from './rules/marketing.ts'
import { CONFIG } from './config.ts'
import { branchLock, expandCost, stoveMax, tableMax, zoneLock } from './rules/actions.ts'
import { minNextBid, sessionLots } from './rules/auction.ts'
import { debtOf, interestNext, loanOn, loanTiers, monthEnd, unsecuredLeft } from './rules/bank.ts'
import { beautyOf, itemCounts, type Beauty } from './rules/beauty.ts'
import { priceTrend } from './rules/city.ts'
import { forecast } from './rules/events.ts'
import { assetSheet, committed, landTax, ranking, reputationOf, smallBoard, upkeep, wageBill } from './rules/finance.ts'
import { branchAt, branchesOf, buildCost, extrasOf, hasSchool, isShop, landPrice, lotsOf, lotValue, roomMax, staffCap, staffOf, storeyMax } from './rules/land.ts'
import { openness, storeysOf, stoveSpeeds, styleAt, tablesAt, wholeSpace } from './rules/layout.ts'
import { demandGrowth, isFinalStage } from './rules/pace.ts'
import { menuSlots, recognizeMissing, shopXpNeeded, starMissing } from './rules/progress.ts'
import { priceLevel } from './rules/restaurant.ts'
import { enhanceRate, fairWageOf, poachFee, skillSlots, trainCost } from './rules/staff.ts'
import { aidDebt, aidLeft, loanHelp } from './rules/support.ts'
import { cooldownLeft, defendFee, takeoverPrice, targetLeft } from './rules/takeover.ts'
import { askPrice, buyoutWait, smallMood } from './rules/buyout.ts'
import { goalView } from './rules/goals.ts'
import { lotsToWin } from './rules/ownership.ts'
import { FEATURES, unlocked, unlockLevel } from './rules/unlock.ts'
import type { Branch, Buyout, BuildingType, Candidate, Customer, DayStats, EndReason, Feature, GameEvent, GameState, GameStatus, HireOffer, Lot, Milestone, Notice, Personality, Placed, Player, Project, Ranking, Role, ShopKind, SkillId, Staff, Table, Task, Zone } from './types.ts'

export interface PublicStaff {
  id: number
  name: string
  role: Role
  rarity: number
  star: number
  level: number
  skills: SkillId[]
  look: number
  mood: number
  task: Task | null
  branchId: number
}

/** Những gì ai ghé thăm quán cũng thấy được; không có số liệu tài chính */
export interface BranchView {
  id: number
  owner: number
  lot: number
  name: string
  zone: Zone
  kind: ShopKind
  level: number
  reputation: number
  recognized: boolean
  stars: number
  room: number
  items: Placed[]
  /** kiểu xếp từng tầng lầu; rỗng = một tầng */
  upper: (number | null)[]
  floor: string
  wall: string
  welcome: string
  uniform: string
  sign: string
  facade: string
  menu: string[]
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
  stars: number
  /** mã nhân vật nhà đầu tư nhỏ và tình hình làm ăn; null = đối thủ chính */
  small: string | null
  mood: 'lai' | 'thuong' | 'kho' | null
  rank: number
  frame: string
  /** đã mở phần thâu tóm; còn mấy ngày nữa mới nhận thêm đề nghị */
  raidable: boolean
  targetWait: number
}
export interface LotView extends Omit<Lot, 'invested' | 'priceMul'> {
  price: number
  value: number
  /** giá đất sẽ còn đổi bao nhiêu phần khi đuổi kịp mật độ và thu nhập */
  trend: number
  /** đang thế chấp ngân hàng; chỉ chủ đất thấy */
  pledged: boolean
  branchId: number | null
  /** giá nhà đầu tư nhỏ đang đòi cho lô này; null nếu không mua lại được */
  ask: number | null
  /** thông tin ghi trên biển hiệu; null nếu không phải quán */
  shop: { kind: ShopKind; name: string; level: number; stars: number; room: number; storeys: number; recognized: boolean; reputation: number; price: number; menu: number; sign: string; facade: string } | null
}
export interface MyBranch {
  id: number
  lot: number
  name: string
  kind: ShopKind
  level: number
  xp: number
  xpNeed: number
  reputation: number
  yesterdayGroups: number
  lastFull: Branch['lastFull']
  recent: Branch['recent']
  recognized: boolean
  recognizeMissing: string[]
  criticDay: number
  criticWait: number
  stars: number
  starMissing: string[]
  room: number
  /** mức rộng nhất và số tầng cao nhất lô đất này cho phép */
  roomMax: number
  storeys: number
  storeyMax: number
  /** giá bước xây kế tiếp: nới phòng, hết mức thì xây thêm tầng */
  expandCost: number
  menu: string[]
  menuSlots: number
  priceMul: number
  delegated: boolean
  managerLog: Branch['managerLog']
  managerTip: Branch['managerTip']
  tables: number
  tableMax: number
  seats: number
  /** từng tầng từ tầng trệt lên: kiểu tự xếp (null = tự bày tay), số bàn, độ thoáng 0..1 và mức tác dụng -1..1 */
  halls: { style: number | null; tables: number; open: number; mood: number }[]
  upper: (number | null)[]
  /** độ thoáng của cả quán */
  open: number
  mood: number
  floor: string
  wall: string
  /** đồ cho điểm đẹp đang bày, và độ đẹp tính ra */
  decor: Record<string, number>
  beauty: Beauty
  bigTable: boolean
  stoves: number[]
  stoveMax: number
  staffCap: number
  extras: { kitchen: number; garden: number; parking: number; takeaway: number }
  stats: DayStats
}
export interface AuctionView {
  id: number
  lot: number
  source: 'empty' | 'bankrupt' | 'special' | 'bank' | 'buyout'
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
  /** tỉ lệ đập thẻ lần này và lần sau nếu thất bại */
  rate: number
  nextRate: number
  slots: number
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
  projects: Project[]
  players: PlayerPublic[]
  lots: LotView[]
  me: Omit<Player, 'staff'> & { reputation: number; staff: MyStaff[]; committed: number; debt: number; sheet: ReturnType<typeof assetSheet>; bank: { interest: { day: number; amount: number }; monthEnd: number; tiers: { from: number; rate: number }[]; unsecuredLeft: number }; tax: number; upkeep: number; wages: number; school: boolean; takeoverWait: number; buyoutWait: number; wageStart: number; /** cấp cần có của những phần chưa mở */ locks: Partial<Record<Feature, number>>; goalNow: ReturnType<typeof goalView>; branchLock: string | null; /** đang được bà con ủng hộ: mức lãi tối đa, ngày xét lại, hạn mức vay ưu đãi (cả đợt, còn lại, đang nợ); chỉ chính chủ biết */ support: { since: number; until: number; rate: number; limit: number; left: number; debt: number } | null; zoneLock: Partial<Record<Zone, string>> }
  branches: MyBranch[]
  market: (Candidate & { fair: number; rivals: number; myOffer: number | null; endsIn: number | null })[]
  poachable: (PublicStaff & { owner: number; need: number; fee: number; myOffer: number | null })[]
  buildCosts: Record<BuildingType, number>
  schedule: { day: number; lots: number[] | null }
  landRequests: { lot: number; players: number[]; endsIn: number }[]
  auctions: AuctionView[]
  auctionQueue: number
  buyouts: Buyout[]
  openAll: boolean
  mains: number
  smalls: number
  lotsToWin: number
  takeovers: { id: number; lot: number; attacker: number; defender: number; price: number; fee: number; endsIn: number }[]
  notices: Notice[]
  milestones: Milestone[]
  ranking: Ranking[] | null
  smallRanking: Ranking[] | null
}

export const publicStaff = (s: Staff): PublicStaff => ({ id: s.id, name: s.name, role: s.role, rarity: s.rarity, star: s.star, level: s.level, skills: s.skills, look: s.look, mood: Math.round(s.mood), task: s.task, branchId: s.branchId })

export function branchView(state: GameState, id: number): BranchView | null {
  const b = state.branches.find((x) => x.id === id)
  if (!b) return null
  const { owner, lot, name, kind, level, recognized, stars, room, items, upper, floor, wall, welcome, uniform, sign, facade, menu, tables, customers } = b
  return { id, owner, lot, name, kind, level, recognized, stars, room, items, upper, floor, wall, welcome, uniform, sign, facade, menu, tables, customers, reputation: Math.round(b.reputation * 10) / 10, zone: state.lots[lot]!.zone, staff: [...staffOf(state, id), ...promoCrew(state, state.players[owner]!, id)].map(publicStaff) }
}

/** Gợi ý đổi người chỉ còn giá trị khi cả hai vẫn ở đó */
const tipOf = (state: GameState, b: Branch) => {
  const t = b.managerTip
  return t && b.delegated && state.market.some((c) => c.id === t.candidate) && staffOf(state, b.id).some((s) => s.id === t.staff) ? t : null
}
const cent = (v: number) => Math.round(v * 100) / 100
function myBranch(state: GameState, b: Branch): MyBranch {
  const e = extrasOf(state, b)
  const decor = itemCounts(b.items)
  return {
    id: b.id, lot: b.lot, name: b.name, kind: b.kind, level: b.level, xp: Math.round(b.xp), xpNeed: Math.round(shopXpNeeded(b.level)), reputation: b.reputation, lastFull: b.lastFull ?? null, recent: b.recent, yesterdayGroups: b.yesterdayGroups,
    recognized: b.recognized, recognizeMissing: recognizeMissing(b), criticDay: b.criticDay, criticWait: b.criticWait, stars: b.stars, starMissing: starMissing(b), room: b.room, roomMax: roomMax(state.lots[b.lot]!), storeys: storeysOf(b), storeyMax: storeyMax(state.lots[b.lot]!), expandCost: expandCost(state, b),
    menu: b.menu, menuSlots: menuSlots(b), priceMul: b.priceMul, delegated: b.delegated, managerLog: b.managerLog, managerTip: tipOf(state, b), tables: b.tables.length, tableMax: tableMax(b), seats: b.tables.reduce((a, t) => a + t.seats, 0), halls: Array.from({ length: storeysOf(b) }, (_, f) => ({ style: styleAt(b, f), tables: tablesAt(b.items, f), ...openness(b.items, b.room, f) })), ...wholeSpace(b), floor: b.floor, wall: b.wall, decor, upper: b.upper, beauty: beautyOf(b, decor),
    bigTable: b.tables.some((t) => t.seats >= CONFIG.customers.familySeats), stoves: stoveSpeeds(b), stoveMax: stoveMax(state, b), staffCap: staffCap(b),
    extras: { kitchen: e.kitchen, garden: e.garden, parking: e.parking, takeaway: e.takeaway.length }, stats: b.stats,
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
        poachable.push({ ...publicStaff(s), task: null, owner: q.id, need: Math.ceil(Math.max(s.wage * CONFIG.mood.poachMinRaise, fairWageOf(s))), fee: poachFee(s), myOffer: state.poaches.find((o) => o.staffId === s.id && o.playerId === you)?.wage ?? null })
  }
  const grow = demandGrowth(state)
  const zoneLocks: ClientView['me']['zoneLock'] = {}
  for (const l of state.lots) if (CONFIG.zones[l.zone].special && !(l.zone in zoneLocks)) {
    const why = zoneLock(state, p, l)
    if (why) zoneLocks[l.zone] = why
  }
  return {
    you, day: state.day, totalDays: state.totalDays, paceDays: state.paceDays, phase: state.phase, phaseTime: state.phaseTime, clock: state.clock,
    status: state.status, winner: state.winner, endReason: state.endReason, finalStage: isFinalStage(state), event: state.event, forecast: forecast(state), projects: state.projects,
    players: state.players.map((q) => ({
      id: q.id, name: q.name, color: q.color, isAI: q.isAI, substitute: q.substitute, personality: q.isAI ? q.personality : null, reputation: cent(reputationOf(state, q)), bankrupt: q.bankrupt,
      lots: lotsOf(state, q.id).length, branches: branchesOf(state, q.id).length, stars: branchesOf(state, q.id).reduce((a, b) => a + b.stars, 0),
      small: q.small, mood: q.small === null || q.bankrupt ? null : smallMood(state, q), rank: q.rank, frame: q.frame, raidable: q.small === null && unlocked(state, q, 'thauTom'), targetWait: targetLeft(state, q),
    })),
    lots: state.lots.map((l) => {
      const b = isShop(l.building) ? branchAt(state, l.id) : undefined
      return {
        id: l.id, x: l.x, y: l.y, zone: l.zone, size: l.size, owner: l.owner, building: l.building, start: l.start, protectedUntil: l.protectedUntil, price: landPrice(state, l), value: lotValue(state, l),
        density: Math.round(l.density * grow * 10) / 10, income: l.income, trend: cent(priceTrend(l)), pledged: l.owner === you && !!loanOn(p, l.id), branchId: b?.id ?? null, ask: l.owner !== null && state.players[l.owner]!.small !== null ? askPrice(state, l) : null,
        shop: b ? { kind: b.kind, name: b.name, level: b.level, stars: b.stars, room: b.room, storeys: storeysOf(b), recognized: b.recognized, reputation: Math.round(b.reputation * 10) / 10, price: cent(priceLevel(state.players[b.owner]!, b)), menu: b.menu.length, sign: b.sign, facade: b.facade } : null,
      }
    }),
    me: {
      ...rest, reputation: reputationOf(state, p),
      staff: staff.map((s) => ({ ...s, fair: fairWageOf(s), trainCost: trainCost(state, s, school), rate: enhanceRate(s.rarity, s.fails), nextRate: enhanceRate(s.rarity, s.fails + 1), slots: skillSlots(s.rarity) })),
      committed: committed(state, you), debt: debtOf(p), sheet: assetSheet(state, p), bank: { interest: interestNext(state, p, loanHelp(state, you)), monthEnd: monthEnd(state.day), tiers: loanTiers(state), unsecuredLeft: unsecuredLeft(p) }, tax: landTax(state, p), upkeep: upkeep(state, p), wages: wageBill(p), school, takeoverWait: cooldownLeft(state, p), buyoutWait: buyoutWait(state, p), wageStart: p.wageStart, locks: Object.fromEntries(FEATURES.filter((f) => !unlocked(state, p, f)).map((f) => [f, unlockLevel(state, f)])), goalNow: goalView(state, p), branchLock: branchLock(state, p), support: state.support?.player === you ? { since: state.support.since, ...loanHelp(state, you)!, limit: state.support.limit, left: aidLeft(state, p), debt: aidDebt(p) } : null, zoneLock: zoneLocks,
    },
    branches: branchesOf(state, you).map((b) => myBranch(state, b)),
    market: state.market.map((c) => {
      const os = state.offers.filter((o) => o.candidateId === c.id)
      return { ...c, fair: fairWageOf(c), rivals: os.filter((o) => o.playerId !== you).length, myOffer: os.find((o) => o.playerId === you)?.wage ?? null, endsIn: state.offerEnds[c.id] ?? null }
    }),
    poachable,
    buildCosts: Object.fromEntries((Object.keys(CONFIG.buildings) as BuildingType[]).map((k) => [k, buildCost(state, k, you)])) as Record<BuildingType, number>,
    schedule: { day: state.schedule.day, lots: sessionLots(state) },
    landRequests: state.landRequests,
    auctions: state.auctions.map((a) => ({ id: a.id, lot: a.lot, source: a.source, startPrice: a.startPrice, price: a.price, leader: a.leader, participants: a.participants, myMax: a.maxBids[you] ?? null, minNext: minNextBid(a), endsIn: a.endsIn, log: a.log })),
    auctionQueue: state.auctionQueue.length,
    takeovers: state.takeovers.map((t) => ({ ...t, fee: defendFee(state, t) })),
    buyouts: state.buyouts, openAll: state.openAll, mains: state.mains, smalls: state.smalls, lotsToWin: lotsToWin(state),
    notices: state.notices.filter((n) => n.player === null || n.player === you).slice(-60),
    milestones: state.milestones,
    ranking: showRank ? ranking(state) : null, smallRanking: showRank ? smallBoard(state) : null,
  }
}
export { takeoverPrice }
