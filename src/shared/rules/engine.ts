import { CONFIG, ROLE_NAMES } from '../config.ts'
import { BASIC_IDS, CUISINES, CUISINE_DISHES, DISHES, isSnack } from '../data/dishes.ts'
import { xu } from '../format.ts'
import type { AiLevel, Cuisine, GameState, Lot, Personality, Player, Role, ShopKind, Staff } from '../types.ts'
import { makeBranch, releaseTask, runPlans } from './actions.ts'
import { announceSession, openAuction, openSession, planSession, seizeAssets, tickAuctions } from './auction.ts'
import { rollProjects, updateCity } from './city.ts'
import { criticMood, notify, planEvent, rollEvents } from './events.ts'
import { available, ranking, reputationOf, settleDay } from './finance.ts'
import { branchAt, isAdjacent, landPrice, lotId, lotsOf, makeLots, staffCap, staffOf } from './land.ts'
import { giveLot } from './ownership.ts'
import { tickBuyouts } from './buyout.ts'
import { SMALL_INVESTORS } from '../data/small.ts'
import { refreshGoals, tickGoals } from './goals.ts'
import { noXp } from './investor.ts'
import { leaveCity, retire } from './leave.ts'
import { warnWages } from './unlock.ts'
import { hoursToDays, isFinalStage, normalizeHours } from './pace.ts'
import { checkAchievements, judge } from './progress.ts'
import { branchFx, closeBranches, dropCache, emptyStats, resetTrips, tickBranches } from './restaurant.ts'
import { rnd, rndInt } from './rng.ts'
import { dailyMood, fairWageOf, hireStaff, poachFee, randomName, randomSkills, rankName, refreshMarket, staffSpeed } from './staff.ts'
import { checkSupport } from './support.ts'
import { tickTakeovers } from './takeover.ts'

export const STATE_VERSION = 6
const T = CONFIG.time

export interface PlayerSetup {
  name: string
  isAI: boolean
  aiLevel?: AiLevel
  personality?: Personality
  shop?: string
  cuisine?: Cuisine
  color?: number
  /** mã nhân vật nhà đầu tư nhỏ */
  small?: string
}

export const START_SHOPS = ['Phở Cô Ba', 'Quán Bà Tư', 'Cơm Nhà Sáu', 'Bếp Chú Năm', 'Tiệm Cậu Bảy', 'Nhà Bếp Dì Tám']

/** hours = 0 nghĩa là chế độ Vô tận. `players` là các đối thủ chính, `small` là số nhà đầu tư nhỏ. */
export function createGame(setup: { hours: number; players: PlayerSetup[]; small?: number; openAll?: boolean; seed?: number }): GameState {
  const { players } = setup
  if (players.length < 1 || players.length > CONFIG.start.maxPlayers) throw new Error(`Số đối thủ chính phải từ 1 đến ${CONFIG.start.maxPlayers}`)
  const smalls = Math.min(Math.max(0, Math.round(setup.small ?? 0)), CONFIG.start.maxSmall, CONFIG.start.maxTotal - players.length)
  const totalDays = setup.hours === 0 ? 0 : hoursToDays(normalizeHours(setup.hours))
  const seed = setup.seed ?? Math.floor(Math.random() * 2 ** 31)
  const state: GameState = {
    version: STATE_VERSION, seed, rng: seed | 0, nextId: 1, totalDays, paceDays: totalDays || CONFIG.pace.endlessDays,
    day: 1, phase: 'open', phaseTime: 0, clock: 0, status: 'playing', winner: null, endReason: null,
    players: [], branches: [], lots: makeLots(seed), market: [], offers: [], offerEnds: {}, poaches: [], landRequests: [], auctions: [], auctionQueue: [], schedule: { day: CONFIG.auction.everyDays, lots: [] }, takeovers: [], buyouts: [], openAll: !!setup.openAll, mains: players.length, smalls,
    event: null, nextEvent: { type: 'leHoi', startDay: 0, endDay: 0 }, notices: [], milestones: [], support: null,
    projects: [], nextProject: 0, walkers: [], trips: { first: 0, more: 0, count: [0, 0, 0], scale: 1 },
  }
  updateCity(state, true)
  rnd(state)
  state.nextEvent = planEvent(state, 1, null)
  state.nextProject = rndInt(state, CONFIG.projects.firstDay[0]!, CONFIG.projects.firstDay[1]!)
  const ready = CUISINES.filter((c) => CUISINE_DISHES[c].length)
  // các chỗ khởi đầu ngang sức nhau; ai ngồi chỗ nào thì bốc thăm mỗi ván
  const spots = [...CONFIG.land.starts[players.length]!]
  for (let i = spots.length - 1; i > 0; i--) {
    const j = rndInt(state, 0, i)
    ;[spots[i], spots[j]] = [spots[j]!, spots[i]!]
  }
  players.forEach((s, i) => {
    const [x, y] = spots[i]!
    settle(state, i, { ...s, shop: s.shop ?? START_SHOPS[i]!, cuisine: s.cuisine ?? ready[i % ready.length]! }, state.lots[lotId(x, y)]!)
  })
  for (let i = 0; i < smalls; i++) spawnSmall(state, players.length + i)
  planSession(state, CONFIG.auction.everyDays)
  refreshMarket(state)
  return state
}

