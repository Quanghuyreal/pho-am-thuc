import { CONFIG, DISH_BY_ID, ROLE_NAMES, ZONE_NAMES } from '../config.ts'
import { xu } from '../format.ts'
import type { Action, ActionResult, Branch, BuildingType, GameState, Lot, Plan, Player, Staff } from '../types.ts'
import { minNextBid, placeBid, setMaxBid } from './auction.ts'
import { notify } from './events.ts'
import { available, creditLimit } from './finance.ts'
import { branchesOf, buildCost, equipCost, hasSchool, isAdjacent, landPrice, refitAll, refitTables, staffCap, tableLayout } from './land.ts'
import { giveLot } from './ownership.ts'
import { unlockCost, unlockDay } from './pace.ts'
import { dropCache, emptyStats } from './restaurant.ts'
import { checkLevel, fairWageOf, trainCost, xpNeeded } from './staff.ts'
import { resolveTakeover, startTakeover } from './takeover.ts'

const ok = (msg?: string): ActionResult => (msg ? { ok: true, msg } : { ok: true })
const no = (msg: string): ActionResult => ({ ok: false, msg })
const isInt = (v: unknown): v is number => Number.isInteger(v)

export function makeBranch(state: GameState, owner: number, lot: number, name: string): Branch {
  const b: Branch = {
    id: state.nextId++, owner, lot, name, equip: { kitchen: 1, tables: 1, decor: 1 }, priceMul: 1, delegated: false, customers: [],
    tables: tableLayout(1, 0).map((t) => ({ large: t.large, customer: null, dirty: false, claimed: false })), stats: emptyStats(),
  }
  state.branches.push(b)
  return b
}

const branchNames = ['Bếp Nhà', 'Quán Mới', 'Góc Phố', 'Vườn Tre', 'Hẻm Nhỏ', 'Bến Sông', 'Cây Me', 'Đèn Lồng', 'Chợ Đêm', 'Mái Ngói']

/** Chi phí một kế hoạch theo giá hiện tại */
export function planCost(state: GameState, p: Player, plan: Plan): number {
  if (plan.kind === 'land') return landPrice(state, state.lots[plan.lot]!)
  if (plan.kind === 'build') return buildCost(state, plan.building)
  if (plan.kind === 'equip') {
    const b = state.branches.find((x) => x.id === plan.branch)
    return b ? equipCost(state, b, plan.equip) : 0
  }
  const s = p.staff.find((x) => x.id === plan.staff)
  return s ? trainCost(state, s, hasSchool(state, p)) : 0
}

export function whyNoBuy(state: GameState, p: Player, l: Lot): string | null {
  if (l.owner !== null) return l.owner === p.id ? 'Lô này đã là của bạn.' : 'Lô này đã có chủ.'
  if (!isAdjacent(state, p.id, l.id)) return 'Chỉ mua được lô kề với đất của bạn.'
  if (state.auctions.some((a) => a.lot === l.id) || state.auctionQueue.includes(l.id)) return 'Lô này đang được đấu giá.'
  if (state.landRequests.some((r) => r.lot === l.id && r.players.includes(p.id))) return 'Bạn đã đăng ký mua lô này.'
  if (available(state, p) < landPrice(state, l)) return `Không đủ tiền, cần ${xu(landPrice(state, l))}.`
  return null
}

function buyLot(state: GameState, p: Player, l: Lot): ActionResult {
  const why = whyNoBuy(state, p, l)
  if (why) return no(why)
  const r = state.landRequests.find((x) => x.lot === l.id)
  if (r) {
    r.players.push(p.id)
    return ok('Có người khác cũng muốn lô này, sắp mở đấu giá.')
  }
  // có đối thủ nào cũng mua được lô này không
  const rivals = state.players.some((q) => q.id !== p.id && !q.bankrupt && isAdjacent(state, q.id, l.id))
  if (!rivals) {
    const price = landPrice(state, l)
    p.cash -= price
    giveLot(state, l, p.id)
    notify(state, null, `${p.name} mua lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}).`)
    return ok(`Đã mua lô đất với giá ${xu(price)}.`)
  }
  state.landRequests.push({ lot: l.id, players: [p.id], endsIn: CONFIG.land.requestWindow })
  notify(state, null, `${p.name} đăng ký mua lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}). Ai có đất kề bên cũng đăng ký được.`)
  return ok('Đã đăng ký. Nếu có người khác cùng muốn, đấu giá sẽ mở.')
}

