import { CONFIG } from '../config.ts'
import { CUISINES, DISH, DISHES, isSnack, SNACKS } from '../data/dishes.ts'
import { isInvest, isGear, ITEM, nextTier, SHOP } from '../data/shop.ts'
import { SKILL, skillsOf } from '../data/skills.ts'
import type { Action, ActionResult, BuildingType, GameState, Player, Role, ShopKind } from '../types.ts'
import { viewFor, type ClientView, type LotView, type MyBranch, type MyStaff } from '../view.ts'
import { applyAction, itemCost, upgradeCost } from './actions.ts'
import { lendable, loanRate } from './bank.ts'
import { fairPrice, goodScale, projectWeight, takeawayIncome } from './city.ts'
import { bestLayout, chainOf, decorGain, demandMap, fitCurve, GUESTS, levelOf, marginOf, matureShop, menuMargin, menuSum, storeyPlan, sumMargin, upgradeGain, wantOf } from './estimate.ts'
import { isSpecial, neighbors } from './land.ts'
import { decorMax, tableCap } from './layout.ts'
import { CHAIN, criticOdds, marketerMax, promoCost, promoOf, promoPower, promoSkill, whyNoPromo } from './marketing.ts'
import { costMul, dishCost } from './pace.ts'
import { startLevel, bestMenu, dishFits, dishLock, starCost, starterMenu } from './progress.ts'
import { rnd, rndInt } from './rng.ts'
import { thinkSmall } from './smallAi.ts'
import { enhanceCost, enhanceRate, MAX_RARITY, staffSpeed, starUpCost } from './staff.ts'

/**
 * Máy chơi. Máy chỉ nhìn `ClientView` (giống hệt dữ liệu gửi cho người) và chỉ hành động qua `applyAction`,
 * nên không thể gian lận tiền, tỉ lệ đập thẻ hay xem thông tin ẩn.
 */
interface Ctx {
  v: ClientView
  act: (a: Action) => ActionResult
  refresh: () => ClientView
  rand: () => number
  level: (typeof CONFIG.ai.levels)[keyof typeof CONFIG.ai.levels]
  bias: { land: number; care: number; talent: number; raid: number; debt: number }
  /** 1 ở ván chuẩn, nhỏ dần ở ván dài */
  calm: number
  smart: boolean
  /** bàn hoặc bếp của quán mình, món cấp thấp trước */
  gear: (branch: number, group: 'ban' | 'bep') => { id: number; t: string }[]
}

const cash = (v: ClientView) => Math.floor(v.me.cash) - v.me.committed
const daysLeft = (v: ClientView) => (v.totalDays ? v.totalDays - v.day + (v.phase === 'open' ? 1 : 0) : 60)
const noisy = (c: Ctx, x: number) => x * (1 + (c.rand() * 2 - 1) * c.level.noise)
const D = CONFIG.demand

const variety = (n: number) => 1 + D.menuVarietyBonus * (n - 4)
const lotOf = (v: ClientView, b: MyBranch) => v.lots[b.lot]!
const lostOf = (b: MyBranch) => Object.values(b.stats.lost).reduce((a, n) => a + n, 0)

// ---------- mở cửa: nhân sự, thực đơn, giá ----------

function wantedStaff(b: MyBranch, mine: MyStaff[]): Record<Role, number> {
  const fresh = b.stats.groups + lostOf(b) < 6
  const today = fresh ? b.yesterdayGroups : Math.max(b.yesterdayGroups, b.stats.groups)
  const q = Math.max(8, Math.min(b.tables * 6.5, today * 1.15))
  const avg = (r: Role) => {
    const l = mine.filter((x) => x.role === r)
    return l.length ? l.reduce((a, x) => a + staffSpeed(x), 0) / l.length : 1.15
  }
  const n = (sec: number, r: Role) => Math.ceil((q * sec) / (avg(r) * 120 * 0.78) - 0.15)
  const stove = b.stoves.reduce((a, x) => a + x, 0) / Math.max(1, b.stoves.length)
  const time = b.menu.reduce((a, d) => a + DISH[d]!.time, 0) / Math.max(1, b.menu.length)
  const chef = Math.max(1, Math.min(b.stoves.length, n((time * 1.32) / stove, 'chef')))
  const waiter = Math.max(1, n(5.6, 'waiter'))
  const cleaner = q > 9 ? Math.max(1, n(4.9, 'cleaner')) : 0
  const cashier = q > 16 ? Math.max(1, n(2.6, 'cashier')) : 0
  return { chef, waiter, cleaner, cashier, manager: chef + waiter + cleaner + cashier >= 7 ? 1 : 0, marketer: 0 }
}

function hire(c: Ctx) {
  const v = c.v
  const byBranch = new Map<number, MyStaff[]>(v.branches.map((b) => [b.id, []]))
  for (const s of v.me.staff) byBranch.get(s.branchId)?.push(s)
  const pendingRole = new Set<string>()
  for (const b of v.branches) {
    const mine = byBranch.get(b.id)!
    const want = wantedStaff(b, mine)
    const have: Record<Role, number> = { chef: 0, waiter: 0, cleaner: 0, cashier: 0, manager: 0, marketer: 0 }
    for (const s of mine) have[s.role]++
    let total = mine.length
    // có quản lý thì giao việc và nghe gợi ý đổi người khi đủ tiền; máy giữ ít tiền mặt nên vẫn tự tuyển thêm, không chờ quỹ lương của quản lý
    if (c.smart && have.manager && !b.delegated) c.act({ type: 'delegate', branch: b.id, on: true })
    const tip = b.managerTip
    if (tip && cash(v) > tip.wage * 6 + v.me.wages) c.act({ type: 'hire', candidate: tip.candidate, branch: b.id, wage: tip.wage, replace: tip.staff })
    for (const role of ['chef', 'waiter', 'cleaner', 'cashier', 'manager', 'chef', 'waiter', 'cleaner', 'chef', 'waiter', 'cashier', 'chef'] as Role[]) {
      if (have[role] >= want[role] || pendingRole.has(`${b.id}${role}`)) continue
      if (total >= b.staffCap) {
        const extra = mine.filter((s) => have[s.role] > want[s.role] && s.role !== role && s.invested < 200).sort((x, y) => staffSpeed(x) - staffSpeed(y))[0]
        if (!extra || !c.act({ type: 'fire', staff: extra.id }).ok) break
        have[extra.role]--
        total--
      }
      const budget = Math.max(cash(v), 220)
      const pick = v.market
        .filter((m) => m.role === role && m.myOffer === null && m.ask * 3 + v.me.wages * 0.3 < budget)
        .map((m) => ({ m, score: noisy(c, (staffSpeed(m) ** (1.35 + (c.bias.talent - 1) * 1.2)) / (m.ask / CONFIG.staff.baseWage[role]) ** 0.7) }))
        .sort((x, y) => y.score - x.score)[0]
      if (!pick) continue
      const m = pick.m
      const wage = Math.min(Math.floor(m.fair * 2.5), Math.max(m.ask, Math.round(m.fair * (m.rivals > 0 ? 1.08 + 0.1 * c.bias.talent : 1.02))))
      if (c.act({ type: 'hire', candidate: m.id, branch: b.id, wage }).ok) {
        have[role]++
        total++
        m.myOffer = wage
        if (role !== 'manager') pendingRole.add(`${b.id}${role}${have[role]}`)
      }
    }
    // giảm biên chế nếu dư
    for (const role of ['chef', 'waiter', 'cleaner', 'cashier'] as Role[]) {
      if (have[role] <= want[role]) continue
      const worst = mine.filter((s) => s.role === role && s.load < 0.42).sort((x, y) => staffSpeed(x) + x.invested / 500 - staffSpeed(y) - y.invested / 500)[0]
      if (worst && mine.length > 2 && c.act({ type: 'fire', staff: worst.id }).ok) total--
    }
  }
  // mời nhân viên bất mãn của đối thủ
  if (c.bias.talent > 1.1 || c.rand() < 0.15)
    for (const s of v.poachable) {
      if (s.myOffer !== null || s.rarity < 2 || s.need + s.fee > cash(v) * 0.25) continue
      const b = v.branches.find((x) => byBranch.get(x.id)!.length < x.staffCap)
      if (b) c.act({ type: 'poach', staff: s.id, branch: b.id, wage: Math.ceil(s.need * 1.05) })
    }
}

