import { CONFIG, DISHES, ROLE_NAMES } from '../config.ts'
import { xu } from '../format.ts'
import type { AiLevel, GameState, Personality, Player, Role, Staff } from '../types.ts'
import { makeBranch, releaseTask, runPlans } from './actions.ts'
import { openAuction, tickAuctions } from './auction.ts'
import { criticVisit, notify, planEvent, rollEvents } from './events.ts'
import { available, ranking, settleDay } from './finance.ts'
import { branchesOf, isAdjacent, landPrice, lotId, makeLots, staffCap } from './land.ts'
import { giveLot } from './ownership.ts'
import { hoursToDays, normalizeHours } from './pace.ts'
import { closeBranch, dropCache, emptyStats, spawnCustomers, tickBranch } from './restaurant.ts'
import { rnd, rndInt } from './rng.ts'
import { dailyMood, fairWage, fairWageOf, hireStaff, randomName, refreshMarket } from './staff.ts'
import { tickTakeovers } from './takeover.ts'

export const STATE_VERSION = 1
const T = CONFIG.time

export interface PlayerSetup {
  name: string
  isAI: boolean
  aiLevel?: AiLevel
  personality?: Personality
  shop?: string
  color?: number
}

export const START_SHOPS = ['Phở Cô Ba', 'Quán Bà Tư', 'Cơm Nhà Sáu', 'Bếp Chú Năm']

/** hours = 0 nghĩa là chế độ Vô tận */
export function createGame(setup: { hours: number; players: PlayerSetup[]; seed?: number }): GameState {
  const { players } = setup
  if (players.length < 1 || players.length > CONFIG.start.maxPlayers) throw new Error('Số người chơi phải từ 1 đến 4')
  const totalDays = setup.hours === 0 ? 0 : hoursToDays(normalizeHours(setup.hours))
  const seed = setup.seed ?? Math.floor(Math.random() * 2 ** 31)
  const state: GameState = {
    version: STATE_VERSION, seed, rng: seed | 0, nextId: 1, totalDays, paceDays: totalDays || CONFIG.pace.endlessDays,
    day: 1, phase: 'open', phaseTime: 0, clock: 0, status: 'playing', winner: null, endReason: null,
    players: [], branches: [], lots: makeLots(), market: [], offers: [], offerEnds: {}, poaches: [], landRequests: [], auctions: [], auctionQueue: [], takeovers: [],
    event: null, nextEvent: { type: 'leHoi', startDay: 0, endDay: 0 }, notices: [], milestones: [],
  }
  rnd(state)
  state.nextEvent = planEvent(state, 1, null)
  const starters = DISHES.filter((d) => d.unlockAt === 0).map((d) => d.id)
  players.forEach((s, i) => {
    const p: Player = {
      id: i, name: s.name, color: s.color ?? i, isAI: s.isAI, substitute: false, aiLevel: s.aiLevel ?? 'vua', personality: s.personality ?? 'chamChut',
      cash: CONFIG.start.cash, debt: 0, reputation: CONFIG.start.reputation, negativeDays: 0, bankrupt: false,
      unlocked: [...starters], menu: [...starters], prices: Object.fromEntries(DISHES.map((d) => [d.id, d.price])), wagePolicy: 'chuan',
      staff: [], plans: [], lastTakeover: -99, reports: [], yesterdayGroups: CONFIG.reputation.minGroupsPerDay, nextThink: 0, history: [],
    }
    state.players.push(p)
    const [x, y] = CONFIG.land.starts[Math.max(2, setup.players.length)]![i]!
    const l = state.lots[lotId(x, y)]!
    l.owner = i
    l.start = true
    l.building = 'branch'
    const b = makeBranch(state, i, l.id, s.shop ?? START_SHOPS[i]!)
    for (const role of ['chef', 'waiter'] as Role[]) {
      const look = rndInt(state, 0, 9)
      hireStaff(state, p, { id: state.nextId++, name: randomName(state, look), role, star: 1, level: 1, skill: null, ask: 0, look }, b.id, fairWage(role, 1, 1))
    }
  })
  refreshMarket(state)
  return state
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
  const offers = state.offers.filter((o) => o.candidateId === candidate).sort((a, b) => b.wage - a.wage || state.players[b.playerId]!.reputation - state.players[a.playerId]!.reputation)
  state.offers = state.offers.filter((o) => o.candidateId !== candidate)
  const c = state.market.find((x) => x.id === candidate)
  if (!c) return
  let won = -1
  for (const o of offers) {
    const p = state.players[o.playerId]!
    const b = state.branches.find((x) => x.id === o.branchId && x.owner === p.id)
    if (p.bankrupt || !b || p.staff.filter((s) => s.branchId === b.id).length >= staffCap(state, b)) continue
    if (won < 0) {
      hireStaff(state, p, c, b.id, o.wage)
      dropCache(state)
      state.market = state.market.filter((x) => x !== c)
      notify(state, p.id, `${c.name} (${ROLE_NAMES[c.role]}, ${c.star} sao) về làm cho quán bạn.`, 'tot')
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
      return b && !state.players[o.playerId]!.bankrupt && state.players[o.playerId]!.staff.filter((x) => x.branchId === b.id).length < staffCap(state, b)
    })
    // chủ đã kịp tăng lương thì nhân viên ở lại
    if (!win || s.mood >= CONFIG.mood.poachKeepAbove || s.wage >= win.wage) {
      for (const o of offers) notify(state, o.playerId, `${s.name} quyết định ở lại quán cũ.`)
      continue
    }
    releaseTask(state, s)
    owner.staff = owner.staff.filter((x) => x !== s)
    const p = state.players[win.playerId]!
    p.staff.push({ ...s, task: null, wage: win.wage, branchId: win.branchId, mood: CONFIG.mood.start })
    notify(state, owner.id, `${s.name} đã sang làm cho ${p.name}.`, 'xau')
    notify(state, p.id, `${s.name} (${ROLE_NAMES[s.role]}, ${s.star} sao) về làm cho quán bạn.`, 'tot')
  }
}