/** Đặt một nhà đầu tư vào ván: cùng số vốn, một nhà hàng nhỏ và hai nhân viên cho tất cả mọi người */
function settle(state: GameState, i: number, s: PlayerSetup & { kind?: ShopKind }, l: Lot) {
  const p: Player = {
    id: i, name: s.name, color: s.color ?? i, isAI: s.isAI, substitute: false, aiLevel: s.aiLevel ?? 'vua', personality: s.personality ?? 'chamChut',
    cash: CONFIG.start.cash, loans: [], accrued: 0, overdue: null, gems: 0, achievements: [], negativeDays: 0, bankrupt: false,
    owned: [...BASIC_IDS], styles: ['sanXiMang', 'tuongVoi'], firstBranch: 0, served: 0, auctionsWon: 0, prices: Object.fromEntries(DISHES.map((d) => [d.id, d.price])), wagePolicy: 'chuan',
    staff: [], plans: [], lastTakeover: -99, reports: [], nextThink: state.clock, history: [],
    small: s.small ?? null, joined: state.day, left: 0, best: 1, wageStart: state.day + CONFIG.start.wageFreeDays, lastBuyout: -99, lastTargeted: -99, lastDefend: -99,
    rank: 1, xp: 0, xpFrom: noXp(), cardFx: '', frame: '', goal: null, goalsDone: 0, goalLog: {}, regulars: {}, metToday: [], goalsToday: 0,
  }
  state.players[i] = p
  dropCache(state)
  l.owner = i
  l.start = true
  // lô khởi đầu của ai cũng rộng như nhau
  l.size = CONFIG.land.sizes.start
  const kind = s.kind ?? s.cuisine!
  l.building = isSnack(kind) ? 'snack' : 'branch'
  const b = makeBranch(state, i, l.id, s.shop!, kind)
  p.firstBranch = b.id
  for (const role of ['chef', 'waiter'] as Role[]) {
    const look = rndInt(state, 0, 9)
    const c = { id: state.nextId++, name: randomName(state, look), role, rarity: 0, star: 1, level: 1, skills: randomSkills(state, role, 1), ask: 0, look }
    hireStaff(state, p, c, b.id, fairWageOf(c))
  }
}