/** Người tiếp thị: đủ quán cho họ làm thì mới tuyển, chọn người đáng tiền nhất */
function hireMarketer(c: Ctx) {
  const v = c.v
  if (v.me.locks.tiepThi) return
  const have = v.me.staff.filter((s) => s.role === 'marketer').length + v.market.filter((m) => m.role === 'marketer' && m.myOffer !== null).length
  if (have >= marketerMax(v.branches.length)) return
  // việc đang chờ: quán sắp đủ điều kiện được chấm, quán có khách mà bàn còn trống
  const jobs = v.branches.filter((b) => (!isSnack(b.kind) && !b.recognized && b.level >= CONFIG.shop.recognize.level - 2) || (b.yesterdayGroups > 15 && !!b.lastFull && b.lastFull[0] < 0.8)).length
  if (jobs <= have * 3) return
  const pick = v.market
    .filter((m) => m.role === 'marketer' && m.myOffer === null && m.ask * 6 + v.me.wages * 0.3 < cash(v))
    .map((m) => ({ m, score: noisy(c, (0.3 + promoSkill(m)) / (m.ask / CONFIG.staff.baseWage.marketer) ** 0.6) }))
    .sort((x, y) => y.score - x.score)[0]?.m
  if (pick) c.act({ type: 'hire', candidate: pick.id, branch: CHAIN, wage: Math.max(pick.ask, Math.round(pick.fair * (pick.rivals ? 1.08 : 1.02))) })
}

/** Mỗi người tiếp thị rảnh: đón nhà phê bình khi dễ đạt, quảng bá quán còn trống bàn, không thì chăm danh tiếng */
function promos(c: Ctx) {
  const v = c.v
  for (const s of v.me.staff) {
    if (s.role !== 'marketer' || promoOf(v.me, s.id)) continue
    const day = v.day + 1
    const list: { gain: number; a: Action }[] = []
    for (const b of v.branches) {
      const m = marginOf(v, b)
      const add = (kind: 'pheBinh' | 'quangBa' | 'danhTieng', worth: (k: ReturnType<typeof promoPower>) => number) => {
        const cost = promoCost(v, s, kind)
        if (cost > cash(v) - v.me.wages || whyNoPromo(v, v.me, s, b, kind, day)) return
        const gain = worth(promoPower(s, kind)) - cost
        if (gain > 0) list.push({ gain, a: { type: 'startPromo', kind, staff: s.id, branch: b.id, day } })
      }
      const served = b.yesterdayGroups * GUESTS
      add('pheBinh', (k) => {
        const odds = criticOdds(b.recent, k.sat)
        return odds && odds.chance > (c.smart ? 0.5 : 0.25) ? odds.chance * served * 40 * c.bias.care : 0
      })
      // bàn càng kín thì khách kéo thêm càng ít ngồi được
      const free = b.lastFull ? Math.max(0, Math.min(1, (0.97 - b.lastFull[0]) / 0.3)) : 0
      add('quangBa', (k) => served * k.demand * free * m * k.days)
      const last = b.recent[b.recent.length - 1]
      add('danhTieng', (k) => (last ? Math.max(0, last.sat * 5 - b.reputation) * k.rep * served * m * 0.12 * k.days * (b.recognized || isSnack(b.kind) ? 1 : 1.6) : 0))
    }
    const top = list.sort((x, y) => y.gain - x.gain)[0]
    if (top && c.act(top.a).ok) c.refresh()
  }
}

function wages(c: Ctx) {
  for (const s of c.v.me.staff) {
    let mul = c.bias.talent > 1.1 ? 1.03 : 1
    if (s.mood < 55) mul += 0.08
    if (s.mood < 42) mul += 0.12
    if (c.v.me.cash < 0) mul = 0.95
    const w = Math.round(s.fair * mul)
    if (Math.abs(w - s.wage) >= 2 && (w > s.wage || s.wage > s.fair * 1.2 || c.v.me.cash < 0)) c.act({ type: 'setWage', staff: s.id, wage: w })
  }
}

function menus(c: Ctx) {
  const v = c.v
  for (const b of v.branches) {
    const best = bestMenu(v.me, b)
    if (best.length !== b.menu.length || best.some((d) => !b.menu.includes(d))) c.act({ type: 'autoMenu', branch: b.id })
    // ô skill mới mở thì chọn skill có ích nhất
    const last = b.stats.groups > 5 ? lostOf(b) / b.stats.groups : 0
    const use = b.tables ? b.yesterdayGroups / (b.tables * 4.2) : 0
    // giá xoay quanh mức khách ở khu này thấy vừa phải
    const fair = fairPrice(lotOf(v, b).income)
    let want = b.stats.groups + b.yesterdayGroups < 30 && Math.abs(b.priceMul - 1) < 0.01 ? Math.max(0.9, fair) : b.priceMul
    if (last > 0.18 && use > 0.9) want += 0.05
    else if (use < 0.5) want -= 0.05
    want = Math.min(fair * 1.35, Math.max(fair * 0.9, want))
    if (Math.abs(want - b.priceMul) > 0.02 && c.rand() > c.level.noise) c.act({ type: 'setBranchPrice', branch: b.id, mul: want })
  }
}
const SKILL_WISH: Record<Role, string[]> = {
  chef: ['neoNem', 'daoThot', 'tietKiem', 'monNuoc', 'monNuong', 'nauDoan', 'trinhBay', 'monBot'],
  waiter: ['kheoNoi', 'moiMon', 'bungKheo', 'ghiNhanh', 'nhoKhach', 'daNang', 'yeuTre', 'deoDai'],
  cleaner: ['sachBong', 'lauNhanh', 'banLon', 'phanLoai', 'giuDo', 'nhanhNhen', 'benSuc', 'tuHoc'],
  cashier: ['nuCuoi', 'tienTip', 'theThanhVien', 'gacCua', 'tinhNhanh', 'soSach', 'thuDoan', 'sangDa'],
  manager: ['lanhDao', 'quanKho', 'quangBa', 'dieuPhoi', 'khichLe', 'truyenNghe', 'xayDung', 'tietKiemDien'],
  marketer: ['toRoi', 'giuNhiet', 'keChuyen', 'truyenLua', 'matCa', 'hauCan', 'giuSuc', 'hocHoi'],
}
function skills(c: Ctx) {
  for (const s of c.v.me.staff) {
    if (s.skills.length >= s.slots) continue
    // skill dùng chung thì tránh trùng với đồng nghiệp cùng quán
    const mates = new Set(c.v.me.staff.filter((x) => x.branchId === s.branchId).flatMap((x) => x.skills))
    const free = SKILL_WISH[s.role].filter((k) => !s.skills.includes(k))
    const k = free.find((x) => !mates.has(x) || !('sat' in SKILL[x]!.fx || 'demand' in SKILL[x]!.fx || 'patience' in SKILL[x]!.fx || 'bill' in SKILL[x]!.fx)) ?? free[0] ?? skillsOf(s.role).find((x) => !s.skills.includes(x.id))?.id
    if (k) c.act({ type: 'learnSkill', staff: s.id, skill: k })
  }
}

// ---------- đóng cửa: đầu tư ----------

interface Idea {
  /** những việc cùng khóa thì mỗi lượt chỉ làm một */
  key: string
  cost: number
  /** tiền phải có ngay; phần còn lại của `cost` sắm dần sau */
  pay?: number
  /** lợi thêm mỗi ngày */
  gain: number
  /** phần tiền không lấy lại được tính vào tài sản */
  sunk: number
  run: () => ActionResult
}

