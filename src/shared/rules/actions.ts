import { CONFIG, ROLE_NAMES, ZONE_NAMES } from '../config.ts'
import { CUISINES, CUISINE_NAMES, DISH, isSnack, SNACK_NAMES, SNACKS } from '../data/dishes.ts'
import { SKILL } from '../data/skills.ts'
import { BRANCH_STYLE, isGear, isInvest, ITEM, nextTier, STYLE_GROUPS } from '../data/shop.ts'
import { num, xu } from '../format.ts'
import type { Action, ActionResult, Branch, BuildingType, Feature, GameState, Lot, Placed, Plan, Player, ShopKind, Staff } from '../types.ts'
import { placeBid, setMaxBid } from './auction.ts'
import { offerBuyout } from './buyout.ts'
import { notify } from './events.ts'
import { gainXp } from './investor.ts'
import { borrow, borrowAid, mergeLoans, payInterest, pledgeLock, repay, setCollateral } from './bank.ts'
import { available, reputationOf } from './finance.ts'
import { branchAt, branchesOf, buildCost, extrasOf, hasSchool, isAdjacent, isShop, isSpecial, landPrice, lotsOf, roomMax, SIZE_NAMES, staffCap, staffOf, storeyMax } from './land.ts'
import { arrange, BALANCED, countAt, decorMax, groupOf, layoutProblem, LAYOUTS, levelAt, putNew, refitTables, roomSize, setLevel, storeysOf, styleAt, tableCap } from './layout.ts'
import { giveLot, loseBranch } from './ownership.ts'
import { costMul, dishCost, roundCost, type Timed } from './pace.ts'
import { addPromo, cancelPromo, CHAIN, cleanPromos, hasRoom, marketerMax, PROMO_NAMES, promoCost, whyNoPromo } from './marketing.ts'
import { startLevel, bestMenu, dishFits, dishLock, menuSlots, recognizeMissing, starCost, starMissing, starterMenu, giveGems } from './progress.ts'
import { dropCache, dropShops, emptyStats } from './restaurant.ts'
import { canEnhance, checkLevel, enhance, enhanceCost, fairWageOf, poachFee, rankName, skillSlots, starUpCost, trainCost, xpNeeded } from './staff.ts'
import { resolveTakeover, startTakeover } from './takeover.ts'
import { featureLock, unlocked, unlockLevel } from './unlock.ts'

const ok = (msg?: string): ActionResult => (msg ? { ok: true, msg } : { ok: true })
const no = (msg: string): ActionResult => ({ ok: false, msg })
const isInt = (v: unknown): v is number => Number.isInteger(v)
const poor = (cost: number) => no(`Không đủ tiền, cần ${xu(cost)}.`)
const H = CONFIG.shop

export const kindName = (k: ShopKind) => (isSnack(k) ? SNACK_NAMES[k] : CUISINE_NAMES[k])
export const isKind = (k: unknown): k is ShopKind => (CUISINES as unknown[]).includes(k) || (SNACKS as unknown[]).includes(k)

export function makeBranch(state: GameState, owner: number, lot: number, name: string, kind: ShopKind): Branch {
  const p = state.players[owner]!
  const mine = branchesOf(state, owner)
  const start = CONFIG.start.reputation
  const menu = starterMenu(kind)
  for (const d of menu) if (!p.owned.includes(d)) p.owned.push(d)
  const id = state.nextId++
  const item = (t: string): Placed => ({ id: state.nextId++, t, x: 0, y: 0, r: 0, on: true })
  const b: Branch = {
    id, owner, lot, name, kind, level: startLevel(mine.map((x) => x.level)), xp: 0, reputation: mine.length ? start + Math.max(0, reputationOf(state, p) - start) * CONFIG.reputation.inherit : start,
    yesterdayGroups: CONFIG.reputation.minGroupsPerDay, lastFull: null, recent: [], recognized: false, stars: 0, criticDay: 0, criticWait: 0, room: 0,
    items: arrange([item('tuLanh'), item('quay'), item('bepDon'), item('banGo'), item('banGo')], H.rooms[0]!.size), autoLayout: BALANCED, upper: [],
    floor: 'sanXiMang', wall: 'tuongVoi', welcome: 'Kính chào quý khách!', menu, priceMul: 1, delegated: false, managerLog: [], managerTip: null, uniform: '', sign: '', facade: '', customers: [], tables: [], stats: emptyStats(),
  }
  b.menu = bestMenu(p, b)
  refitTables(b)
  state.branches.push(b)
  if (!mine.length) p.firstBranch = id
  dropCache(state)
  return b
}

const branchNames = ['Bếp Nhà', 'Quán Mới', 'Góc Phố', 'Vườn Tre', 'Hẻm Nhỏ', 'Bến Sông', 'Cây Me', 'Đèn Lồng', 'Chợ Đêm', 'Mái Ngói']

/** Chi phí một kế hoạch theo giá hiện tại */
export function planCost(state: GameState, p: Player, plan: Plan): number {
  if (plan.kind === 'land') return landPrice(state, state.lots[plan.lot]!)
  if (plan.kind === 'build') return buildCost(state, plan.building, p.id)
  if (plan.kind === 'expand') {
    const b = state.branches.find((x) => x.id === plan.branch)
    return b ? expandCost(state, b) : 0
  }
  const s = p.staff.find((x) => x.id === plan.staff)
  return s ? trainCost(state, s, hasSchool(state, p)) : 0
}