/** Tìm chỗ cho nhà đầu tư nhỏ: xa nhà của đối thủ chính, không nằm ở khu mà ai cũng muốn mở rộng tới trước */
function smallSpot(state: GameState): Lot | null {
  const S = CONFIG.small
  const d = (a: Lot, b: Lot) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
  const owned = state.lots.filter((l) => l.owner !== null)
  const main = owned.filter((l) => state.players[l.owner!]!.small === null)
  const other = owned.filter((l) => state.players[l.owner!]!.small !== null)
  const busy = (l: Lot) => l.owner !== null || l.building || state.auctions.some((a) => a.lot === l.id) || state.auctionQueue.includes(l.id) || state.landRequests.some((r) => r.lot === l.id)
  for (const [near, zone] of [[S.startDistance, 'ngoaiO'], [S.startDistance - 1, 'ngoaiO'], [S.startDistance - 1, 'khuPho'], [3, 'khuPho'], [2, 'khuPho']] as const) {
    const pool = state.lots.filter((l) => l.zone === zone && !busy(l) && !main.some((m) => d(m, l) < near) && !other.some((o) => d(o, l) < S.startSpread))
    if (!pool.length) continue
    // chỗ nào cách mọi người xa nhất thì ưu tiên, thêm chút ngẫu nhiên để mỗi ván một khác
    const score = pool.map((l) => ({ l, v: Math.min(8, ...main.map((m) => d(m, l))) + 0.5 * Math.min(6, ...other.map((o) => d(o, l))) + rnd(state) * 1.5 }))
    return score.sort((a, b) => b.v - a.v)[0]!.l
  }
  return null
}
/** Cho một nhà đầu tư nhỏ vào ván ở chỗ thứ `i`; trả về false nếu hết đất phù hợp */
export function spawnSmall(state: GameState, i: number): boolean {
  const l = smallSpot(state)
  const used = new Set(state.players.filter((p) => p.small !== null).map((p) => p.small))
  const pool = SMALL_INVESTORS.filter((x) => !used.has(x.id))
  if (!l || !pool.length) return false
  const x = pool[rndInt(state, 0, pool.length - 1)]!
  settle(state, i, { name: x.name, isAI: true, aiLevel: 'vua', shop: x.shop, kind: x.kind, small: x.id, color: CONFIG.start.maxPlayers }, l)
  return true
}
/** Có người rời ván đã lâu thì người mới có thể tới, trừ giai đoạn cuối */
function refillSmall(state: GameState) {
  if (isFinalStage(state)) return
  for (const p of state.players) {
    if (p.small === null || !p.bankrupt || state.day < p.left + CONFIG.small.respawnDays) continue
    if (state.lots.some((l) => l.owner === p.id)) continue
    if (!spawnSmall(state, p.id)) return
    const q = state.players[p.id]!
    notify(state, null, `${q.name} dọn tới phố và mở ${state.branches.find((b) => b.owner === q.id)!.name}.`, 'tin', [])
  }
}

const onLevel = (state: GameState) => (p: Player, s: Staff) => {
  if (!p.isAI) notify(state, p.id, `${s.name} (${ROLE_NAMES[s.role]}) lên cấp ${s.level}!`, 'tot')
}

function resolveHires(state: GameState, dt: number) {
  for (const key of Object.keys(state.offerEnds)) {
    const left = (state.offerEnds[key]! -= dt)
    if (left > 0) continue
    delete state.offerEnds[key]
    closeHire(state, Number(key))
  }
}
/** Nhiều người cùng mời: ai trả lương cao hơn thì được; bằng nhau thì xét danh tiếng */
export function closeHire(state: GameState, candidate: number) {
  const offers = state.offers.filter((o) => o.candidateId === candidate).sort((a, b) => b.wage - a.wage || reputationOf(state, state.players[b.playerId]!) - reputationOf(state, state.players[a.playerId]!))
  state.offers = state.offers.filter((o) => o.candidateId !== candidate)
  const c = state.market.find((x) => x.id === candidate)
  if (!c) return
  let won = -1
  for (const o of offers) {
    const p = state.players[o.playerId]!
    const b = state.branches.find((x) => x.id === o.branchId && x.owner === p.id)
    if (p.bankrupt || !b || p.staff.filter((s) => s.branchId === b.id).length >= staffCap(b)) continue
    if (won < 0) {
      hireStaff(state, p, c, b.id, o.wage)
      dropCache(state)
      state.market = state.market.filter((x) => x !== c)
      notify(state, p.id, `${c.name} (${ROLE_NAMES[c.role]}, ${rankName(c)}) về làm cho quán bạn.`, 'tot')
      won = p.id
    } else notify(state, p.id, `${c.name} chọn quán khác trả lương cao hơn.`, 'xau')
  }
}