type Demand = ReturnType<typeof demandMap>
/** Hướng mở quán hợp nhất ở lô này: lời mỗi ngày và tổng vốn (xây và sắm thêm đồ) */
function bestShop(c: Ctx, l: LotView, dm: Demand) {
  const v = c.v
  const rep = CONFIG.start.reputation + Math.max(0, v.me.reputation - CONFIG.start.reputation) * CONFIG.reputation.inherit + 0.6
  // còn nhiều ngày thì quán kịp lên cấp để bán món đúng tầm khu
  const grown = Math.min(0.75, Math.max(0, (daysLeft(v) - 8) / (v.paceDays * 0.7)))
  const like = goodScale(l.income)
  const lv = startLevel(v.branches.map((b) => b.level))
  let best: { shop: ShopKind; type: BuildingType; gain: number; cost: number } | null = null
  let top = -Infinity
  for (const shop of [...CUISINES, ...SNACKS] as ShopKind[]) {
    const snack = isSnack(shop)
    const owned = v.me.owned.filter((d) => dishFits({ kind: shop }, d) && DISH[d]!.scale !== 'sangTrong' && (lv >= CONFIG.shop.scaleLevel.trungLuu || DISH[d]!.scale !== 'trungLuu'))
    const known = owned.filter((d) => DISH[d]!.scale !== 'coBan').length
    // hướng mới thì phải học thêm món từ đầu
    const learn = snack ? 150 : Math.max(0, 6 - known) * 130 * costMul(v)
    const menu = snack ? starterMenu(shop) : owned
    const m = snack ? menuMargin(menu, l) * 1.25 : Math.max(menuMargin(menu, l), 11)
    const g = Math.min(dm(l, shop, { reputation: rep, level: lv + 3, stars: 0, menu: snack ? 6 : 6 + Math.floor(lv / 2), price: 1, fit: fitCurve(menu, l) }), (snack ? 24 : 30 + lv * 2) * (CONFIG.customers.turns[snack ? 'phu' : like] / 5))
    const W = CONFIG.staff.baseWage
    const wages = W.chef + W.waiter + g * 3.6 * (snack ? 0.7 : 1) + CONFIG.shop.chainUpkeep * chainOf(v) * (snack ? CONFIG.shop.snackChain : 1)
    let gain = g * GUESTS * m * 0.8 - wages - CONFIG.shop.upkeepBase - 8
    if (!snack && grown > 0) gain += (Math.max(gain, matureShop(v, l, shop, like, dm).gain * 0.8) - gain) * grown
    const cost = v.buildCosts[snack ? 'snack' : 'branch'] + learn + g * 22 * costMul(v)
    // lời ngang nhau thì mở loại quanh đây còn ít, để phố có đủ kiểu quán
    let same = 0
    for (const s of v.lots) if (s.shop?.kind === shop) same += Math.abs(s.x - l.x) + Math.abs(s.y - l.y) <= D.nearDistance + 1 ? 0.05 : 0.01
    const score = (gain / cost) * (gain > 0 ? 1 / (1 + same) : 1)
    if (score > top) {
      top = score
      best = { shop, type: snack ? 'snack' : 'branch', gain, cost }
    }
  }
  return best!
}

function servedBy(v: ClientView, l: LotView): MyBranch | null {
  let best: MyBranch | null = null
  let bd = 99
  for (const b of v.branches) {
    const x = v.lots[b.lot]!
    const d = Math.abs(x.x - l.x) + Math.abs(x.y - l.y)
    if (d < bd) {
      bd = d
      best = b
    }
  }
  return best
}
const spare = (b: MyBranch) => Math.max(0, b.tables * 5 - b.stats.groups) * GUESTS
function extraGain(c: Ctx, b: MyBranch, type: BuildingType, l: LotView): number {
  const v = c.v
  const m = marginOf(v, b)
  const up = CONFIG.buildings[type].upkeep
  switch (type) {
    case 'kitchen':
      return b.extras.kitchen >= 2 ? -1 : Math.min(b.stats.lost.bep * 0.8, 18) * m - up
    case 'parking':
      return b.extras.parking >= 2 ? -1 : Math.min(b.stats.served * 0.15, spare(b)) * m * 0.8 - up
    case 'garden':
      return b.extras.garden >= 2 ? -1 : (Math.min(b.stats.served * 0.09, spare(b) + 2) * m + 8) * c.bias.care - up
    case 'takeaway':
      return b.extras.takeaway >= 2 ? -1 : takeawayIncome(l) * (b.reputation / 3) - up
    case 'school':
      return v.me.school ? -1 : v.me.staff.length * 4 * c.bias.talent - up
    default:
      return 0
  }
}
const EXTRA: BuildingType[] = ['kitchen', 'parking', 'garden', 'takeaway', 'school']

function bestBuilding(c: Ctx, l: LotView, dm: Demand): { type: BuildingType; shop?: ShopKind; gain: number; cost: number } {
  const v = c.v
  let best: { type: BuildingType; shop?: ShopKind; gain: number; cost: number } = { type: 'garden', gain: -1, cost: 1 }
  if (v.me.zoneLock[l.zone]) return best
  if (!v.me.branchLock) best = bestShop(c, l, dm)
  const b = servedBy(v, l)
  if (b)
    for (const t of EXTRA) {
      const gain = extraGain(c, b, t, l)
      const cost = v.buildCosts[t]
      if (gain / cost > best.gain / best.cost) best = { type: t, gain, cost }
    }
  return best
}

export const adjacentLots = (v: ClientView, you: number, free: boolean) =>
  v.lots.filter((l) => (free ? l.owner === null && !isSpecial(l.zone) : l.owner !== null && l.owner !== you && v.players[l.owner]!.small === null) && ((free && l.zone === 'ngoaiO' && !v.players[you]!.lots) || neighbors(l.id).some((n) => v.lots[n]!.owner === you)))

/** Lợi kỳ vọng mỗi ngày từ các dự án đã công bố quanh lô, tính theo khả năng thành ghi trong tin */
function projectGain(v: ClientView, l: LotView) {
  let g = 0
  for (const p of v.projects) {
    if (p.status !== 'tin' && p.status !== 'dangLam') continue
    const w = projectWeight(p, l.x, l.y)
    if (!w || v.day + 2 > (v.totalDays || Infinity)) continue
    const [d, i] = CONFIG.projects.defs[p.type].after
    const up = (1 + d * w) ** CONFIG.city.priceDensityExp * (1 + (i * w) / l.income) ** CONFIG.city.priceIncomeExp - 1
    g += (l.price * up * (p.status === 'tin' ? p.chance / 100 : 1)) / Math.max(10, daysLeft(v))
  }
  return g
}
/** Lãi mỗi ngày nhờ đất tăng giá, sau thuế */
function landDrift(v: ClientView, l: LotView) {
  const r = Math.min(CONFIG.pace.maxRatio, Math.max(CONFIG.pace.minRatio, v.paceDays / CONFIG.time.referenceDays))
  const mine = v.players[v.you]!.lots
  return (CONFIG.zones[l.zone].price * CONFIG.land.growthAtEnd * r ** CONFIG.pace.landEndExp) / v.paceDays + (l.price * l.trend * 0.7) / Math.max(6, daysLeft(v)) + projectGain(v, l) - l.price * CONFIG.land.taxRate * (1 + CONFIG.land.taxPerExtraLot * mine)
}