export function whyNoBuy(state: GameState, p: Player, l: Lot): string | null {
  if (l.owner !== null) return l.owner === p.id ? 'Lô này đã là của bạn.' : 'Lô này đã có chủ.'
  if (p.small !== null && lotsOf(state, p.id).length >= CONFIG.small.maxLots) return `Nhà đầu tư nhỏ giữ tối đa ${CONFIG.small.maxLots} lô.`
  if (isSpecial(l.zone)) return `${ZONE_NAMES[l.zone]} chỉ bán qua phiên đấu giá định kỳ.`
  // mất hết đất thì được làm lại từ một lô ngoại ô bất kỳ
  const landless = l.zone === 'ngoaiO' && !lotsOf(state, p.id).length
  if (!landless && !isAdjacent(state, p.id, l.id)) return 'Chỉ mua được lô kề với đất của bạn.'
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
  const near = state.players.filter((q) => q.id !== p.id && !q.bankrupt && isAdjacent(state, q.id, l.id)).map((q) => q.id)
  if (!near.length) {
    const price = landPrice(state, l)
    p.cash -= price
    giveLot(state, l, p.id)
    notify(state, null, `${p.name} mua lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}).`, 'tin', [p.id])
    return ok(`Đã mua lô đất với giá ${xu(price)}.`)
  }
  state.landRequests.push({ lot: l.id, players: [p.id], endsIn: CONFIG.land.requestWindow })
  notify(state, null, `${p.name} đăng ký mua lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}). Ai có đất kề bên cũng đăng ký được.`, 'tin', [p.id, ...near])
  return ok('Đã đăng ký. Nếu có người khác cùng muốn, đấu giá sẽ mở.')
}

/** Khu đặc biệt: đất thì ai thắng đấu giá cũng giữ được, nhưng nhà hàng đầu tiên phải đủ tầm mới được xây */
export function zoneLock(state: GameState, p: Player, l: Lot): string | null {
  const Z = CONFIG.zones[l.zone]
  if (!Z.special) return null
  const home = state.branches.find((b) => b.id === p.firstBranch)
  if (l.zone === 'nhaGiau') return home?.recognized ? null : `Xây ở ${Z.name.toLowerCase()} cần nhà hàng đầu tiên được công nhận.`
  return (home?.level ?? 0) >= Z.buildLevel ? null : `Xây ở ${Z.name.toLowerCase()} cần nhà hàng đầu tiên đạt cấp ${Z.buildLevel}.`
}
/** Mở thêm quán khi nhà hàng đầu tiên đủ cấp; nhà đầu tư nhỏ chỉ có tối đa vài quán */
export function branchLock(state: GameState, p: Player): string | null {
  const n = branchesOf(state, p.id).length
  if (p.small !== null && n >= CONFIG.small.maxShops) return `Nhà đầu tư nhỏ có tối đa ${CONFIG.small.maxShops} quán.`
  if (!n || unlocked(state, p, 'moRong')) return null
  return `Mở thêm quán khi nhà hàng đầu tiên đạt cấp ${unlockLevel(state, 'moRong')}.`
}
export function whyNoBuild(state: GameState, p: Player, l: Lot, type: BuildingType, shop?: ShopKind): string | null {
  if (!CONFIG.buildings[type]) return 'Không có công trình này.'
  if (l.owner !== p.id) return 'Bạn chưa sở hữu lô này.'
  if (l.building) return 'Lô này đã có công trình.'
  if (state.takeovers.some((t) => t.lot === l.id)) return 'Lô đang bị đề nghị thâu tóm.'
  if (isShop(type)) {
    const lock = branchLock(state, p)
    if (lock) return lock
    if (!isKind(shop) || isSnack(shop) !== (type === 'snack')) return type === 'snack' ? 'Hãy chọn loại quán món phụ.' : 'Hãy chọn hướng ẩm thực.'
  } else if (!branchesOf(state, p.id).length) return 'Cần có ít nhất một quán trước.'
  const zone = zoneLock(state, p, l)
  if (zone) return zone
  if (type === 'school' && hasSchool(state, p)) return 'Mỗi người chỉ cần một trường đào tạo.'
  if (available(state, p) < buildCost(state, type, p.id)) return `Không đủ tiền, cần ${xu(buildCost(state, type, p.id))}.`
  return null
}
function noteLevelOf(state: GameState, p: Player, b: Branch) {
  if (b.id !== p.firstBranch) gainXp(state, p, 'moQuan')
}
function build(state: GameState, p: Player, l: Lot, type: BuildingType, shop?: ShopKind): ActionResult {
  const why = whyNoBuild(state, p, l, type, shop)
  if (why) return no(why)
  const cost = buildCost(state, type, p.id)
  p.cash -= cost
  l.building = type
  l.invested = cost
  if (isShop(type)) {
    const n = branchesOf(state, p.id).length
    const b = makeBranch(state, p.id, l.id, `${isSnack(shop!) ? SNACK_NAMES[shop] : branchNames[(n + p.id * 3) % branchNames.length]} ${n + 1}`, shop!)
    noteLevelOf(state, p, b)
  }
  dropCache(state)
  return ok(`Đã xây ${CONFIG.buildings[type].name.toLowerCase()}.`)
}

// ---------- phòng ăn và đồ đạc ----------