export function whyNoBuild(state: GameState, p: Player, l: Lot, type: BuildingType): string | null {
  if (!CONFIG.buildings[type]) return 'Không có công trình này.'
  if (l.owner !== p.id) return 'Bạn chưa sở hữu lô này.'
  if (l.building) return 'Lô này đã có công trình.'
  if (state.takeovers.some((t) => t.lot === l.id)) return 'Lô đang bị đề nghị thâu tóm.'
  if (type !== 'branch' && !branchesOf(state, p.id).length) return 'Cần có ít nhất một quán trước.'
  if (type === 'school' && hasSchool(state, p)) return 'Mỗi người chỉ cần một trường đào tạo.'
  if (available(state, p) < buildCost(state, type)) return `Không đủ tiền, cần ${xu(buildCost(state, type))}.`
  return null
}
function build(state: GameState, p: Player, l: Lot, type: BuildingType): ActionResult {
  const why = whyNoBuild(state, p, l, type)
  if (why) return no(why)
  const cost = buildCost(state, type)
  p.cash -= cost
  l.building = type
  l.invested = cost
  if (type === 'branch') {
    const n = branchesOf(state, p.id).length
    makeBranch(state, p.id, l.id, `${branchNames[(n + p.id * 3) % branchNames.length]} ${n + 1}`)
  }
  refitAll(state, p.id)
  dropCache(state)
  return ok(`Đã xây ${CONFIG.buildings[type].name.toLowerCase()}.`)
}

function equip(state: GameState, p: Player, b: Branch, kind: 'kitchen' | 'tables' | 'decor'): ActionResult {
  if (!['kitchen', 'tables', 'decor'].includes(kind)) return no('Không có loại thiết bị này.')
  if (b.equip[kind] >= CONFIG.equipment.maxLevel) return no('Đã đạt cấp cao nhất.')
  const cost = equipCost(state, b, kind)
  if (available(state, p) < cost) return no(`Không đủ tiền, cần ${xu(cost)}.`)
  p.cash -= cost
  b.equip[kind]++
  state.lots[b.lot]!.invested += cost
  refitTables(state, b)
  dropCache(state)
  return ok('Nâng cấp xong!')
}

function train(state: GameState, p: Player, s: Staff): ActionResult {
  if (s.level >= CONFIG.staff.maxLevel) return no(`${s.name} đã đạt cấp cao nhất.`)
  if (s.trainedDay === state.day) return no(`${s.name} đã học hôm nay rồi.`)
  const school = hasSchool(state, p)
  const cost = trainCost(state, s, school)
  if (available(state, p) < cost) return no(`Không đủ tiền, cần ${xu(cost)}.`)
  p.cash -= cost
  s.trainedDay = state.day
  s.xp += xpNeeded(s.level) * CONFIG.staff.trainXpFraction * (school ? 1 + CONFIG.staff.schoolXpBonus / 2 : 1)
  if (checkLevel(s)) {
    notify(state, p.id, `${s.name} lên cấp ${s.level}!`, 'tot')
    return ok(`${s.name} lên cấp ${s.level}!`)
  }
  return ok(`${s.name} học thêm được nhiều điều.`)
}

function samePlan(a: Plan, b: Plan) {
  return JSON.stringify(a) === JSON.stringify(b)
}
function addPlan(p: Player, plan: Plan): ActionResult {
  if (p.plans.length >= 20) return no('Danh sách kế hoạch đã đầy.')
  if (plan.kind !== 'equip' && p.plans.some((x) => samePlan(x, plan))) return no('Việc này đã có trong kế hoạch.')
  if (plan.kind === 'build' && p.plans.some((x) => x.kind === 'build' && x.lot === plan.lot)) return no('Lô này đã có kế hoạch xây.')
  p.plans.push(plan)
  return ok('Đã ghi vào kế hoạch, sẽ làm khi đóng cửa.')
}