const fitAt = (menu: string[], l: LotView) => fitCurve(menu, l)[levelOf(l.income)]!
/** Món nên học tiếp cho mỗi hướng đang bán */
function dishIdeas(c: Ctx, list: Idea[]) {
  const v = c.v
  for (const kind of new Set(v.branches.map((b) => b.kind))) {
    const shops = v.branches.filter((b) => b.kind === kind)
    let best: { id: string; gain: number; cost: number } | null = null
    const base = shops.map((b) => {
      const menu = bestMenu(v.me, b)
      const at = lotOf(v, b)
      const sum = menuSum(menu, at)
      let low = menu[0]!
      for (const id of menu) if (DISH[id]!.price < DISH[low]!.price) low = id
      const full = menu.length >= b.menuSlots
      return { b, at, sum, drop: full ? low : undefined, fit: menu.length ? fitAt(menu, at) : 1, menu, next: variety(full ? menu.length : menu.length + 1), value: sumMargin(sum, at) * variety(menu.length) }
    })
    // chỉ xét vài món vừa túi tiền nhất ở mỗi quy mô
    const pool = DISHES.filter((d) => d.cuisine === kind && !v.me.owned.includes(d.id) && shops.some((b) => !dishLock(b, d)))
    for (const d of pool) {
      const cost = dishCost(v, d.id)
      if (cost > Math.max(400, cash(v) * 2)) continue
      let gain = 0
      for (const x of base) {
        if (dishLock(x.b, d)) continue
        gain += Math.max(8, x.b.stats.served) * ((sumMargin(x.sum, x.at, d.id, x.drop) * x.next * fitAt([...x.menu, d.id], x.at)) / x.fit - x.value)
      }
      gain *= 0.75 * c.bias.care
      if (!best || gain / (cost + 40) > best.gain / (best.cost + 40)) best = { id: d.id, gain, cost }
    }
    if (best) {
      const id = best.id
      list.push({ key: `mon${kind}`, cost: best.cost, gain: best.gain, sunk: 1, run: () => c.act({ type: 'buyDish', dish: id }) })
    }
  }
}

/** Lợi khi một người nhanh thêm `speed` lần và (đầu bếp) nấu ngon thêm `quality` */
function talentGain(c: Ctx, b: MyBranch, s: MyStaff, speed: number, quality: number, mates: number) {
  const m = marginOf(c.v, b)
  const lost = s.role === 'chef' ? b.stats.lost.bep : s.role === 'waiter' ? b.stats.lost.goiMon + b.stats.lost.bung : s.role === 'cleaner' ? b.stats.lost.don : s.role === 'cashier' ? b.stats.lost.thuNgan * 0.3 : 0
  const guests = b.stats.served
  let g = Math.min((lost * 0.8) / mates, (guests * speed) / mates) * m + s.wage * speed * (mates > 1 ? 0.7 : 0.15) * s.load + guests * m * speed * 0.03
  // món ngon hơn thì danh tiếng tăng, khách đông hơn
  g += Math.min((guests * quality * 0.95) / mates, spare(b) + 3) * m
  if (s.role === 'manager') g += guests * m * speed * 0.04
  return g
}

function staffIdeas(c: Ctx, list: Idea[]) {
  const v = c.v
  // người tiếp thị giỏi thêm thì chương trình nào cũng mạnh hơn
  const shop = v.branches.reduce((a, b) => Math.max(a, b.stats.served * marginOf(v, b)), 0)
  for (const s of v.me.staff) {
    if (s.role !== 'marketer') continue
    const up = (next: typeof s, cost: number, key: string, a: Action) => list.push({ key, cost, gain: (promoSkill(next) - promoSkill(s)) * shop * 0.12 * c.bias.talent, sunk: 1, run: () => c.act(a) })
    if (s.level < CONFIG.staff.maxLevel && s.trainedDay !== v.day) up({ ...s, level: s.level + 0.5 }, s.trainCost, `hoc${s.id}`, { type: 'train', staff: s.id })
    if (!v.me.locks.nangSao && s.star < CONFIG.staff.maxStar) up({ ...s, star: s.star + 1 }, starUpCost(v, s), `nv${s.id}`, { type: 'starUp', staff: s.id })
  }
  const byId = new Map(v.branches.map((b) => [b.id, b]))
  const S = CONFIG.staff
  const roleCount = new Map<string, number>()
  for (const s of v.me.staff) roleCount.set(`${s.branchId}${s.role}`, (roleCount.get(`${s.branchId}${s.role}`) ?? 0) + 1)
  for (const s of v.me.staff) {
    const b = byId.get(s.branchId)
    if (!b || !b.stats.groups) continue
    const mates = roleCount.get(`${s.branchId}${s.role}`)!
    if (s.level < S.maxLevel && s.trainedDay !== v.day && s.load > 0.25)
      list.push({ key: `hoc${s.id}`, cost: s.trainCost, gain: talentGain(c, b, s, 0.07 * 0.5, s.role === 'chef' ? S.levelStep * 0.09 : 0, mates) * c.bias.talent, sunk: 1, run: () => c.act({ type: 'train', staff: s.id }) })
    if (v.me.locks.nangSao) continue
    // coi cả đoạn đường tới bậc sau là một khoản đầu tư
    let path = 0
    for (let k = s.star; k < S.maxStar; k++) path += starUpCost(v, { rarity: s.rarity, star: k })
    let gain = talentGain(c, b, s, 0.04 * (S.maxStar - s.star), s.role === 'chef' ? 0.012 * (S.maxStar - s.star) : 0, mates)
    let step = s.star < S.maxStar ? starUpCost(v, s) : 0
    if (s.rarity < MAX_RARITY) {
      let expect = 0
      let miss = 1
      for (let f = s.fails; miss > 0.01; f++) {
        expect += miss
        miss *= 1 - enhanceRate(s.rarity, f)
      }
      const card = enhanceCost(v, s.rarity)
      path += expect * card
      gain += talentGain(c, b, s, 0.2, s.role === 'chef' ? CONFIG.satisfaction.qualityRarity : 0, mates) - s.wage * 0.1
      if (!step) step = card
    }
    if (!path || !step) continue
    const share = step / path
    list.push({ key: `nv${s.id}`, cost: step, gain: gain * share * c.bias.talent, sunk: 1, run: () => c.act(s.star < S.maxStar ? { type: 'starUp', staff: s.id } : { type: 'enhance', staff: s.id }) })
  }
}

/** Đã bày kín kiểu đang dùng thì xem khu này hợp kiểu nào hơn; mỗi quán vài ngày mới xét lại một lần để không đổi qua đổi lại */
function restyle(c: Ctx, b: MyBranch, dm: Demand) {
  const v = c.v
  if (!c.smart || (v.day + b.id) % 4 || b.stats.groups + b.yesterdayGroups < 20) return
  // mỗi lần xét một tầng
  const f = Math.floor((v.day + b.id) / 4) % b.storeys
  const { style, tables } = b.halls[f]!
  if (style === null || tables < tableCap(b.room, 2)) return
  const cost = itemCost(v, 'banVuong')
  const { gains } = bestLayout(v, b, f, wantOf(v, b, dm))
  // bàn phải mua thêm tính vào dần trong 12 ngày
  const net = gains.map((g, k) => g - (Math.max(0, tableCap(b.room, k) - tables) * cost) / 12)
  const top = net.indexOf(Math.max(...net))
  if (top !== style && net[top]! > net[style]! * 1.05) c.act({ type: 'autoLayout', branch: b.id, style: top, floor: f })
}