/** Bước xây kế tiếp: nới phòng tới hết mức của lô rồi mới lên tầng */
export function nextGrow(state: GameState, b: Branch): 'phong' | 'tang' | null {
  const lot = state.lots[b.lot]!
  return isSnack(b.kind) ? null : b.room < roomMax(lot) ? 'phong' : storeysOf(b) < storeyMax(lot) ? 'tang' : null
}
export function expandCost(state: GameState, b: Branch) {
  const step = nextGrow(state, b)
  return step === 'phong' ? roundCost(H.rooms[b.room + 1]!.cost * costMul(state)) : step === 'tang' ? roundCost(H.storey.cost[b.room]! * H.storey.mul ** b.upper.length * costMul(state)) : 0
}
export function whyNoExpand(state: GameState, b: Branch): string | null {
  if (isSnack(b.kind)) return 'Quán món phụ không mở rộng được.'
  if (nextGrow(state, b)) return null
  const lot = state.lots[b.lot]!
  return `Quán đã lớn nhất. Lô đất ${SIZE_NAMES[lot.size]!.toLowerCase()} cho phòng rộng ${roomSize(b)} x ${roomSize(b)} ô và ${storeyMax(lot)} tầng.`
}
function expand(state: GameState, p: Player, b: Branch): ActionResult {
  const why = whyNoExpand(state, b)
  if (why) return no(why)
  const step = nextGrow(state, b)
  const cost = expandCost(state, b)
  if (available(state, p) < cost) return poor(cost)
  p.cash -= cost
  state.lots[b.lot]!.invested += cost
  if (step === 'phong') b.room++
  else b.upper.push(b.autoLayout ?? BALANCED)
  // chỗ ngồi đổi rồi thì phải đo lại từ đầu xem bàn kín tới đâu
  b.lastFull = null
  // phòng rộng ra thì cửa dời ra góc mới, lên tầng thì có thêm cầu thang; cách bày tự làm vẫn giữ nếu còn dùng được
  if (b.autoLayout !== null) layFloor(state, b, 0, b.autoLayout)
  else if (layoutProblem(b.items, roomSize(b), 99, 0, b.upper.length > 0)) b.items = arrange(b.items, roomSize(b), 0, 0, b.upper.length > 0)
  if (step === 'tang') layFloor(state, b, b.upper.length, b.upper.at(-1)!)
  refit(state, b)
  return ok(step === 'phong' ? `Phòng ăn rộng ${roomSize(b)} x ${roomSize(b)} ô.` : `Đã xây tầng ${storeysOf(b)}. Hãy mua thêm bàn ghế và người phục vụ cho tầng mới.`)
}
function refit(state: GameState, b: Branch) {
  for (const s of staffOf(state, b.id)) releaseTask(state, s)
  refitTables(b)
  dropCache(state)
}
export const tableMax = (b: Pick<Branch, 'room' | 'autoLayout' | 'upper'>) => b.upper.reduce((a: number, k) => a + tableCap(b.room, k), tableCap(b.room, b.autoLayout))
export const stoveMax = (state: GameState, b: Branch) => {
  const n = H.rooms[b.room]!.stoves + CONFIG.buildingEffect.kitchenStoves * Math.min(extrasOf(state, b).kitchen, CONFIG.buildingEffect.maxStack) + H.storey.stoves * b.upper.length
  // dãy bếp sát tường trong phải chừa chỗ cho tủ lạnh, quầy và cầu thang
  return b.upper.length ? Math.min(n, roomSize(b) - 4) : n
}
const countGroup = (b: Branch, g: string) => b.items.filter((i) => i.on && groupOf(i.t) === g).length
export const itemCost = (state: Timed, id: string) => {
  const it = ITEM[id]!
  // đồ sinh lời đắt dần theo độ dài ván
  return isInvest(id) ? roundCost((it.xu ?? 0) * costMul(state)) : (it.xu ?? 0)
}
/** Nâng một món lên cấp kế tiếp chỉ trả phần chênh lệch */
export const upgradeCost = (state: Timed, id: string) => {
  const next = nextTier(id)
  return next ? itemCost(state, next.id) - itemCost(state, id) : 0
}
const full = (state: GameState, b: Branch) => {
  const n = tableMax(b)
  const where = b.upper.length ? `${storeysOf(b)} tầng` : 'ở phòng này'
  const more = whyNoExpand(state, b) ? 'đổi bàn lớn hơn' : `${nextGrow(state, b) === 'tang' ? 'xây thêm tầng' : 'mở rộng phòng ăn'} hoặc đổi bàn lớn hơn`
  const airy = [b.autoLayout, ...b.upper].some((k) => k)
  return no(airy ? `Cách sắp xếp ${where} chỉ đặt ${n} bàn. Hãy đổi kiểu sắp xếp, ${more}.` : `Quán này chỉ đặt được ${n} bàn. Hãy ${more}.`)
}

function buyItem(state: GameState, p: Player, b: Branch, id: string): ActionResult {
  const it = ITEM[id]
  if (!it || it.gift || STYLE_GROUPS.includes(it.group)) return no('Cửa hàng không có món này.')
  if (b.level < (it.level ?? 1)) return no(`Cần nhà hàng cấp ${it.level}.`)
  const cost = itemCost(state, id)
  if (it.gem ? p.gems < it.gem : available(state, p) < cost) return it.gem ? no(`Không đủ kim cương, cần ${it.gem}.`) : poor(cost)
  if (it.group === 'ban' && countGroup(b, 'ban') >= tableMax(b)) return full(state, b)
  if (it.group === 'bep' && countGroup(b, 'bep') >= stoveMax(state, b)) return no(`Phòng này chỉ đặt được ${stoveMax(state, b)} bếp.`)
  if (it.group === 'san' && countGroup(b, 'san') >= decorMax(b.room, 'san') * storeysOf(b)) return no('Quán đã đủ đồ trang trí sàn.')
  if (it.group === 'tuong' && countGroup(b, 'tuong') >= decorMax(b.room, 'tuong') * storeysOf(b)) return no('Tường đã đủ đồ trang trí.')
  const item: Placed = { id: state.nextId++, t: id, x: 0, y: 0, r: 0, on: false }
  b.items.push(item)
  const placed = putNew(b, item.id)
  if (it.gem) p.gems -= it.gem
  else p.cash -= cost
  if (isInvest(id)) state.lots[b.lot]!.invested += cost
  if (isGear(id)) refit(state, b)
  else dropCache(state)
  return ok(placed ? `Đã mua ${it.name.toLowerCase()}.` : `Đã mua ${it.name.toLowerCase()}. Chưa có chỗ trống nên đang cất kho, hãy sắp xếp lại quán.`)
}

/** Nâng tại chỗ một hay nhiều bộ bàn ghế, bếp lên cấp kế tiếp: trả phần chênh lệch, giữ nguyên vị trí. Không đủ tiền cho tất cả thì không nâng món nào. */
function upgradeItems(state: GameState, p: Player, b: Branch, ids: unknown): ActionResult {
  if (!Array.isArray(ids) || !ids.length || ids.length > b.items.length || new Set(ids).size !== ids.length) return no('Danh sách đồ cần nâng không hợp lệ.')
  const items = ids.map((id) => b.items.find((i) => i.id === id))
  let cost = 0
  for (const i of items) {
    const next = i && nextTier(i.t)
    if (!next) return no(i ? 'Món này đã ở cấp cao nhất.' : 'Không tìm thấy món đồ này.')
    if (b.level < (next.level ?? 1)) return no(`${next.name} cần nhà hàng cấp ${next.level}.`)
    cost += upgradeCost(state, i.t)
  }
  if (available(state, p) < cost) return poor(cost)
  for (const i of items) i!.t = nextTier(i!.t)!.id
  p.cash -= cost
  state.lots[b.lot]!.invested += cost
  refit(state, b)
  const name = ITEM[items[0]!.t]!.name.toLowerCase()
  return ok(items.length > 1 ? `Đã nâng cấp ${num(items.length)} món.` : `Đã nâng lên ${name}.`)
}