/** Đầu giờ đóng cửa: làm lần lượt những việc đã lên kế hoạch */
export function runPlans(state: GameState, p: Player) {
  const plans = p.plans
  p.plans = []
  for (const plan of plans) {
    let r: ActionResult = no('')
    if (plan.kind === 'land') r = buyLot(state, p, state.lots[plan.lot]!)
    else if (plan.kind === 'build') r = build(state, p, state.lots[plan.lot]!, plan.building)
    else if (plan.kind === 'equip') {
      const b = state.branches.find((x) => x.id === plan.branch && x.owner === p.id)
      if (b) r = equip(state, p, b, plan.equip)
    } else {
      const s = p.staff.find((x) => x.id === plan.staff)
      if (s) r = train(state, p, s)
    }
    if (!r.ok && r.msg) notify(state, p.id, `Kế hoạch không làm được: ${r.msg}`, 'xau')
  }
}

/** Kiểm tra và thực hiện một lệnh của người chơi. Đây là cửa duy nhất thay đổi ván chơi, cho cả người và máy. */
export function applyAction(state: GameState, player: number, a: Action): ActionResult {
  const p = state.players[player]
  if (!p) return no('Không tìm thấy người chơi.')
  if (state.status !== 'playing') return no('Ván chơi đang dừng.')
  if (p.bankrupt) return no('Bạn đã phá sản.')
  if (!a || typeof a !== 'object') return no('Lệnh không hợp lệ.')
  const open = state.phase === 'open'
  const lotOf = (id: unknown) => (isInt(id) ? state.lots[id] : undefined)
  const myBranch = (id: unknown) => state.branches.find((b) => b.id === id && b.owner === p.id)
  const myStaff = (id: unknown) => p.staff.find((s) => s.id === id)

  switch (a.type) {
    case 'hire': {
      const c = state.market.find((x) => x.id === a.candidate)
      if (!c) return no('Ứng viên này không còn ở chợ.')
      const b = myBranch(a.branch)
      if (!b) return no('Chọn một chi nhánh của bạn.')
      const fair = fairWageOf(c)
      if (!isInt(a.wage) || a.wage < c.ask) return no(`${c.name} muốn ít nhất ${xu(c.ask)} mỗi ngày.`)
      if (a.wage > fair * CONFIG.staff.maxWageFactor) return no('Mức lương này quá cao.')
      const pending = state.offers.filter((o) => o.playerId === p.id && o.branchId === b.id && o.candidateId !== c.id).length
      if (p.staff.filter((s) => s.branchId === b.id).length + pending >= staffCap(state, b)) return no('Quán đã đủ người. Nâng cấp bàn ghế hoặc mở rộng để có thêm chỗ.')
      const old = state.offers.find((o) => o.candidateId === c.id && o.playerId === p.id)
      if (old) {
        old.wage = a.wage
        old.branchId = b.id
      } else state.offers.push({ candidateId: c.id, playerId: p.id, branchId: b.id, wage: a.wage, at: state.clock })
      state.offerEnds[c.id] ??= CONFIG.staff.hireWindow
      return ok(`Đã gửi lời mời cho ${c.name}.`)
    }
    case 'cancelHire':
      state.offers = state.offers.filter((o) => !(o.candidateId === a.candidate && o.playerId === p.id))
      return ok()
    case 'fire': {
      const s = myStaff(a.staff)
      if (!s) return no('Không tìm thấy nhân viên.')
      releaseTask(state, s)
      p.staff.splice(p.staff.indexOf(s), 1)
      dropCache(state)
      return ok(`${s.name} đã nghỉ việc.`)
    }
    case 'setWage': {
      const s = myStaff(a.staff)
      if (!s) return no('Không tìm thấy nhân viên.')
      const fair = fairWageOf(s)
      if (!isInt(a.wage) || a.wage < fair * CONFIG.staff.minWageFactor || a.wage > fair * CONFIG.staff.maxWageFactor) return no('Mức lương không hợp lệ.')
      s.wage = a.wage
      return ok()
    }
    case 'fairWages': {
      const m = CONFIG.policy.wage[p.wagePolicy]
      for (const s of p.staff) s.wage = Math.round(fairWageOf(s) * m)
      return ok('Đã chỉnh lương theo chính sách chung.')
    }
    case 'moveStaff': {
      const s = myStaff(a.staff)
      const b = myBranch(a.branch)
      if (!s || !b) return no('Không chuyển được nhân viên.')
      if (s.branchId === b.id) return ok()
      if (p.staff.filter((x) => x.branchId === b.id).length >= staffCap(state, b)) return no('Quán kia đã đủ người.')
      releaseTask(state, s)
      s.branchId = b.id
      dropCache(state)
      return ok(`${s.name} chuyển sang ${b.name}.`)
    }
    case 'train': {
      const s = myStaff(a.staff)
      if (!s) return no('Không tìm thấy nhân viên.')
      return open ? addPlan(p, { kind: 'train', staff: s.id }) : train(state, p, s)
    }
    case 'poach': {
      const b = myBranch(a.branch)
      const owner = state.players.find((q) => q.id !== p.id && q.staff.some((s) => s.id === a.staff))
      const s = owner?.staff.find((x) => x.id === a.staff)
      if (!b || !s || !owner) return no('Không tìm thấy nhân viên này.')
      if (s.mood >= CONFIG.mood.poachBelow) return no('Người này đang hài lòng với chỗ làm.')
      const need = Math.ceil(Math.max(s.wage * CONFIG.mood.poachMinRaise, fairWageOf(s)))
      if (!isInt(a.wage) || a.wage < need) return no(`Phải trả ít nhất ${xu(need)} mỗi ngày.`)
      if (a.wage > fairWageOf(s) * CONFIG.staff.maxWageFactor) return no('Mức lương này quá cao.')
      if (p.staff.filter((x) => x.branchId === b.id).length >= staffCap(state, b)) return no('Quán đã đủ người.')
      const old = state.poaches.find((o) => o.staffId === s.id && o.playerId === p.id)
      if (old) Object.assign(old, { wage: a.wage, branchId: b.id })
      else {
        state.poaches.push({ staffId: s.id, playerId: p.id, branchId: b.id, wage: a.wage })
        notify(state, owner.id, `${s.name} (${ROLE_NAMES[s.role]}) đang được quán khác mời. Hãy tăng lương trước khi hết ngày.`, 'xau')
      }
      return ok('Đã gửi lời mời. Hết ngày sẽ có câu trả lời.')
    }
    case 'setMenu': {
      if (!p.unlocked.includes(a.dish)) return no('Món này chưa mở khóa.')
      const on = p.menu.includes(a.dish)
      if (a.on === on) return ok()
      if (a.on) {
        if (p.menu.length >= CONFIG.policy.maxMenu) return no(`Thực đơn tối đa ${CONFIG.policy.maxMenu} món.`)
        p.menu.push(a.dish)
      } else {
        if (p.menu.length <= 1) return no('Phải bán ít nhất một món.')
        p.menu = p.menu.filter((d) => d !== a.dish)
      }
      dropCache(state)
      return ok()
    }
    case 'setPrice': {
      const d = DISH_BY_ID[a.dish]
      if (!d || !p.unlocked.includes(a.dish)) return no('Món này chưa mở khóa.')
      if (!isInt(a.price) || a.price < d.price * CONFIG.policy.minPrice - 1 || a.price > d.price * CONFIG.policy.maxPrice) return no('Giá phải từ 50% đến 200% giá gợi ý.')
      p.prices[a.dish] = a.price
      dropCache(state)
      return ok()
    }
    case 'unlockDish': {
      const d = DISH_BY_ID[a.dish]
      if (!d) return no('Không có món này.')
      if (p.unlocked.includes(d.id)) return no('Món này đã mở khóa.')
      if (state.day < unlockDay(state, d.id)) return no(`Món này mở khóa từ ngày ${unlockDay(state, d.id)}.`)
      const cost = unlockCost(state, d.id)
      if (available(state, p) < cost) return no(`Không đủ tiền, cần ${xu(cost)}.`)
      p.cash -= cost
      p.unlocked.push(d.id)
      p.prices[d.id] = d.price
      if (p.menu.length < CONFIG.policy.maxMenu) p.menu.push(d.id)
      dropCache(state)
      return ok(`Đã học được món ${d.name}!`)
    }
    case 'setBranchPrice': {
      const b = myBranch(a.branch)
      if (!b || typeof a.mul !== 'number' || !(a.mul >= 0.7 && a.mul <= 1.5)) return no('Mức giá không hợp lệ.')
      b.priceMul = Math.round(a.mul * 20) / 20
      dropCache(state)
      return ok()
    }
    case 'setWagePolicy':
      if (!(a.policy in CONFIG.policy.wage)) return no('Chính sách không hợp lệ.')
      p.wagePolicy = a.policy
      return ok()
    case 'delegate': {
      const b = myBranch(a.branch)
      if (!b) return no('Không tìm thấy chi nhánh.')
      if (a.on && !p.staff.some((s) => s.role === 'manager' && s.branchId === b.id)) return no('Cần có quản lý ở chi nhánh này.')
      b.delegated = !!a.on
      return ok(b.delegated ? 'Quản lý sẽ tự tuyển người còn thiếu và chỉnh lương theo chính sách.' : undefined)
    }
    case 'renameBranch': {
      const b = myBranch(a.branch)
      const name = String(a.name ?? '').trim().slice(0, 22)
      if (!b || !name) return no('Tên không hợp lệ.')
      b.name = name
      return ok()
    }
    case 'equip': {
      const b = myBranch(a.branch)
      if (!b) return no('Không tìm thấy chi nhánh.')
      if (!open) return equip(state, p, b, a.equip)
      if (!['kitchen', 'tables', 'decor'].includes(a.equip)) return no('Không có loại thiết bị này.')
      const queued = p.plans.filter((x) => x.kind === 'equip' && x.branch === b.id && x.equip === a.equip).length
      if (b.equip[a.equip] + queued >= CONFIG.equipment.maxLevel) return no('Đã đạt cấp cao nhất.')
      return addPlan(p, { kind: 'equip', branch: b.id, equip: a.equip })
    }
    case 'buyLot': {
      const l = lotOf(a.lot)
      if (!l) return no('Không có lô này.')
      if (open) {
        const why = whyNoBuy(state, p, l)
        return why && !why.startsWith('Không đủ tiền') ? no(why) : addPlan(p, { kind: 'land', lot: l.id })
      }
      return buyLot(state, p, l)
    }
    case 'sellLot': {
      const l = lotOf(a.lot)
      if (!l || l.owner !== p.id) return no('Bạn không sở hữu lô này.')
      if (open) return no('Chỉ bán đất khi đóng cửa.')
      if (l.start) return no('Không thể bán lô khởi đầu.')
      if (state.takeovers.some((t) => t.lot === l.id)) return no('Lô đang bị đề nghị thâu tóm.')
      if (l.building === 'branch') return no('Hãy đóng cửa chi nhánh trước khi bán đất.')
      const money = Math.round(landPrice(state, l) * CONFIG.land.sellBack + l.invested * CONFIG.buildingEffect.demolishRefund)
      p.cash += money
      l.owner = null
      l.building = null
      l.invested = 0
      refitAll(state, p.id)
      dropCache(state)
      return ok(`Đã bán lô đất, nhận ${xu(money)}.`)
    }
    case 'build': {
      const l = lotOf(a.lot)
      if (!l) return no('Không có lô này.')
      if (!CONFIG.buildings[a.building]) return no('Không có công trình này.')
      if (open) {
        const why = whyNoBuild(state, p, l, a.building)
        const planned = p.plans.some((x) => x.kind === 'land' && x.lot === l.id)
        if (why && !why.startsWith('Không đủ tiền') && !(planned && l.owner === null)) return no(why)
        return addPlan(p, { kind: 'build', lot: l.id, building: a.building })
      }
      return build(state, p, l, a.building)
    }
    case 'demolish': {
      const l = lotOf(a.lot)
      if (!l || l.owner !== p.id || !l.building) return no('Không có công trình để phá.')
      if (open) return no('Chỉ phá công trình khi đóng cửa.')
      if (l.start) return no('Không thể phá quán đầu tiên.')
      if (state.takeovers.some((t) => t.lot === l.id)) return no('Lô đang bị đề nghị thâu tóm.')
      const b = state.branches.find((x) => x.lot === l.id)
      if (b) {
        const home = branchesOf(state, p.id).find((x) => x !== b)
        for (const s of p.staff) if (s.branchId === b.id && home) s.branchId = home.id
        if (!home) p.staff = p.staff.filter((s) => s.branchId !== b.id)
        state.branches = state.branches.filter((x) => x !== b)
      }
      const money = Math.round(l.invested * CONFIG.buildingEffect.demolishRefund)
      p.cash += money
      l.building = null
      l.invested = 0
      refitAll(state, p.id)
      dropCache(state)
      return ok(`Đã phá công trình, thu lại ${xu(money)}.`)
    }
    case 'cancelPlan':
      if (!isInt(a.index) || !p.plans[a.index]) return no('Không có kế hoạch này.')
      p.plans.splice(a.index, 1)
      return ok()
    case 'bid':
    case 'maxBid': {
      const x = state.auctions.find((q) => q.id === a.auction)
      if (!x) return no('Phiên đấu giá đã kết thúc.')
      const err = a.type === 'bid' ? placeBid(state, x, p, a.amount) : setMaxBid(state, x, p, a.amount)
      return err ? no(err) : ok()
    }
    case 'takeover': {
      const l = lotOf(a.lot)
      if (!l) return no('Không có lô này.')
      if (open) return no('Chỉ thâu tóm khi đóng cửa.')
      const err = startTakeover(state, p, l)
      return err ? no(err) : ok('Đã gửi đề nghị thâu tóm. Chủ lô có 30 giây để giữ đất.')
    }
    case 'defend': {
      const t = state.takeovers.find((x) => x.id === a.takeover && x.defender === p.id)
      if (!t) return no('Đề nghị này đã kết thúc.')
      const err = resolveTakeover(state, t, !!a.keep)
      return err ? no(err) : ok()
    }
    case 'borrow': {
      const room = creditLimit(state, p) - p.debt
      if (!isInt(a.amount) || a.amount <= 0) return no('Số tiền không hợp lệ.')
      if (a.amount > room) return no(`Ngân hàng chỉ cho vay thêm ${xu(Math.max(0, room))}.`)
      p.debt += a.amount
      p.cash += a.amount
      return ok(`Đã vay ${xu(a.amount)}.`)
    }
    case 'repay': {
      const v = Math.min(a.amount, p.debt)
      if (!isInt(a.amount) || v <= 0) return no('Số tiền không hợp lệ.')
      if (available(state, p) < v) return no('Không đủ tiền để trả nợ.')
      p.debt -= v
      p.cash -= v
      return ok(`Đã trả ${xu(v)}.`)
    }
    default:
      return no('Lệnh không hợp lệ.')
  }
}

/** Nhân viên rời đi giữa chừng: trả việc đang làm lại cho người khác */
export function releaseTask(state: GameState, s: Staff) {
  const t = s.task
  s.task = null
  if (!t) return
  const b = state.branches.find((x) => x.id === s.branchId)
  if (!b) return
  if (t.kind === 'clean') {
    if (b.tables[t.target]) b.tables[t.target]!.claimed = false
    return
  }
  const c = b.customers.find((x) => x.id === t.target)
  if (!c) return
  c.claimed = false
  if (t.kind === 'cook') c.food = 'queued'
  if (t.kind === 'serve') c.food = 'ready'
}
export { minNextBid }