function branchIdeas(c: Ctx, list: Idea[], dm: Demand) {
  const v = c.v
  if (v.me.locks.cuaHang) return
  const H = CONFIG.shop
  // dồn sức đưa quán tốt nhất lên sao
  const best = v.branches.filter((b) => !isSnack(b.kind) && b.stars < CONFIG.shop.star.max).sort((x, y) => y.stars - x.stars || y.level - x.level || y.room - x.room)[0]
  for (const b of v.branches) {
    restyle(c, b, dm)
    const m = marginOf(v, b)
    const L = b.stats.lost
    const key = `do${b.id}`
    // đầu bếp bận kín thì khách ngồi chờ món mà giữ bàn: thiếu bàn thật ra là thiếu bếp
    const cooks = v.me.staff.filter((s) => s.branchId === b.id && s.role === 'chef')
    const busy = cooks.reduce((a, s) => a + s.load, 0) / Math.max(1, cooks.length)
    const tight = Math.max(0, Math.min(1, (busy - 0.72) / 0.2))
    // quán đông thì khách ngại vào nên không hiện trong số khách bỏ về: ước tính phần khách ẩn đó
    const want = wantOf(v, b, dm)
    const hidden = Math.max(0, want * 0.8 - b.stats.groups) * GUESTS * (b.stats.groups > b.tables * 3.2 ? 1 : 0.3)
    const lostSeat = Math.max(L.ban + L.don * 0.3, hidden * 0.7) * (1 - 0.75 * tight)
    const pick = b.level >= 3 && b.tables % 5 === 4 ? 'banDai' : b.bigTable && b.tables % 3 === 0 ? 'banGo' : 'banVuong'
    const family = b.bigTable ? 0 : b.stats.served * 0.3
    if (b.tables < b.tableMax)
      list.push({
        key, cost: itemCost(v, pick), gain: (Math.min(lostSeat * 0.8, 9) + Math.min(family, 9)) * m * 0.85 - 2, sunk: 0.25,
        run: () => c.act({ type: 'buyItem', branch: b.id, item: pick }),
      })
    else if (b.room < b.roomMax && !isSnack(b.kind)) {
      const more = H.rooms[b.room + 1]!.tables - b.tables
      list.push({ key, cost: b.expandCost, gain: (Math.min(lostSeat * 0.75, more * 8) * m - H.upkeepPerRoom) * 0.8, sunk: 0.25, run: () => c.act({ type: 'expandRoom', branch: b.id }) })
    } else if (b.storeys < b.storeyMax && !isSnack(b.kind)) {
      // hết chỗ nới phòng thì lên tầng, chỉ khi bàn đã kín phần lớn thời gian
      const s = storeyPlan(v, b, want)
      if (s.packed > 0.15) list.push({ key, cost: s.cost, gain: s.gain * (1 - 0.75 * tight), sunk: 0.25, run: () => c.act({ type: 'expandRoom', branch: b.id }) })
    }
    // bếp: thêm chỗ nấu, hoặc nâng bếp chậm nhất
    const chefs = cooks.length
    const bestStove = SHOP.filter((x) => x.group === 'bep' && b.level >= (x.level ?? 1)).pop()!
    if (b.stoves.length < b.stoveMax && chefs >= b.stoves.length) {
      const stove = cash(v) > itemCost(v, bestStove.id) * 3 ? bestStove.id : 'bepDon'
      list.push({ key: `bep${b.id}`, cost: itemCost(v, stove), gain: (Math.min(L.bep * 0.75 + (L.ban + L.don) * 0.6 * tight, 16) + b.stats.served * 0.12 * tight) * m - 40, sunk: 0.25, run: () => c.act({ type: 'buyItem', branch: b.id, item: stove }) })
    }
    const slow = b.stoves[b.stoves.length - 1]!
    const old = SHOP.find((x) => x.group === 'bep' && x.speed === slow)!
    const next = nextTier(old.id)
    if (next && b.level >= (next.level ?? 1))
      list.push({
        key: `bep${b.id}`, cost: upgradeCost(v, old.id), gain: (Math.min((L.bep + (L.ban + L.don) * tight) * 0.4, 12) + b.stats.served * (next.speed! / slow - 1) * 0.08) * m, sunk: 0.35,
        run: () => {
          const i = c.gear(b.id, 'bep')[0]
          return i ? c.act({ type: 'upgradeItems', branch: b.id, ids: [i.id] }) : { ok: false, msg: '' }
        },
      })
    if (!b.starMissing.length) list.push({ key: `sao${b.id}`, cost: starCost(v, b.stars), gain: b.stats.served * (H.star.perServing + D.starPull * 0.6 * m) * c.bias.care + 25, sunk: 0, run: () => c.act({ type: 'buyStar', branch: b.id }) })
    decorIdeas(c, b, list)
  }
}

const DECOR = SHOP.filter((x) => isInvest(x.id) && !isGear(x.id))
const STYLES = SHOP.filter((x) => (x.group === 'latSan' || x.group === 'kieuTuong') && x.xu)
/** Trang trí và nâng cấp bàn ghế: chọn thứ lời nhất trên mỗi xu */
function decorIdeas(c: Ctx, b: MyBranch, list: Idea[]) {
  const v = c.v
  const H = CONFIG.shop
  if (b.yesterdayGroups < 8 || b.beauty.share >= 1) return
  let best: Idea | null = null
  const add = (i: Idea) => {
    if (i.gain > 0 && (!best || i.gain / i.cost > best.gain / best.cost)) best = i
  }
  const used = { san: 0, tuong: 0 } as Record<string, number>
  for (const id in b.decor) if (ITEM[id]!.group in used) used[ITEM[id]!.group]! += b.decor[id]!
  for (const x of DECOR) {
    if (b.level < (x.level ?? 1) || used[x.group]! >= decorMax(b.room, x.group) * b.storeys) continue
    add({ key: `dep${b.id}`, cost: itemCost(v, x.id), gain: decorGain(v, b, x.id), sunk: 0.35, run: () => c.act({ type: 'buyItem', branch: b.id, item: x.id }) })
  }
  for (const x of STYLES) {
    if (v.me.styles.some((id) => ITEM[id]?.group === x.group && ITEM[id]!.beauty)) continue
    add({ key: `dep${b.id}`, cost: x.xu!, gain: v.branches.reduce((a, q) => a + decorGain(v, q, x.id), 0), sunk: 1, run: () => c.act({ type: 'buyStyle', item: x.id }) })
  }
  const sets = c.gear(b.id, 'ban')
  const low = sets[0] && ITEM[sets[0].t]!
  const next = low && nextTier(low.id)
  if (next && b.level >= (next.level ?? 1)) {
    const lot = sets.filter((x) => ITEM[x.t]!.tier === low.tier).slice(0, 4)
    // ghế êm hơn thì bớt khách bỏ về vì chờ lâu
    const calm = (lostOf(b) * (next.comfort! - low.comfort!) * (lot.length / sets.length)) * marginOf(v, b)
    add({ key: `dep${b.id}`, cost: lot.reduce((a, x) => a + upgradeCost(v, x.t), 0), gain: upgradeGain(v, b, lot.map((x) => x.t)) + calm, sunk: 0.35, run: () => c.act({ type: 'upgradeItems', branch: b.id, ids: lot.map((x) => x.id) }) })
  }
  if (best) list.push(best)
}
/** Kiểu sàn, kiểu tường đã mua thì dùng cho mọi quán */
function dressUp(c: Ctx) {
  for (const [group, field] of [['latSan', 'floor'], ['kieuTuong', 'wall']] as const) {
    const own = c.v.me.styles.find((id) => ITEM[id]?.group === group && ITEM[id]!.beauty)
    if (own) for (const b of c.v.branches) if (!ITEM[b[field]]?.beauty) c.act({ type: 'setStyle', branch: b.id, item: own })
  }
}

function landIdeas(c: Ctx, list: Idea[], dm: Demand) {
  const v = c.v
  if (v.me.locks.banDo) return
  // lô ngon ở vài bước nữa: mua đất kề bên là để đi tới đó
  const goals: { l: LotView; gain: number }[] = []
  const buildable = !v.me.branchLock && daysLeft(v) > 7
  const front = adjacentLots(v, v.you, true)
  if (buildable && front.length) {
    const near = v.lots.filter((l) => l.owner === null && !isSpecial(l.zone) && front.some((f) => Math.abs(f.x - l.x) + Math.abs(f.y - l.y) <= 2))
    for (const l of near) goals.push({ l, gain: Math.max(0, bestShop(c, l, dm).gain) })
  }
  const step = (l: LotView) => goals.reduce((m, g) => (g.l === l ? m : Math.max(m, (g.gain * 0.45) / (1 + Math.abs(g.l.x - l.x) + Math.abs(g.l.y - l.y)))), 0)
  for (const l of v.lots) {
    if (l.owner !== v.you || l.building) continue
    const b = bestBuilding(c, l, dm)
    if (b.gain > 0) list.push({ key: 'dat', cost: b.cost, pay: v.buildCosts[b.type] * 1.15, gain: b.gain, sunk: 0.4, run: () => c.act({ type: 'build', lot: l.id, building: b.type, shop: b.shop }) })
  }
  const emptyMine = v.lots.filter((l) => l.owner === v.you && !l.building && !v.me.zoneLock[l.zone]).length
  for (const l of front) {
    if (v.auctions.some((a) => a.lot === l.id) || v.landRequests.some((r) => r.lot === l.id && r.players.includes(v.you))) continue
    if (l.price > cash(v) * 3 + 400) continue
    const b = bestBuilding(c, l, dm)
    const use = emptyMine >= 2 ? 0 : Math.max(0, b.gain)
    // đất là bàn đạp để vào vùng đông khách hơn; muốn thâu tóm thì phải có đất kề bên
    const reach = 5 * (c.bias.land - 0.4) + (emptyMine >= 2 ? 0 : Math.max(0, step(l) - use)) + (c.bias.raid >= 1 ? neighbors(l.id).filter((n) => v.lots[n]!.owner !== null && v.lots[n]!.owner !== v.you && !v.lots[n]!.start).length * 12 * c.calm : 0)
    list.push({
      key: 'dat', cost: l.price + (use > 0 ? b.cost : 0), pay: l.price + (use > 0 ? v.buildCosts[b.type] * 1.15 : 0), gain: (use + landDrift(v, l) + reach) * c.bias.land, sunk: use > 0 ? (0.4 * b.cost) / (l.price + b.cost) : 0,
      run: () => {
        if (cash(c.v) < l.price) return { ok: false, msg: '' }
        const r = c.act({ type: 'buyLot', lot: l.id })
        if (r.ok && use > 0 && c.refresh().lots[l.id]!.owner === v.you) c.act({ type: 'build', lot: l.id, building: b.type, shop: b.shop })
        return r
      },
    })
  }
}