function tickLand(state: GameState, dt: number) {
  for (const r of [...state.landRequests]) {
    r.endsIn -= dt
    if (r.endsIn > 0) continue
    const price = landPrice(state, state.lots[r.lot]!)
    state.landRequests.splice(state.landRequests.indexOf(r), 1)
    const l = state.lots[r.lot]!
    const alive = r.players.filter((id) => !state.players[id]!.bankrupt && isAdjacent(state, id, r.lot))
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
      notify(state, null, `${p.name} mua lô đất (${l.x + 1}, ${l.y + 1}) với giá ${xu(price)}.`)
    }
  }
}

/** Quản lý được giao việc tự tuyển người còn thiếu và chỉnh lương theo chính sách chung */
export function delegatedWork(state: GameState) {
  for (const b of state.branches) {
    if (!b.delegated) continue
    const p = state.players[b.owner]!
    const staff = p.staff.filter((s) => s.branchId === b.id)
    if (!staff.some((s) => s.role === 'manager')) {
      b.delegated = false
      notify(state, p.id, `${b.name} không còn quản lý, bạn phải tự lo tuyển người.`, 'xau')
      continue
    }
    const mul = CONFIG.policy.wage[p.wagePolicy]
    for (const s of staff) s.wage = Math.round(fairWageOf(s) * mul)
    const groups = b.tables.length
    const want: Partial<Record<Role, number>> = { chef: Math.max(1, Math.min(1 + b.equip.kitchen, Math.round(groups / 3.6))), waiter: Math.max(1, Math.round(groups / 5)), cleaner: Math.max(1, Math.round(groups / 9)), cashier: 1 }
    for (const [role, n] of Object.entries(want) as [Role, number][]) {
      const have = staff.filter((s) => s.role === role).length + state.offers.filter((o) => o.playerId === p.id && o.branchId === b.id && state.market.find((c) => c.id === o.candidateId)?.role === role).length
      if (have >= n) continue
      const c = state.market.filter((x) => x.role === role && !state.offers.some((o) => o.candidateId === x.id && o.playerId === p.id)).sort((x, y) => y.star - x.star || y.level - x.level)[p.wagePolicy === 'cao' ? 0 : 1] ?? state.market.find((x) => x.role === role)
      if (!c || p.cash < c.ask * 5) continue
      const pending = state.offers.filter((o) => o.playerId === p.id && o.branchId === b.id).length
      if (staff.length + pending >= staffCap(state, b)) break
      if (state.offers.some((o) => o.candidateId === c.id && o.playerId === p.id)) continue
      state.offers.push({ candidateId: c.id, playerId: p.id, branchId: b.id, wage: Math.max(c.ask, Math.round(fairWageOf(c) * mul)), at: state.clock })
      state.offerEnds[c.id] ??= CONFIG.staff.hireWindow
    }
  }
}