function sellItem(state: GameState, p: Player, b: Branch, id: number | undefined): ActionResult {
  const i = b.items.find((x) => x.id === id)
  const it = i && ITEM[i.t]
  if (!i || !it) return no('Không bán được món này.')
  if (it.gift) return no('Quà của khách quen thì không bán.')
  const rest = b.items.filter((x) => x !== i)
  if (isGear(i.t) && i.on && !rest.some((x) => x.on && groupOf(x.t) === it.group)) return no('Phải giữ ít nhất một bàn và một bếp.')
  // đồ mua bằng kim cương bán lại không được gì, để kim cương không đổi thành xu
  const back = it.gem ? 0 : Math.round(itemCost(state, i.t) * H.itemRefund)
  p.cash += back
  if (isInvest(i.t)) state.lots[b.lot]!.invested = Math.max(0, state.lots[b.lot]!.invested - itemCost(state, i.t))
  b.items = rest
  refit(state, b)
  return ok(`Đã bán ${it.name.toLowerCase()}, nhận ${xu(back)}.`)
}

/** Bày lại một tầng theo một kiểu. Đồ trong kho được bày ra tầng này trong mức cho phép, đồ dư thì cất kho; đồ của tầng khác giữ nguyên. */
export function layOut(items: Placed[], size: number, style: number, max: { bep: number; san: number; tuong: number }, level = 0, stairs = level > 0): Placed[] {
  const used: Record<string, number> = {}
  const out = items.map((i) => ({ ...i }))
  // món đang bày ở tầng này được giữ chỗ trước, rồi mới lấy đồ từ kho
  for (const own of [true, false])
    for (const i of out) {
      const g = groupOf(i.t)!
      if (i.on !== own || (i.on && levelAt(i) !== level) || (level && (g === 'bep' || g === 'coDinh'))) continue
      used[g] = (used[g] ?? 0) + 1
      i.on = used[g]! <= ((max as Record<string, number>)[g] ?? 99)
      if (i.on) setLevel(i, level)
    }
  return arrange(out, size, style, level, stairs)
}
export const layMax = (state: GameState, b: Branch) => ({ bep: stoveMax(state, b), san: decorMax(b.room, 'san'), tuong: decorMax(b.room, 'tuong') })
const layFloor = (state: GameState, b: Branch, f: number, style: number) => {
  b.items = layOut(b.items, roomSize(b), style, layMax(state, b), f, b.upper.length > 0)
}

const isFloor = (b: Branch, f: unknown) => f === undefined || (isInt(f) && f >= 0 && f < storeysOf(b))
/** Lưu cách bày tự làm của một tầng; mọi tầng đều phải hợp lệ vì đồ có thể chuyển qua kho sang tầng khác */
function saveLayout(state: GameState, b: Branch, items: unknown, floor: number): ActionResult {
  if (!Array.isArray(items) || items.length !== b.items.length) return no('Danh sách đồ đạc không khớp, hãy thử lại.')
  const next: Placed[] = []
  for (const old of b.items) {
    const n = (items as Placed[]).find((x) => x && x.id === old.id)
    if (!n || !isInt(n.x) || !isInt(n.y) || !(n.f === undefined || (isInt(n.f) && n.f >= 0 && n.f < storeysOf(b)))) return no('Danh sách đồ đạc không khớp, hãy thử lại.')
    const i: Placed = { id: old.id, t: old.t, x: n.x, y: n.y, r: isInt(n.r) ? ((n.r & 3) as Placed['r']) : 0, on: !!n.on }
    setLevel(i, n.f ?? 0)
    next.push(i)
  }
  if (countAt(next, 'bep', 0) > stoveMax(state, b)) return no(`Phòng này chỉ đặt được ${stoveMax(state, b)} bếp.`)
  for (let f = 0; f < storeysOf(b); f++) {
    const cap = tableCap(b.room, f === floor ? null : styleAt(b, f))
    if (countAt(next, 'ban', f) > cap) return no(`Phòng này chỉ đặt được ${cap} bàn.`)
    if (countAt(next, 'san', f) > decorMax(b.room, 'san')) return no('Quá nhiều đồ trang trí sàn.')
    const why = layoutProblem(next, roomSize(b), decorMax(b.room, 'tuong'), f, b.upper.length > 0)
    if (why) return no(why)
  }
  b.items = next
  if (floor) b.upper[floor - 1] = null
  else b.autoLayout = null
  refit(state, b)
  return ok('Đã lưu cách bày trí.')
}

function train(state: GameState, p: Player, s: Staff): ActionResult {
  if (s.level >= CONFIG.staff.maxLevel) return no(`${s.name} đã đạt cấp cao nhất.`)
  if (s.trainedDay === state.day) return no(`${s.name} đã học hôm nay rồi.`)
  const school = hasSchool(state, p)
  const cost = trainCost(state, s, school)
  if (available(state, p) < cost) return no(`Không đủ tiền, cần ${xu(cost)}.`)
  p.cash -= cost
  s.trainedDay = state.day
  s.invested += cost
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
  if (p.plans.some((x) => samePlan(x, plan))) return no('Việc này đã có trong kế hoạch.')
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
    else if (plan.kind === 'build') r = build(state, p, state.lots[plan.lot]!, plan.building, plan.shop)
    else if (plan.kind === 'expand') {
      const b = state.branches.find((x) => x.id === plan.branch && x.owner === p.id)
      if (b) r = expand(state, p, b)
    } else {
      const s = p.staff.find((x) => x.id === plan.staff)
      if (s) r = train(state, p, s)
    }
    if (!r.ok && r.msg) notify(state, p.id, `Kế hoạch không làm được: ${r.msg}`, 'xau')
  }
}