function invest(c: Ctx, saving = 0) {
  // đang để dành cho một vụ thâu tóm hoặc phiên đấu giá thì chỉ làm những việc nhỏ
  const cap = saving ? saving * 0.15 : Infinity
  let budget = c.level.invests * (1 + v0(c) / 3)
  for (let pass = 0; pass < 4 && budget > 0; pass++) {
    const v = c.refresh()
    const left = daysLeft(v)
    const due = v.me.bank.interest
    const reserve = Math.min((v.me.wages + v.me.upkeep + v.me.tax) * (0.6 + c.level.reserve), 60 + v.me.wages) + (due.day - v.day <= 3 ? due.amount : due.amount * 0.4)
    const list: Idea[] = []
    const dm = demandMap(v)
    if (!pass) dressUp(c)
    branchIdeas(c, list, dm)
    staffIdeas(c, list)
    dishIdeas(c, list)
    landIdeas(c, list, dm)
    // tốc độ sinh lời trừ phần vốn không lấy lại được chia cho số ngày còn lại
    // đang được bà con ủng hộ thì khoản vay ưu đãi còn lại cũng là vốn làm ăn
    const aid = left > 9 ? aidRoom(c) : 0
    const spareNow = cash(v) - reserve + aid
    const income = Math.max(60, v.me.reports.slice(-3).reduce((a, x) => a + x.profit, 0) / Math.max(1, Math.min(3, v.me.reports.length)))
    // việc phải để dành nhiều ngày mới làm được thì kém hấp dẫn hơn việc làm được ngay
    const wait = (i: Idea) => 1 + CONFIG.ai.waitCost * Math.max(0, ((i.pay ?? i.cost) - spareNow) / income)
    const scored = list
      .filter((i) => i.cost <= cap && i.gain > 0)
      .map((i) => ({ i, roi: noisy(c, i.gain / Math.max(15, i.cost)) / wait(i) - (i.sunk * 1.1) / Math.max(1, left - 1) }))
      // lên sao không mất giá trị tài sản nên chỉ cần dư tiền là làm
      .filter((x) => x.roi > (x.i.key.startsWith('sao') && cash(v) > x.i.cost * 1.5 ? 0 : 0.002))
      .sort((a, b) => b.roi - a.roi)
    const done = new Set<string>()
    let have = cash(v) - reserve
    let stop = false
    // khoản ưu đãi dành cho mở quán trước, không còn chỗ mở mới dùng cho việc khác
    const shop = scored.some((x) => x.i.key === 'dat')
    for (const { i, roi } of scored) {
      if (budget <= 0 || stop) break
      if (done.has(i.key)) continue
      const pay = i.pay ?? i.cost
      if (have < pay && aid && roi > 0.01 && (i.key === 'dat' || !shop)) have += useAid(c, pay - have)
      if (have < pay && c.smart && left > 9) {
        // vay để đầu tư khi lợi suất cao hơn hẳn lãi vay
        const need = Math.ceil((pay - have) / 50) * 50
        const got = roi > 0.02 ? raise(c, need, roi) : 0
        if (got) have += got
      }
      if (have < pay) {
        // để dành cho mục tiêu tốt nhất nếu vài ngày nữa là đủ, đừng tiêu lặt vặt
        if (roi > 0.04 && pay - have < income * (c.smart ? 6 : 2)) stop = true
        continue
      }
      if (!i.run().ok) continue
      done.add(i.key)
      budget--
      have = cash(c.refresh()) - reserve
    }
    if (!done.size || stop) break
  }
  const v = c.refresh()
  const over = cash(v) - (v.me.wages + v.me.upkeep + v.me.tax) * 1.6
  // đang được miễn lãi thì để tiền làm ăn, chưa cần trả sớm
  if (v.me.debt > 0 && over > 60 && !v.me.support) payBack(c, Math.floor(over * 0.6))
}

// ---------- ngân hàng ----------

/** Đất của mình còn thế chấp được, món cho vay được nhiều nhất đứng trước */
function freeLots(v: ClientView) {
  return v.lots
    .filter((l) => l.owner === v.you && !l.pledged && !v.takeovers.some((t) => t.lot === l.id) && !v.auctions.some((a) => a.lot === l.id))
    .map((l) => ({ id: l.id, start: l.start, lend: Math.floor(lendable(l.price, l.value)) }))
    .sort((a, b) => Number(a.start) - Number(b.start) || b.lend - a.lend)
}
/** Còn vay thêm được bao nhiêu theo mức dám vay của tính cách; giữ sức trả lãi tháng tới */
function creditRoom(c: Ctx, share = 1) {
  const v = c.v
  const all = v.lots.reduce((s, l) => s + (l.owner === v.you ? lendable(l.price, l.value) : 0), 0) + CONFIG.bank.unsecuredMax
  const income = v.me.reports.slice(-3).reduce((a, x) => a + x.profit + x.stats.interest, 0) / Math.max(1, Math.min(3, v.me.reports.length))
  // lãi mỗi tháng không vượt một nửa số lời làm ra trong tháng
  const carry = c.bias.debt > 1.5 ? Infinity : (Math.max(40, income) * CONFIG.bank.monthDays * 0.5) / 0.13
  return Math.min(all * Math.min(1, 0.85 * c.bias.debt * share), carry) - v.me.debt + (v.me.support?.debt ?? 0)
}
/** Còn vay ưu đãi được bao nhiêu trong đợt Bà con ủng hộ */
const aidRoom = (c: Ctx) => {
  const { support, locks, overdue } = c.v.me
  return support && !locks.moRong && !overdue && support.left >= CONFIG.bank.minLoan ? support.left : 0
}
/** Vay ưu đãi vừa đủ phần còn thiếu, thiếu hơn thì vay hết phần còn lại; trả về số vay được */
function useAid(c: Ctx, need: number): number {
  const room = aidRoom(c)
  const amount = Math.min(room, Math.max(CONFIG.bank.minLoan, Math.ceil(need / 50) * 50))
  if (!amount || !c.act({ type: 'borrowAid', amount }).ok) return 0
  c.refresh()
  return amount
}
/** Vay ít nhất `need`; trả về số vay được */
function raise(c: Ctx, need: number, roi: number, share = 1): number {
  const v = c.v
  if (c.bias.debt <= 0 || v.me.locks.moRong || v.me.overdue || creditRoom(c, share) < need) return 0
  const amount = Math.max(CONFIG.bank.minLoan, need)
  const lots: number[] = []
  let sum = 0
  // món vừa đủ thì chỉ đem một món, không thì gộp từ món lớn xuống
  const free = freeLots(v)
  const one = free.filter((l) => !l.start && l.lend >= amount).pop()
  for (const l of one ? [one] : free) {
    if (sum >= amount) break
    lots.push(l.id)
    sum += l.lend
  }
  const secured = sum >= amount
  if (!secured && amount > v.me.bank.unsecuredLeft) return 0
  // lãi tháng chia cho mỗi ngày phải thấp hơn hẳn lợi suất của khoản đầu tư
  if ((Math.min(loanRate(v, amount, secured), v.me.support?.rate ?? Infinity) / CONFIG.bank.monthDays) * 1.4 > roi && c.bias.debt < 1.5) return 0
  if (!c.act({ type: 'borrow', amount, lots: secured ? lots : [] }).ok) return 0
  c.refresh()
  return amount
}
/** Trả khoản lãi cao trước, luôn chừa tiền lãi sắp bị trừ */
function payBack(c: Ctx, budget: number) {
  if (c.bias.debt > 1.5) return
  let left = Math.min(budget, cash(c.v) - c.v.me.bank.interest.amount)
  for (const l of [...c.v.me.loans].sort((a, b) => b.rate - a.rate)) {
    const v = Math.min(left, l.principal)
    if (v < 20) continue
    if (c.act({ type: 'repay', loan: l.id, amount: v }).ok) left -= v
  }
}
/** Gộp các khoản lẻ khi tổng đủ lớn để được mốc lãi thấp hơn, và xử lý khoản sắp bị ngân hàng đòi */
function debts(c: Ctx) {
  const v = c.v
  if (v.me.overdue && v.me.cash > 0) c.act({ type: 'payInterest' })
  const list = v.me.loans
  const sum = list.reduce((s, l) => s + l.principal, 0)
  // đang được miễn lãi thì gộp chỉ tốn phí
  if (c.smart && list.length > 1 && sum > 0 && !v.me.support) {
    const now = list.reduce((s, l) => s + l.principal * l.rate, 0) / sum
    // phí gộp 2% phải thu lại được trong ba tháng
    if ((now - loanRate(v, sum)) * Math.min(3, daysLeft(v) / CONFIG.bank.monthDays) > CONFIG.bank.mergeFee * 1.3 && cash(v) > sum * CONFIG.bank.mergeFee + v.me.wages) {
      const lots = [...new Set(list.flatMap((l) => l.lots))]
      let room = lots.reduce((s, id) => s + Math.floor(lendable(v.lots[id]!.price, v.lots[id]!.value)), 0)
      for (const l of freeLots(v)) {
        if (room >= sum) break
        lots.push(l.id)
        room += l.lend
      }
      if (room >= sum) c.act({ type: 'mergeLoans', loans: list.map((l) => l.id), lots })
    }
  }
  for (const l of c.refresh().me.loans)
    if (l.warned) {
      // nợ vượt giá trị thế chấp: thêm tài sản trước, không có thì trả bớt
      const extra = freeLots(c.v).slice(0, 3).map((x) => x.id)
      if (!extra.length || !c.act({ type: 'setCollateral', loan: l.id, lots: [...l.lots, ...extra] }).ok) payBack(c, cash(c.v) * 0.6)
      c.refresh()
    }
}
const v0 = (c: Ctx) => c.v.branches.length