function closeShop(state: GameState) {
  state.phase = 'closed'
  state.phaseTime = 0
  for (const b of state.branches) closeBranch(state, b)
  criticVisit(state, (id) => {
    const bs = branchesOf(state, id)
    const n = bs.reduce((s, b) => s + b.stats.groups, 0)
    return n ? bs.reduce((s, b) => s + b.stats.sat, 0) / n : null
  })
  for (const p of state.players) {
    if (p.bankrupt) continue
    for (const s of p.staff) {
      dailyMood(s)
      if (s.mood < CONFIG.mood.quitBelow && rnd(state) < CONFIG.mood.quitChance) {
        s.mood = -1
        notify(state, p.id, `${s.name} (${ROLE_NAMES[s.role]}) chán nản và nghỉ việc.`, 'xau')
      }
    }
    const rep = settleDay(state, p)
    p.staff = p.staff.filter((s) => s.mood >= 0)
    if (rep.bottlenecks[0]) notify(state, p.id, rep.bottlenecks[0], 'xau')
    if (p.cash < 0) {
      p.negativeDays++
      if (p.negativeDays >= CONFIG.bankruptcy.days) bankrupt(state, p)
      else notify(state, p.id, `Số dư âm ${p.negativeDays} ngày liên tiếp. Đến ${CONFIG.bankruptcy.days} ngày sẽ phá sản, hãy vay ngân hàng hoặc bán bớt đất.`, 'xau')
    } else p.negativeDays = 0
  }
  resolvePoaches(state)
  dropCache(state)
  if (state.status === 'playing') for (const p of state.players) if (!p.bankrupt) runPlans(state, p)
}

export function bankrupt(state: GameState, p: Player) {
  p.bankrupt = true
  p.staff = []
  p.plans = []
  state.offers = state.offers.filter((o) => o.playerId !== p.id)
  state.poaches = state.poaches.filter((o) => o.playerId !== p.id)
  for (const r of state.landRequests) r.players = r.players.filter((x) => x !== p.id)
  state.landRequests = state.landRequests.filter((r) => r.players.length)
  for (const a of state.auctions) {
    a.participants = a.participants.filter((x) => x !== p.id)
    delete a.maxBids[p.id]
    if (a.leader === p.id) {
      a.leader = null
      a.price = a.startPrice
    }
  }
  for (const t of [...state.takeovers]) {
    if (t.attacker === p.id) state.takeovers.splice(state.takeovers.indexOf(t), 1)
    else if (t.defender === p.id) {
      state.players[t.attacker]!.cash += t.price
      state.takeovers.splice(state.takeovers.indexOf(t), 1)
    }
  }
  notify(state, null, `${p.name} phá sản! Đất đai được đem đấu giá.`, 'xau')
  for (const l of state.lots)
    if (l.owner === p.id) {
      l.owner = null
      l.start = false
      const b = state.branches.find((x) => x.lot === l.id)
      if (b) b.customers = []
      state.auctionQueue.push(l.id)
    }
  dropCache(state)
  const alive = state.players.filter((q) => !q.bankrupt)
  if (state.totalDays && alive.length <= 1 && state.players.length > 1) {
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
  rollEvents(state)
  refreshMarket(state)
  delegatedWork(state)
  dropCache(state)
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
  if (state.status !== 'playing') return false
  if (state.phase === 'open') {
    spawnCustomers(state, dt)
    const lv = onLevel(state)
    for (const b of state.branches) if (!state.players[b.owner]!.bankrupt) tickBranch(state, b, dt, lv)
    if (state.phaseTime >= T.openSeconds) closeShop(state)
    return false
  }
  if (state.phaseTime >= T.closedSeconds) {
    nextDay(state)
    return true
  }
  return false
}