/** Kiểm tra và thực hiện một lệnh của người chơi. Đây là cửa duy nhất thay đổi ván chơi, cho cả người và máy. */
/** Cửa duy nhất để thay đổi ván chơi: người và máy đều đi qua đây và bị kiểm tra như nhau */
export function applyAction(state: GameState, player: number, a: Action): ActionResult {
  const r = run(state, player, a)
  if (r.ok) dropShops(state)
  return r
}
/** Lệnh nào thuộc phần nào của game; phần chưa mở thì chưa làm được */
const NEEDS: Partial<Record<Action['type'], Feature>> = {
  buyItem: 'cuaHang', sellItem: 'cuaHang', upgradeItems: 'cuaHang', buyStyle: 'cuaHang', setStyle: 'cuaHang', expandRoom: 'cuaHang', saveLayout: 'cuaHang', autoLayout: 'cuaHang',
  buyLot: 'banDo', sellLot: 'banDo', build: 'banDo', demolish: 'banDo', starUp: 'nangSao', enhance: 'nangSao', borrow: 'moRong', borrowAid: 'moRong', mergeLoans: 'moRong', startPromo: 'tiepThi',
}
const NO_MARKETER = (state: GameState, p: Player) => `Chuỗi của bạn dùng tối đa ${marketerMax(branchesOf(state, p.id).length)} người tiếp thị, cứ ${CONFIG.marketing.perShops} quán được một người.`
function run(state: GameState, player: number, a: Action): ActionResult {
  const p = state.players[player]
  if (!p) return no('Không tìm thấy người chơi.')
  if (state.status !== 'playing') return no('Ván chơi đang dừng.')
  if (p.bankrupt) return no('Bạn đã phá sản.')
  if (!a || typeof a !== 'object') return no('Lệnh không hợp lệ.')
  const open = state.phase === 'open'
  const lotOf = (id: unknown) => (isInt(id) ? state.lots[id] : undefined)
  const myBranch = (id: unknown) => state.branches.find((b) => b.id === id && b.owner === p.id)
  const myStaff = (id: unknown) => p.staff.find((s) => s.id === id)

  const need = NEEDS[a.type]
  const lock = need && featureLock(state, p, need)
  if (lock) return no(lock)

  switch (a.type) {
    case 'hire': {
      const c = state.market.find((x) => x.id === a.candidate)
      if (!c) return no('Ứng viên này không còn ở chợ.')
      const chain = c.role === 'marketer'
      const b = myBranch(a.branch)
      if (!b && !chain) return no('Chọn một chi nhánh của bạn.')
      if (chain && !branchesOf(state, p.id).length) return no('Bạn cần có quán trước.')
      const far = chain && featureLock(state, p, 'tiepThi')
      if (far) return no(far)
      const at = chain ? CHAIN : b!.id
      const fair = fairWageOf(c)
      if (!isInt(a.wage) || a.wage < c.ask) return no(`${c.name} muốn ít nhất ${xu(c.ask)} mỗi ngày.`)
      if (a.wage > fair * CONFIG.staff.maxWageFactor) return no('Mức lương này quá cao.')
      const others = state.offers.filter((o) => o.playerId === p.id && o.branchId === at && o.candidateId !== c.id)
      const out = a.replace === undefined ? null : myStaff(a.replace)
      if (a.replace !== undefined) {
        if (!out || out.role !== c.role || out.branchId !== at) return no('Chỉ đổi được người cùng nghề đang làm ở quán này.')
        if (others.some((o) => o.replace === out.id)) return no(`Bạn đang mời người khác thay ${out.name} rồi.`)
      }
      // lời mời để thay người không chiếm thêm chỗ
      const pending = others.filter((o) => o.replace === undefined).length - (out ? 1 : 0)
      if (!hasRoom(state, p, c.role, at, pending)) return no(chain ? NO_MARKETER(state, p) : 'Quán đã đủ người. Mở rộng phòng ăn hoặc xây thêm tầng để có thêm chỗ.')
      const old = state.offers.find((o) => o.candidateId === c.id && o.playerId === p.id)
      if (old) {
        old.wage = a.wage
        old.branchId = at
        old.replace = out?.id
      } else state.offers.push({ candidateId: c.id, playerId: p.id, branchId: at, wage: a.wage, at: state.clock, ...(out ? { replace: out.id } : {}) })
      state.offerEnds[c.id] ??= CONFIG.staff.hireWindow
      return ok(out ? `Đã gửi lời mời cho ${c.name}. Nhận được người thì ${out.name} mới nghỉ.` : `Đã gửi lời mời cho ${c.name}.`)
    }
    case 'cancelHire':
      state.offers = state.offers.filter((o) => !(o.candidateId === a.candidate && o.playerId === p.id))
      return ok()
    case 'fire': {
      const s = myStaff(a.staff)
      if (!s) return no('Không tìm thấy nhân viên.')
      releaseTask(state, s)
      p.staff.splice(p.staff.indexOf(s), 1)
      cleanPromos(state)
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
      if (s.role === 'marketer') return no('Nhân viên tiếp thị làm cho cả chuỗi, không thuộc riêng quán nào.')
      if (s.branchId === b.id) return ok()
      if (p.staff.filter((x) => x.branchId === b.id).length >= staffCap(b)) return no('Quán kia đã đủ người.')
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
      const chain = s?.role === 'marketer'
      if ((!b && !chain) || !s || !owner) return no('Không tìm thấy nhân viên này.')
      const far = chain && featureLock(state, p, 'tiepThi')
      if (far) return no(far)
      const at = chain ? CHAIN : b!.id
      if (s.mood >= CONFIG.mood.poachBelow) return no('Người này đang hài lòng với chỗ làm.')
      const need = Math.ceil(Math.max(s.wage * CONFIG.mood.poachMinRaise, fairWageOf(s)))
      if (!isInt(a.wage) || a.wage < need) return no(`Phải trả ít nhất ${xu(need)} mỗi ngày.`)
      if (a.wage > fairWageOf(s) * CONFIG.staff.maxWageFactor) return no('Mức lương này quá cao.')
      const fee = poachFee(s)
      if (available(state, p) < fee) return no(`Cần ${xu(fee)} để bồi thường cho chủ cũ.`)
      if (!hasRoom(state, p, s.role, at)) return no(chain ? NO_MARKETER(state, p) : 'Quán đã đủ người.')
      const old = state.poaches.find((o) => o.staffId === s.id && o.playerId === p.id)
      if (old) Object.assign(old, { wage: a.wage, branchId: at })
      else {
        state.poaches.push({ staffId: s.id, playerId: p.id, branchId: at, wage: a.wage })
        notify(state, owner.id, `${s.name} (${ROLE_NAMES[s.role]}) đang được quán khác mời. Hãy tăng lương trước khi hết ngày.`, 'xau')
      }
      return ok(fee ? `Đã gửi lời mời. Nếu thành công, bạn bồi thường ${xu(fee)} cho chủ cũ.` : 'Đã gửi lời mời. Hết ngày sẽ có câu trả lời.')
    }
    case 'starUp': {
      const s = myStaff(a.staff)
      if (!s) return no('Không tìm thấy nhân viên.')
      if (s.star >= CONFIG.staff.maxStar) return no(`${s.name} đã đủ 5 sao, hãy đập thẻ để lên bậc.`)
      const cost = starUpCost(state, s)
      if (available(state, p) < cost) return poor(cost)
      p.cash -= cost
      s.invested += cost
      s.star++
      gainXp(state, p, 'nhanVien', 0.35)
      dropCache(state)
      return ok(`${s.name} lên ${rankName(s)}!`)
    }
    case 'enhance': {
      const s = myStaff(a.staff)
      if (!s) return no('Không tìm thấy nhân viên.')
      if (!canEnhance(s)) return no(s.rarity >= CONFIG.staff.skillSlots.length - 1 ? `${s.name} đã ở bậc cao nhất.` : 'Cần đủ 5 sao mới đập thẻ được.')
      const cost = enhanceCost(state, s.rarity)
      if (a.budget !== undefined && (!isInt(a.budget) || a.budget < cost)) return no(`Ngân sách phải từ ${xu(cost)}.`)
      const budget = a.budget ?? cost
      if (available(state, p) < budget) return poor(budget)
      const r = enhance(state, p, s, budget)
      if (r.success) gainXp(state, p, 'nhanVien', 1 + s.rarity)
      dropCache(state)
      if (r.success && s.rarity >= 3) notify(state, null, `${p.name} có nhân viên ${s.name} lên bậc ${rankName(s)}!`, 'tot', [p.id])
      return { ok: true, enhance: r, msg: r.success ? `Thành công! ${s.name} lên bậc ${rankName(s)}.` : `Chưa thành công, đã dùng ${xu(r.spent)}. Lần sau tỉ lệ cao hơn.` }
    }
    case 'learnSkill': {
      const s = myStaff(a.staff)
      const k = SKILL[a.skill]
      if (!s || !k || k.role !== s.role) return no('Skill này không dành cho vai trò đó.')
      if (s.skills.includes(k.id)) return no(`${s.name} đã có skill này.`)
      if (s.skills.length >= skillSlots(s.rarity)) return no('Chưa có ô skill trống. Lên bậc độ hiếm để mở thêm.')
      s.skills.push(k.id)
      dropCache(state)
      return ok(`${s.name} học được ${k.name}.`)
    }
    case 'buyDish': {
      const d = typeof a.dish === 'string' ? DISH[a.dish] : undefined
      if (!d) return no('Không có món này.')
      if (p.owned.includes(d.id)) return no('Bạn đã có món này.')
      const fit = branchesOf(state, p.id).filter((b) => dishFits(b, d.id))
      if (!fit.length) return no('Bạn chưa có quán nào bán hướng món này.')
      const open1 = fit.filter((b) => !dishLock(b, d))
      if (!open1.length) return no(dishLock(fit[0]!, d)!)
      const cost = dishCost(state, d.id)
      if (available(state, p) < cost) return poor(cost)
      p.cash -= cost
      p.owned.push(d.id)
      gainXp(state, p, 'mon')
      // thực đơn đầy thì món mới thay món cơ bản kém lời nhất; món đã bỏ tiền học thì không tự ý gỡ
      let out = ''
      for (const b of open1) {
        if (b.menu.length >= menuSlots(b)) {
          const weak = b.menu.filter((id) => !DISH[id]!.learn).sort((x, y) => DISH[x]!.price - DISH[x]!.cost - DISH[y]!.price + DISH[y]!.cost)[0]
          if (!weak) continue
          b.menu.splice(b.menu.indexOf(weak), 1)
          out ||= DISH[weak]!.name
        }
        b.menu.push(d.id)
      }
      dropCache(state)
      return ok(out ? `Đã học được món ${d.name}, bán thay cho ${out}.` : `Đã học được món ${d.name}!`)
    }
    case 'setMenu': {
      const b = myBranch(a.branch)
      const d = typeof a.dish === 'string' ? DISH[a.dish] : undefined
      if (!b || !d) return no('Không tìm thấy quán hoặc món.')
      if (!p.owned.includes(d.id)) return no('Bạn chưa học món này.')
      const on = b.menu.includes(d.id)
      if (a.on === on) return ok()
      if (a.on) {
        const lock = dishLock(b, d)
        if (lock) return no(lock)
        if (b.menu.length >= menuSlots(b)) return no(`Quán cấp ${b.level} bán được ${menuSlots(b)} món cùng lúc.`)
        b.menu.push(d.id)
      } else {
        if (b.menu.length <= 1) return no('Phải bán ít nhất một món.')
        b.menu = b.menu.filter((x) => x !== d.id)
      }
      dropCache(state)
      return ok()
    }
    case 'autoMenu': {
      const b = myBranch(a.branch)
      if (!b) return no('Không tìm thấy quán.')
      b.menu = bestMenu(p, b)
      dropCache(state)
      return ok('Đã chọn những món lời nhất.')
    }
    case 'setPrice': {
      const d = typeof a.dish === 'string' ? DISH[a.dish] : undefined
      if (!d || !p.owned.includes(d.id)) return no('Bạn chưa học món này.')
      if (!isInt(a.price) || a.price < d.price * CONFIG.policy.minPrice || a.price > d.price * CONFIG.policy.maxPrice) return no('Giá phải từ 50% đến 200% giá gợi ý.')
      p.prices[d.id] = a.price
      dropCache(state)
      return ok()
    }
    case 'bulk': {
      if (!Array.isArray(a.branches)) return no('Hãy chọn quán.')
      const list = a.branches.map(myBranch).filter((b): b is Branch => !!b)
      if (!list.length) return no('Hãy chọn quán.')
      if (a.mul !== undefined && !(typeof a.mul === 'number' && a.mul >= 0.7 && a.mul <= 1.5)) return no('Mức giá không hợp lệ.')
      let skipped = 0
      for (const b of list) {
        if (a.mul !== undefined) b.priceMul = Math.round(a.mul * 20) / 20
        if (a.autoMenu) b.menu = bestMenu(p, b)
        if (a.delegated !== undefined) {
          if (a.delegated && !staffOf(state, b.id).some((s) => s.role === 'manager')) skipped++
          else {
            b.delegated = !!a.delegated
            if (!a.delegated) b.managerTip = null
          }
        }
      }
      dropCache(state)
      return ok(`Đã áp dụng cho ${list.length - skipped} quán.${skipped ? ` ${skipped} quán chưa có quản lý nên không giao việc được.` : ''}`)
    }
    case 'setBranchPrice': {
      const b = myBranch(a.branch)
      if (!b || typeof a.mul !== 'number' || !(a.mul >= 0.7 && a.mul <= 1.5)) return no('Mức giá không hợp lệ.')
      b.priceMul = Math.round(a.mul * 20) / 20
      dropCache(state)
      return ok()
    }
    case 'setWagePolicy':
      if (!Object.hasOwn(CONFIG.policy.wage, a.policy)) return no('Chính sách không hợp lệ.')
      p.wagePolicy = a.policy
      return ok()
    case 'delegate': {
      const b = myBranch(a.branch)
      if (!b) return no('Không tìm thấy chi nhánh.')
      if (a.on && !p.staff.some((s) => s.role === 'manager' && s.branchId === b.id)) return no('Cần có quản lý ở chi nhánh này.')
      b.delegated = !!a.on
      if (!a.on) b.managerTip = null
      return ok(b.delegated ? 'Từ tối nay quản lý tự tìm chỗ nghẽn, tuyển người và chỉnh lương. Lý do ghi trong Sổ của quản lý.' : undefined)
    }
    case 'renameBranch': {
      const b = myBranch(a.branch)
      const name = String(a.name ?? '').trim().slice(0, 22)
      if (!b || !name) return no('Tên không hợp lệ.')
      b.name = name
      return ok()
    }
    case 'setWelcome': {
      const b = myBranch(a.branch)
      const text = String(a.text ?? '').trim().slice(0, 40)
      if (!b || !text) return no('Lời chào không hợp lệ.')
      b.welcome = text
      return ok()
    }
    case 'buyItem': {
      const b = myBranch(a.branch)
      return b ? buyItem(state, p, b, a.item) : no('Không tìm thấy quán.')
    }
    case 'sellItem': {
      const b = myBranch(a.branch)
      return b ? sellItem(state, p, b, a.id) : no('Không tìm thấy quán.')
    }
    case 'upgradeItems': {
      const b = myBranch(a.branch)
      return b ? upgradeItems(state, p, b, a.ids) : no('Không tìm thấy quán.')
    }
    case 'buyStyle': {
      const it = typeof a.item === 'string' ? ITEM[a.item] : undefined
      if (!it || !STYLE_GROUPS.includes(it.group)) return no('Cửa hàng không có kiểu này.')
      if (p.styles.includes(it.id)) return no('Bạn đã có kiểu này.')
      if (it.gem) {
        if (p.gems < it.gem) return no(`Không đủ kim cương, cần ${it.gem}.`)
        p.gems -= it.gem
      } else {
        if (available(state, p) < it.xu!) return poor(it.xu!)
        p.cash -= it.xu!
      }
      p.styles.push(it.id)
      return ok(it.group === 'hieuUng' || it.group === 'khungTen' ? `Đã mua ${it.name.toLowerCase()}.` : `Đã mua ${it.name.toLowerCase()}, dùng được cho mọi quán.`)
    }
    case 'setStyle': {
      const b = myBranch(a.branch)
      if (!b) return no('Không tìm thấy quán.')
      if (!a.item) {
        if (a.slot !== 'uniform' && a.slot !== 'sign' && a.slot !== 'facade') return no('Không có kiểu mặc định này.')
        b[a.slot] = ''
        return ok()
      }
      const it = typeof a.item === 'string' ? ITEM[a.item] : undefined
      const slot = it && BRANCH_STYLE[it.group]
      if (!it || !slot || !p.styles.includes(it.id)) return no('Bạn chưa có kiểu này.')
      b[slot] = it.id
      dropCache(state)
      return ok()
    }
    case 'wear': {
      if (a.slot !== 'cardFx' && a.slot !== 'frame') return no('Lệnh không hợp lệ.')
      if (a.item && !(p.styles.includes(a.item) && ITEM[a.item]?.group === (a.slot === 'cardFx' ? 'hieuUng' : 'khungTen'))) return no('Bạn chưa có kiểu này.')
      p[a.slot] = a.item || ''
      return ok()
    }
    case 'expandRoom': {
      const b = myBranch(a.branch)
      if (!b) return no('Không tìm thấy quán.')
      const why = whyNoExpand(state, b)
      if (why) return no(why)
      return open ? addPlan(p, { kind: 'expand', branch: b.id }) : expand(state, p, b)
    }
    case 'saveLayout': {
      const b = myBranch(a.branch)
      return b && isFloor(b, a.floor) ? saveLayout(state, b, a.items, a.floor ?? 0) : no('Không tìm thấy quán.')
    }
    case 'autoLayout': {
      const b = myBranch(a.branch)
      if (!b || !isInt(a.style) || !LAYOUTS[a.style] || !isFloor(b, a.floor)) return no('Không có mẫu này.')
      if (a.floor) b.upper[a.floor - 1] = a.style
      else b.autoLayout = a.style
      layFloor(state, b, a.floor ?? 0, a.style)
      refit(state, b)
      const kept = b.items.filter((i) => !i.on && groupOf(i.t) === 'ban').length
      return ok(`Đã sắp xếp theo kiểu "${LAYOUTS[a.style]}".${kept ? ` ${kept} bộ bàn ghế dư đang cất kho.` : ''}`)
    }
    case 'startPromo': {
      const b = myBranch(a.branch)
      const s = myStaff(a.staff)
      if (!b || !s || !Object.hasOwn(PROMO_NAMES, a.kind) || !isInt(a.day)) return no('Chương trình không hợp lệ.')
      const why = whyNoPromo(state, p, s, b, a.kind, a.day)
      if (why) return no(why)
      const cost = promoCost(state, s, a.kind)
      if (available(state, p) < cost) return poor(cost)
      const x = addPromo(state, p, s, b, a.kind, a.day)
      return ok(a.kind === 'pheBinh' ? `Nhà phê bình sẽ chấm ${b.name} trong ngày ${x.day}. ${s.name} lo việc đón tiếp.` : `${s.name} chạy ${PROMO_NAMES[a.kind].toLowerCase()} cho ${b.name} từ ngày ${x.day} đến hết ngày ${x.end}.`)
    }
    case 'cancelPromo': {
      const x = p.promos.find((y) => y.id === a.promo)
      if (!x) return no('Không tìm thấy chương trình.')
      if (x.day <= state.day) return no('Chương trình đang chạy, không rút lại được.')
      cancelPromo(state, p, x)
      return ok(`Đã hủy ${PROMO_NAMES[x.kind].toLowerCase()}.${x.paid ? ` Hoàn lại ${xu(x.paid)}.` : ''}`)
    }
    case 'buyStar': {
      const b = myBranch(a.branch)
      if (!b) return no('Không tìm thấy quán.')
      const miss = starMissing(b)
      if (miss.length) return no(`Còn thiếu: ${miss.join(', ')}.`)
      const cost = starCost(state, b.stars)
      if (available(state, p) < cost) return poor(cost)
      p.cash -= cost
      // tiền lên sao giữ nguyên giá trị trong tài sản, nên theo đuổi sao không làm thua cuộc đua
      state.lots[b.lot]!.invested += cost / CONFIG.buildingEffect.resale
      b.stars++
      gainXp(state, p, 'saoQuan')
      giveGems(state, p, H.star.gems)
      dropCache(state)
      notify(state, null, `${b.name} của ${p.name} đạt ${b.stars} Sao Bếp Vàng!`, 'tot', [p.id])
      return ok(`${b.name} đạt ${b.stars} Sao Bếp Vàng, nhận ${H.star.gems} kim cương!`)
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
      if (state.auctions.some((x) => x.lot === l.id)) return no('Lô đang được ngân hàng đấu giá.')
      if (isShop(l.building)) return no('Hãy đóng cửa quán trước khi bán đất.')
      const lock = pledgeLock(p, l.id)
      if (lock) return no(lock)
      const money = Math.round(landPrice(state, l) * CONFIG.land.sellBack + l.invested * CONFIG.buildingEffect.demolishRefund)
      p.cash += money
      l.owner = null
      l.building = null
      l.invested = 0
      dropCache(state)
      return ok(`Đã bán lô đất, nhận ${xu(money)}.`)
    }
    case 'build': {
      const l = lotOf(a.lot)
      if (!l) return no('Không có lô này.')
      if (typeof a.building !== 'string' || !Object.hasOwn(CONFIG.buildings, a.building)) return no('Không có công trình này.')
      if (a.shop !== undefined && !isKind(a.shop)) return no('Không có loại quán này.')
      if (open) {
        const why = whyNoBuild(state, p, l, a.building, a.shop)
        const planned = p.plans.some((x) => x.kind === 'land' && x.lot === l.id)
        if (why && !why.startsWith('Không đủ tiền') && !(planned && l.owner === null)) return no(why)
        return addPlan(p, { kind: 'build', lot: l.id, building: a.building, shop: a.shop })
      }
      return build(state, p, l, a.building, a.shop)
    }
    case 'demolish': {
      const l = lotOf(a.lot)
      if (!l || l.owner !== p.id || !l.building) return no('Không có công trình để phá.')
      if (open) return no('Chỉ phá công trình khi đóng cửa.')
      if (l.start) return no('Không thể phá quán đầu tiên.')
      if (state.takeovers.some((t) => t.lot === l.id)) return no('Lô đang bị đề nghị thâu tóm.')
      if (state.auctions.some((x) => x.lot === l.id)) return no('Lô đang được ngân hàng đấu giá.')
      const lock = pledgeLock(p, l.id)
      if (lock) return no(lock)
      const b = branchAt(state, l.id)
      if (b) {
        loseBranch(state, p.id, b)
        state.branches = state.branches.filter((x) => x !== b)
      }
      const money = Math.round(l.invested * CONFIG.buildingEffect.demolishRefund)
      p.cash += money
      l.building = null
      l.invested = 0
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
    case 'buyout': {
      const l = lotOf(a.lot)
      if (!l) return no('Không có lô này.')
      if (open) return no('Chỉ hỏi mua quán khi đóng cửa.')
      return offerBuyout(state, p, l, a.price)
    }
    case 'defend': {
      const t = state.takeovers.find((x) => x.id === a.takeover && x.defender === p.id)
      if (!t) return no('Đề nghị này đã kết thúc.')
      const err = resolveTakeover(state, t, !!a.keep)
      return err ? no(err) : ok()
    }
    case 'borrow':
      return borrow(state, p, a.amount, a.lots ?? [])
    case 'borrowAid':
      return borrowAid(state, p, a.amount)
    case 'repay':
      return repay(state, p, a.loan, a.amount)
    case 'mergeLoans':
      return mergeLoans(state, p, a.loans, a.lots)
    case 'setCollateral':
      return setCollateral(state, p, a.loan, a.lots)
    case 'payInterest':
      return payInterest(state, p)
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