/** Thu nhập ước lượng của lô đối thủ, chỉ dựa vào thứ nhìn thấy được trên bản đồ */
function rivalLotGain(c: Ctx, l: LotView) {
  const v = c.v
  if (l.shop) {
    const g = Math.min(demandMap(v)(l, l.shop.kind, l.shop, l), CONFIG.shop.rooms[l.shop.room]!.tables * l.shop.storeys * 5)
    const known = v.me.owned.filter((d) => dishFits({ kind: l.shop!.kind }, d))
    const m = known.length ? menuMargin(known, l) : 9
    return g * GUESTS * m * 0.75 - 80 - g * 2.5
  }
  if (l.building === 'takeaway') return takeawayIncome(l) * (v.me.reputation / 3)
  return l.building ? 25 : 5
}

/** Thâu tóm nếu đáng; trả về số tiền nên để dành khi mục tiêu tốt mà chưa đủ tiền */
function raid(c: Ctx): number {
  const v = c.v
  if (v.me.locks.thauTom || v.me.takeoverWait > 1 || c.bias.raid < 0.35) return 0
  const left = daysLeft(v)
  const best = adjacentLots(v, v.you, false)
    .filter((l) => v.players[l.owner!]!.raidable && !v.players[l.owner!]!.targetWait && !l.start && !l.shop?.stars && l.protectedUntil <= v.day && !v.takeovers.some((t) => t.lot === l.id) && l.value * 2 < cash(v) * 1.5 + Math.max(0, creditRoom(c, 0.7)))
    .map((l) => ({ l, price: l.value * CONFIG.takeover.priceFactor, worth: (rivalLotGain(c, l) * Math.min(left, 45) * 0.6 + (isSpecial(l.zone) ? 900 : 120)) * Math.min(1.15, c.bias.raid) }))
    // nửa giá là phần mất đi (trả gấp đôi giá trị), nên lãi về sau phải bù được phần đó
    .filter((x) => noisy(c, x.worth) > x.price * (0.95 - 0.4 * c.calm))
    .sort((a, b) => b.worth / b.price - a.worth / a.price)[0]
  if (!best) return 0
  const short = best.price - (cash(v) - v.me.wages)
  if (short <= 0) {
    if (v.me.takeoverWait === 0) c.act({ type: 'takeover', lot: best.l.id })
    return 0
  }
  const income = v.me.reports.slice(-3).reduce((a, x) => a + x.profit, 0) / 3
  if (v.me.takeoverWait === 0 && c.bias.raid >= 1 && left > 8 && raise(c, Math.ceil(short / 100) * 100, 0.05, 0.7)) {
    c.act({ type: 'takeover', lot: best.l.id })
    return 0
  }
  return c.bias.raid >= 1 && short < income * 5 * c.calm ? best.price : 0
}

/** Quán của nhà đầu tư nhỏ kề đất mình có đáng giá họ đòi không */
const buyoutWorth = (c: Ctx, l: LotView) => {
  const left = daysLeft(c.v)
  return l.value * 0.95 + Math.max(0, rivalLotGain(c, l)) * Math.max(0, Math.min(left - 2, 40)) * 0.4 * c.bias.land
}
function buyShops(c: Ctx) {
  const v = c.v
  if (v.me.locks.khuDacBiet || v.me.buyoutWait || v.buyouts.some((b) => b.offers.some((o) => o.player === v.you))) return
  const best = v.lots
    .filter((l) => l.ask !== null && !v.auctions.some((a) => a.lot === l.id) && neighbors(l.id).some((n) => v.lots[n]!.owner === v.you) && l.ask < cash(v) - v.me.wages * 1.2)
    .map((l) => ({ l, k: noisy(c, buyoutWorth(c, l)) / l.ask! }))
    .sort((a, b) => b.k - a.k)[0]
  if (best && best.k > 1.15) c.act({ type: 'buyout', lot: best.l.id, price: v.buyouts.find((b) => b.lot === best.l.id)?.ask ?? best.l.ask! })
}

/** Giá trị một lô với riêng mình, dùng khi đấu giá */
function lotWorth(c: Ctx, l: LotView, hasBuilding: boolean) {
  const v = c.v
  const left = daysLeft(v)
  const lock = v.me.zoneLock[l.zone]
  // chưa đủ điều kiện xây thì chỉ tính phần thời gian còn lại sau khi đủ
  const home = v.branches.find((b) => b.id === v.me.firstBranch)
  const wait = lock ? Math.max(3, ((CONFIG.zones[l.zone].buildLevel || 15) - (home?.level ?? 1)) * (v.paceDays / 40)) : 0
  const use = hasBuilding && l.shop ? rivalLotGain(c, l) : Math.max(0, bestShop(c, l, demandMap(v)).gain)
  const gain = use * Math.max(0, left - wait - 2) * 0.35
  return l.value + Math.max(0, Math.min(l.value * 0.9, gain + landDrift(v, l) * left * 0.5)) * c.bias.land
}