function resolvePoaches(state: GameState) {
  const byStaff = new Map<number, typeof state.poaches>()
  for (const o of state.poaches) byStaff.set(o.staffId, [...(byStaff.get(o.staffId) ?? []), o])
  state.poaches = []
  for (const [id, offers] of byStaff) {
    const owner = state.players.find((p) => p.staff.some((s) => s.id === id))
    const s = owner?.staff.find((x) => x.id === id)
    if (!owner || !s) continue
    offers.sort((a, b) => b.wage - a.wage)
    const win = offers.find((o) => {
      const b = state.branches.find((x) => x.id === o.branchId && x.owner === o.playerId)
      return b && !state.players[o.playerId]!.bankrupt && available(state, state.players[o.playerId]!) >= poachFee(s) && state.players[o.playerId]!.staff.filter((x) => x.branchId === b.id).length < staffCap(b)
    })
    // chủ đã kịp tăng lương thì nhân viên ở lại
    if (!win || s.mood >= CONFIG.mood.poachKeepAbove || s.wage >= win.wage) {
      for (const o of offers) notify(state, o.playerId, `${s.name} quyết định ở lại quán cũ.`)
      continue
    }
    releaseTask(state, s)
    owner.staff = owner.staff.filter((x) => x !== s)
    const p = state.players[win.playerId]!
    const fee = poachFee(s)
    p.cash -= fee
    owner.cash += fee
    p.staff.push({ ...s, task: null, wage: win.wage, branchId: win.branchId, mood: CONFIG.mood.start })
    notify(state, owner.id, `${s.name} đã sang làm cho ${p.name}.${fee ? ` Bạn được bồi thường ${xu(fee)}.` : ''}`, 'xau')
    notify(state, p.id, `${s.name} (${ROLE_NAMES[s.role]}, ${rankName(s)}) về làm cho quán bạn.${fee ? ` Đã bồi thường ${xu(fee)} cho chủ cũ.` : ''}`, 'tot')
  }
}

function tickLand(state: GameState, dt: number) {
  for (const r of [...state.landRequests]) {
    r.endsIn -= dt
    if (r.endsIn > 0) continue
    const price = landPrice(state, state.lots[r.lot]!)
    state.landRequests.splice(state.landRequests.indexOf(r), 1)
    const l = state.lots[r.lot]!
    const alive = r.players.filter((id) => !state.players[id]!.bankrupt && (isAdjacent(state, id, r.lot) || !lotsOf(state, id).length))
    if (l.owner !== null || !alive.length) continue
    if (alive.length > 1) openAuction(state, r.lot, 'empty', alive)
    else {
      const p = state.players[alive[0]!]!
      if (available(state, p) < price) {
        notify(state, p.id, 'Không còn đủ tiền để mua lô đất đã đăng ký.', 'xau')
        continue
      }
      p.cash -= price
      giveLot(state, l, p.id)
      notify(state, null, `${p.name} mua lô đất (${l.x + 1}, ${l.y + 1}) với giá ${xu(price)}.`, 'tin', [p.id])
    }
  }
}

/** Số người cần cho một quán theo lượng khách hôm qua và tay nghề hiện có */
export function staffNeed(state: GameState, b: GameState['branches'][number]): Record<Role, number> {
  const seats = b.tables.reduce((a, t) => a + t.seats, 0)
  const q = Math.max(8, Math.min(b.tables.length * 6, b.yesterdayGroups * 1.1))
  const mine = staffOf(state, b.id)
  const avg = (r: Role) => {
    const l = mine.filter((x) => x.role === r)
    return l.length ? l.reduce((a, x) => a + staffSpeed(x), 0) / l.length : 1.1
  }
  const n = (sec: number, r: Role) => Math.ceil((q * sec) / (avg(r) * 120 * 0.78) - 0.15)
  const stoves = b.items.filter((i) => i.on && i.t.startsWith('bep')).length
  const total = q > 34 && seats > 24
  return { chef: Math.max(1, Math.min(stoves, n(9, 'chef'))), waiter: Math.max(1, n(5.6, 'waiter')), cleaner: q > 9 ? Math.max(1, n(4.9, 'cleaner')) : 0, cashier: q > 17 ? Math.max(1, n(2.6, 'cashier')) : 0, manager: total ? 1 : 0 }
}

/** Quản lý được giao việc tự tuyển người còn thiếu và chỉnh lương theo chính sách chung */
export function delegatedWork(state: GameState) {
  for (const b of state.branches) {
    if (!b.delegated) continue
    const p = state.players[b.owner]!
    const staff = staffOf(state, b.id)
    if (!staff.some((s) => s.role === 'manager')) {
      b.delegated = false
      notify(state, p.id, `${b.name} không còn quản lý, bạn phải tự lo tuyển người.`, 'xau')
      continue
    }
    const mul = CONFIG.policy.wage[p.wagePolicy]
    for (const s of staff) s.wage = Math.round(fairWageOf(s) * mul)
    let pending = 0
    for (const [role, n] of Object.entries(staffNeed(state, b)) as [Role, number][]) {
      if (role === 'manager' || staff.filter((s) => s.role === role).length >= n || staff.length + pending >= staffCap(b)) continue
      const c = state.market
        .filter((x) => x.role === role && !state.offers.some((o) => o.candidateId === x.id && o.playerId === p.id) && p.cash > x.ask * 5)
        .sort((x, y) => (staffSpeed(y) - staffSpeed(x)) * (p.wagePolicy === 'thap' ? -1 : 1))[0]
      if (!c) continue
      pending++
      state.offers.push({ candidateId: c.id, playerId: p.id, branchId: b.id, wage: Math.max(c.ask, Math.round(fairWageOf(c) * mul)), at: state.clock })
      state.offerEnds[c.id] ??= CONFIG.staff.hireWindow
    }
  }
}

function closeShop(state: GameState) {
  closeBranches(state)
  state.phase = 'closed'
  state.phaseTime = 0
  for (const b of state.branches) {
    const invited = b.criticDay === state.day
    const visit = state.event?.type === 'phebinh'
    if (!invited && !visit) continue
    if (invited) b.criticDay = 0
    const pass = judge(state, b)
    if (visit) criticMood(state, b, pass)
  }
  for (const p of state.players) {
    if (p.bankrupt) continue
    const mood = new Map(state.branches.filter((b) => b.owner === p.id).map((b) => [b.id, branchFx(state, b).mood]))
    for (const s of p.staff) {
      dailyMood(s, mood.get(s.branchId) ?? 0)
      if (s.mood < CONFIG.mood.quitBelow && rnd(state) < CONFIG.mood.quitChance) {
        s.mood = -1
        notify(state, p.id, `${s.name} (${ROLE_NAMES[s.role]}) chán nản và nghỉ việc.`, 'xau')
      }
    }
    const rep = settleDay(state, p)
    p.staff = p.staff.filter((s) => s.mood >= 0)
    if (rep.bottlenecks[0]) notify(state, p.id, rep.bottlenecks[0], 'xau')
    checkAchievements(state, p, rep.profit)
    if (p.cash < 0) {
      p.negativeDays++
      if (p.negativeDays >= CONFIG.bankruptcy.days) bankrupt(state, p)
      else notify(state, p.id, `Số dư âm ${p.negativeDays} ngày liên tiếp. Đến ${CONFIG.bankruptcy.days} ngày sẽ phá sản, hãy vay ngân hàng hoặc bán bớt đất.`, 'xau')
    } else p.negativeDays = 0
  }
  dropCache(state)
  resolvePoaches(state)
  dropCache(state)
  if (state.status !== 'playing') return
  openSession(state)
  for (const p of state.players) if (!p.bankrupt) runPlans(state, p)
}