function react(c: Ctx) {
  const v = c.v
  const reserve = v.me.wages * 0.8
  for (const r of v.landRequests) {
    if (r.players.includes(v.you)) continue
    const l = v.lots[r.lot]!
    if (!neighbors(l.id).some((n) => v.lots[n]!.owner === v.you)) continue
    if (cash(v) - reserve < l.price * 1.05) continue
    const eager = 0.16 + 0.35 * (c.bias.land - 0.9) + (l.zone === 'khuPho' ? 0.12 : 0)
    if (c.rand() < eager) c.act({ type: 'buyLot', lot: l.id })
  }
  for (const a of v.auctions) {
    if (a.myMax !== null || a.leader === v.you && a.log.length > 1 || !a.participants.includes(v.you)) continue
    const l = v.lots[a.lot]!
    const max = Math.floor(Math.min(cash(v) + (a.leader === v.you ? a.price : 0) - reserve, noisy(c, lotWorth(c, l, (a.source === 'bankrupt' || a.source === 'bank' || a.source === 'buyout')))))
    if (max >= a.minNext) c.act({ type: 'maxBid', auction: a.id, amount: max })
  }
  if (v.buyouts.length && v.phase === 'closed') buyShops(c)
  for (const t of v.takeovers) {
    if (t.defender !== v.you || t.endsIn > CONFIG.takeover.defendSeconds - 4) continue
    const l = v.lots[t.lot]!
    const gain = l.shop ? rivalLotGain(c, l) : 25
    // giữ lại thì mất phí và mất phần tiền chênh; chỉ đáng nếu lô còn sinh lời lâu
    const keep = gain * daysLeft(v) * 0.7 > t.fee + (t.price - l.value) && cash(v) - reserve > t.fee
    c.act({ type: 'defend', takeover: t.id, keep })
    return
  }
}

function survive(c: Ctx) {
  const v = c.v
  if (v.me.cash >= 0 && !v.me.overdue) return
  const need = Math.ceil((-v.me.cash + v.me.wages) / 100) * 100
  if (useAid(c, need) >= need) return
  const lots = freeLots(v)
  const room = lots.reduce((s, l) => s + l.lend, 0)
  const amount = Math.min(room, need)
  if (amount >= CONFIG.bank.minLoan) {
    let sum = 0
    const use: number[] = []
    for (const l of lots) if (sum < amount) {
      use.push(l.id)
      sum += l.lend
    }
    c.act({ type: 'borrow', amount, lots: use })
  }
  if (c.refresh().me.cash < 0 && c.v.me.bank.unsecuredLeft >= CONFIG.bank.minLoan) c.act({ type: 'borrow', amount: c.v.me.bank.unsecuredLeft, lots: [] })
  if ((c.refresh().me.cash < 0 || c.v.me.overdue) && v.phase === 'closed') {
    const l = c.v.lots.filter((x) => x.owner === v.you && !x.start && !x.shop && !x.pledged).sort((a, b) => b.value - a.value)[0]
    if (l) c.act({ type: 'sellLot', lot: l.id })
  }
}

// ---------- lịch suy nghĩ ----------

/** Chỉ dùng khi mô phỏng: ép mọi máy vay nhiều hoặc không vay */
export const probe: { debt: number | null; player: number } = { debt: null, player: 0 }
const BALANCED = { land: 1, care: 1, talent: 1, raid: 0.3, debt: 0.6 }

const calmFor = (paceDays: number) => Math.min(1, CONFIG.time.referenceDays / Math.max(1, paceDays)) ** CONFIG.ai.longGameCalm
/** Ván càng dài thì chênh lệch nhỏ về cách chơi càng cộng dồn lớn, nên tính cách được làm dịu lại để không ai áp đảo */
export function biasFor(p: Pick<Player, 'id' | 'isAI' | 'personality'>, paceDays: number) {
  if (!p.isAI) return BALANCED
  const { land, care, talent, raid, debt } = CONFIG.ai.personalities[p.personality]
  const k = calmFor(paceDays)
  const soft = (x: number) => 1 + (x - 1) * k
  return { land: soft(land), care: soft(care), talent: soft(talent), raid, debt: p.id === probe.player ? (probe.debt ?? debt) : debt }
}

export function thinkFor(state: GameState, p: Player, log?: (a: Action, r: ActionResult) => void) {
  const level = CONFIG.ai.levels[p.isAI ? p.aiLevel : 'vua']
  const ctx: Ctx = {
    v: viewFor(state, p.id),
    gear: (id, group) => state.branches.find((b) => b.id === id && b.owner === p.id)?.items.filter((i) => ITEM[i.t]?.group === group).sort((x, y) => ITEM[x.t]!.tier! - ITEM[y.t]!.tier!) ?? [],
    act: (a) => {
      const r = applyAction(state, p.id, a)
      log?.(a, r)
      return r
    },
    refresh: () => (ctx.v = viewFor(state, p.id)),
    rand: () => rnd(state),
    level,
    bias: biasFor(p, state.paceDays),
    calm: calmFor(state.paceDays),
    smart: !p.isAI || p.aiLevel !== 'de',
  }
  survive(ctx)
  if (state.phase === 'open') {
    if (state.phaseTime < 45) {
      if (rnd(state) >= level.skipDay * 0.5) {
        menus(ctx)
        skills(ctx)
      }
      wages(ctx)
      ctx.refresh()
    }
    hire(ctx)
    hireMarketer(ctx)
    promos(ctx.refresh() && ctx)
  } else if (rnd(state) >= level.skipDay) {
    debts(ctx)
    ctx.refresh()
    const saving = raid(ctx)
    ctx.refresh()
    if (!saving) {
      buyShops(ctx)
      ctx.refresh()
    }
    invest(ctx, saving)
  }
}

/** Gọi sau mỗi nhịp: cho các máy (và người mất kết nối) hành động */
export function aiTick(state: GameState) {
  if (state.status !== 'playing') return
  const hot = state.landRequests.length || state.auctions.length || state.takeovers.length || state.buyouts.length
  const second = state.clock % 1 === 0
  // nhiều máy cùng tới lượt thì bốc thăm thứ tự, để ghế sau không luôn được thấy giá của ghế trước
  const turn = state.players.filter((p) => !p.bankrupt && (p.isAI || p.substitute) && (state.clock >= p.nextThink || (hot && second && p.small === null && (state.clock + p.id) % 3 === 0)))
  for (let i = turn.length - 1; i > 0; i--) {
    const j = rndInt(state, 0, i)
    ;[turn[i], turn[j]] = [turn[j]!, turn[i]!]
  }
  let busy = false
  for (const p of turn) {
    if (p.bankrupt) continue
    if (p.small !== null) {
      // mỗi buổi nghĩ một lần là đủ
      const rest = state.phase === 'open' ? CONFIG.time.openSeconds - state.phaseTime : CONFIG.time.closedSeconds - state.phaseTime
      p.nextThink = state.clock + rest + 5 + Math.floor(rnd(state) * 25)
      thinkSmall(state, p)
      continue
    }
    if (hot && second && (state.clock + p.id) % 3 === 0) {
      const ctx: Ctx = {
        v: viewFor(state, p.id), act: (a) => applyAction(state, p.id, a), refresh: () => (ctx.v = viewFor(state, p.id)), rand: () => rnd(state),
        level: CONFIG.ai.levels[p.isAI ? p.aiLevel : 'vua'], bias: biasFor(p, state.paceDays), calm: calmFor(state.paceDays), smart: true, gear: () => [],
      }
      react(ctx)
      if (state.status !== 'playing') return
    }
    // mỗi nhịp chỉ một đối thủ nghĩ kỹ, người khác chờ nhịp sau, để máy chủ không khựng lại
    if (state.clock < p.nextThink || busy) continue
    busy = true
    // hai lần lúc mở cửa, hai lần lúc đóng cửa; giờ giấc lệch nhau để không ai luôn được đi trước
    const jitter = Math.floor(rnd(state) * 8)
    const t = state.phaseTime
    if (state.phase === 'open') p.nextThink = state.clock + (t < 50 ? 60 - Math.min(t, 50) + jitter : CONFIG.time.openSeconds - t + 3 + jitter)
    else p.nextThink = state.clock + (t < 28 ? 30 + jitter : CONFIG.time.closedSeconds - t + 3 + jitter)
    thinkFor(state, p)
    if (state.status !== 'playing') return
  }
}