export function bankrupt(state: GameState, p: Player) {
  retire(state, p)
  notify(state, null, `${p.name} phá sản! Đất đai được đem đấu giá.`, 'xau', p.small === null ? undefined : [])
  for (const l of state.lots)
    if (l.owner === p.id) {
      l.owner = null
      l.start = false
      const b = branchAt(state, l.id)
      if (b) b.customers = []
      state.auctionQueue.push(l.id)
    }
  dropCache(state)
  // nhà đầu tư nhỏ ra đi không ảnh hưởng tới thắng thua
  if (p.small !== null) return
  const alive = state.players.filter((q) => !q.bankrupt && q.small === null)
  if (state.totalDays && alive.length <= 1 && state.mains > 1) {
    state.status = 'ended'
    state.winner = alive[0]?.id ?? null
    state.endReason = 'lastStanding'
  } else if (!state.totalDays && !alive.some((q) => !q.isAI)) {
    state.status = 'ended'
    state.winner = null
    state.endReason = 'bankrupt'
  }
}

function nextDay(state: GameState) {
  if (state.totalDays && state.day >= state.totalDays) {
    state.status = 'timeUp'
    state.milestones.push({ day: state.day, ranking: ranking(state) })
    return
  }
  state.day++
  state.phase = 'open'
  state.phaseTime = 0
  for (const b of state.branches) b.stats = emptyStats()
  resetTrips(state)
  rollEvents(state)
  rollProjects(state)
  announceSession(state)
  // ngân hàng bán mất quán cuối cùng thì nhà đầu tư nhỏ cũng nghỉ
  for (const p of state.players)
    if (p.small !== null && !p.bankrupt && !state.branches.some((b) => b.owner === p.id)) {
      notify(state, null, `${p.name} không còn quán nào và rời phố.`, 'tin', [])
      leaveCity(state, p)
    }
  refillSmall(state)
  refreshMarket(state)
  delegatedWork(state)
  dropCache(state)
  for (const p of state.players) {
    p.metToday = []
    if (!p.bankrupt && p.wageStart === state.day + 1 && p.best < CONFIG.start.wageFreeLevel) warnWages(state, p)
  }
  refreshGoals(state)
  checkSupport(state)
}

/** Kết thúc ở mốc thời gian đã chọn: người nhiều tài sản nhất thắng */
export function finishGame(state: GameState) {
  if (state.status !== 'timeUp') return
  state.status = 'ended'
  state.endReason = 'time'
  state.winner = ranking(state).find((r) => !state.players[r.player]!.bankrupt)?.player ?? null
}
/** Gia hạn thêm giờ; kết quả tại mốc cũ vẫn nằm trong milestones */
export function extendGame(state: GameState, hours = T.extendHours): boolean {
  if (state.status !== 'timeUp') return false
  state.totalDays += hoursToDays(hours)
  state.status = 'playing'
  nextDay(state)
  return true
}

/** Tiến ván chơi thêm một nhịp. Trả về true nếu vừa sang ngày mới (lúc cần lưu ván). */
export function tick(state: GameState, dt = T.tick): boolean {
  if (state.status !== 'playing') return false
  state.phaseTime += dt
  state.clock += dt
  resolveHires(state, dt)
  tickLand(state, dt)
  tickAuctions(state, dt)
  tickTakeovers(state, dt)
  tickBuyouts(state, dt)
  if (state.clock % 1 === 0) tickGoals(state)
  if (state.status !== 'playing') return false
  if (state.phase === 'open') {
    const lv = onLevel(state)
    tickBranches(state, dt, lv)
    if (state.phaseTime >= T.openSeconds) closeShop(state)
    return false
  }
  if (state.phaseTime % 1 === 0) for (const p of seizeAssets(state)) bankrupt(state, p)
  if (state.status !== 'playing') return false
  if (state.phaseTime >= T.closedSeconds) {
    nextDay(state)
    return true
  }
  return false
}
