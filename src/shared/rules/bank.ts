import { CONFIG, ZONE_NAMES } from '../config.ts'
import { xu } from '../format.ts'
import type { ActionResult, GameState, Loan, Lot, Player } from '../types.ts'
import { notify } from './events.ts'
import { available } from './finance.ts'
import { branchesOf, buildingValue, landPrice, lotsOf, lotValue } from './land.ts'
import { costMul, roundCost, type Timed } from './pace.ts'
import { aidDebt, aidLeft, loanHelp, type LoanHelp } from './support.ts'

/**
 * Ngân hàng: mỗi khoản vay có lãi suất cố định và các lô thế chấp riêng. Lãi cộng dồn từng ngày, trừ một lần cuối tháng.
 */
const B = CONFIG.bank
const ok = (msg: string): ActionResult => ({ ok: true, msg })
const no = (msg: string): ActionResult => ({ ok: false, msg })

export const debtOf = (p: Pick<Player, 'loans'>) => p.loans.reduce((s, l) => s + l.principal, 0)
export const monthEnd = (day: number) => Math.ceil(day / B.monthDays) * B.monthDays
/** Các mốc tiền để được lãi thấp hơn, đã co giãn theo độ dài ván */
export const loanTiers = (s: Timed): { from: number; rate: number }[] => B.tiers.map(([v, rate]) => ({ from: roundCost(v * costMul(s)), rate }))
export function loanRate(s: Timed, amount: number, secured = true): number {
  if (!secured) return B.unsecuredRate
  let r = B.tiers[0]![1]
  for (const t of loanTiers(s)) if (amount >= t.from) r = t.rate
  return r
}
/** Lãi cộng thêm mỗi ngày của mọi khoản vay; `cap` = lãi tháng cao nhất khi đang được bà con ủng hộ */
export const dailyInterest = (p: Pick<Player, 'loans'>, cap = Infinity) => p.loans.reduce((s, l) => s + (l.principal * Math.min(l.rate, cap)) / B.monthDays, 0)
/**
 * Số tiền lãi sẽ bị trừ cuối tháng này nếu không vay hay trả gì thêm.
 * Đang được ủng hộ thì chỉ chắc chắn tới ngày xét lại, nên từ ngày đó tính theo lãi đã ký: con số này là mức cao nhất có thể.
 */
export function interestNext(s: Pick<GameState, 'day' | 'phase'>, p: Pick<Player, 'loans' | 'accrued'>, help: LoanHelp | null = null): { day: number; amount: number } {
  const first = s.phase === 'open' ? s.day : s.day + 1
  const day = monthEnd(first)
  const cheap = help ? Math.max(0, Math.min(day + 1, help.until) - first) : 0
  return { day, amount: Math.round(p.accrued + (cheap ? dailyInterest(p, help!.rate) * cheap : 0) + dailyInterest(p) * (day - first + 1 - cheap)) }
}

export type Risk = 'xanh' | 'vang' | 'do'
/** Mức rủi ro: tiền lãi mỗi tháng so với lợi nhuận mỗi tháng, và nợ so với giá trị thế chấp */
export function loanRisk(interest: number, profit: number, share: number): Risk {
  const load = interest <= 0 ? 0 : profit <= 0 ? Infinity : interest / profit
  if (load > B.risk[1]! || share > B.riskValue[1]!) return 'do'
  return load > B.risk[0]! || share > B.riskValue[0]! ? 'vang' : 'xanh'
}
/** Ngân hàng cho vay tối đa bao nhiêu trên lô này */
export const lendable = (price: number, value: number) => price * B.landShare + (value - price) * B.buildingShare
export const lotLimit = (state: GameState, l: Lot) => Math.floor(lendable(landPrice(state, l), landPrice(state, l) + buildingValue(state, l)))
export const loanLimit = (state: GameState, lots: number[]) => lots.reduce((s, id) => s + lotLimit(state, state.lots[id]!), 0)
export const loanValue = (state: GameState, lots: number[]) => lots.reduce((s, id) => s + lotValue(state, state.lots[id]!), 0)
export const loanOn = (p: Pick<Player, 'loans'>, lot: number) => p.loans.find((l) => l.lots.includes(lot))
export const unsecuredLeft = (p: Pick<Player, 'loans'>) => Math.max(0, B.unsecuredMax - p.loans.reduce((s, l) => s + (l.lots.length || l.aid ? 0 : l.principal), 0))

/** Các lô này có đem thế chấp được không; `keep` = khoản vay đang giữ sẵn lô thì vẫn tính */
function lotsProblem(state: GameState, p: Player, lots: unknown, keep: Loan[] = []): string | null {
  if (!Array.isArray(lots) || lots.length > state.lots.length || new Set(lots).size !== lots.length) return 'Danh sách tài sản không hợp lệ.'
  for (const id of lots) {
    const l = state.lots[id as number]
    if (!Number.isInteger(id) || !l || l.owner !== p.id) return 'Chỉ thế chấp được đất của bạn.'
    const on = loanOn(p, l.id)
    if (on && !keep.includes(on)) return 'Có lô đang thế chấp cho khoản vay khác.'
    if (state.takeovers.some((t) => t.lot === l.id) || state.auctions.some((a) => a.lot === l.id)) return 'Có lô đang bị thâu tóm hoặc đấu giá.'
  }
  return null
}

/** Câu nói về lãi của khoản vừa ký, kể cả lúc đang được bớt lãi */
const rateText = (state: GameState, p: Player, rate: number) => {
  const help = loanHelp(state, p.id)
  const normal = `lãi ${Math.round(rate * 100)}% mỗi tháng`
  return help && help.rate < rate ? `đang được bà con ủng hộ nên lãi ${Math.round(help.rate * 100)}%, sau đợt này ${normal}` : normal
}
export function borrow(state: GameState, p: Player, amount: number, lots: number[]): ActionResult {
  if (!Number.isInteger(amount) || amount <= 0) return no('Số tiền không hợp lệ.')
  if (amount < B.minLoan) return no(`Mỗi khoản vay ít nhất ${xu(B.minLoan)}.`)
  const bad = lotsProblem(state, p, lots)
  if (bad) return no(bad)
  if (!lots.length) {
    const left = unsecuredLeft(p)
    if (amount > left) return no(left ? `Không thế chấp thì chỉ vay thêm được ${xu(left)}.` : 'Đã vay hết phần không cần thế chấp, hãy chọn tài sản thế chấp.')
  } else {
    // đất mất giá thì phần nợ cũ vượt hạn mức cũng bị trừ vào hạn mức mới
    const old = p.loans.filter((l) => l.lots.length)
    const over = Math.max(0, old.reduce((s, l) => s + l.principal, 0) - loanLimit(state, old.flatMap((l) => l.lots)))
    const room = loanLimit(state, lots) - over
    if (amount > room) return no(`Tài sản đã chọn chỉ vay được ${xu(Math.max(0, room))}.`)
  }
  const rate = loanRate(state, amount, lots.length > 0)
  p.loans.push({ id: state.nextId++, principal: amount, rate, lots: [...lots], day: state.day, warned: 0 })
  p.cash += amount
  return ok(`Đã vay ${xu(amount)}, ${rateText(state, p, rate)}.`)
}

/** Vay ưu đãi của đợt Bà con ủng hộ: không thế chấp, có hạn mức riêng, cộng chung vào một khoản. Hết đợt thì tính lãi theo biểu có thế chấp. */
export function borrowAid(state: GameState, p: Player, amount: number): ActionResult {
  if (state.support?.player !== p.id) return no('Hiện không có khoản vay ưu đãi nào cho bạn.')
  if (!Number.isInteger(amount) || amount <= 0) return no('Số tiền không hợp lệ.')
  if (amount < B.minLoan) return no(`Mỗi khoản vay ít nhất ${xu(B.minLoan)}.`)
  const left = aidLeft(state, p)
  if (amount > left) return no(left >= B.minLoan ? `Chỉ vay ưu đãi thêm được ${xu(left)}.` : 'Đã vay hết phần ưu đãi.')
  const rate = loanRate(state, aidDebt(p) + amount)
  const old = p.loans.find((l) => l.aid)
  // vay thêm không bao giờ làm phần cũ phải chịu lãi cao hơn
  if (old) (old.principal += amount), (old.rate = Math.min(old.rate, rate))
  else p.loans.push({ id: state.nextId++, principal: amount, rate, lots: [], day: state.day, warned: 0, aid: true })
  p.cash += amount
  return ok(`Đã vay ưu đãi ${xu(amount)}, ${rateText(state, p, old?.rate ?? rate)}.`)
}

export function repay(state: GameState, p: Player, id: number, amount: number): ActionResult {
  const l = p.loans.find((x) => x.id === id)
  if (!l) return no('Không tìm thấy khoản vay.')
  if (!Number.isInteger(amount) || amount <= 0) return no('Số tiền không hợp lệ.')
  const v = Math.min(amount, l.principal)
  if (available(state, p) < v) return no('Không đủ tiền để trả nợ.')
  p.cash -= v
  payDown(p, l, v)
  return ok(l.principal ? `Đã trả ${xu(v)}, còn nợ ${xu(l.principal)}.` : `Đã trả hết khoản vay ${xu(v)}.`)
}
/** Khoản vay mất hết tài sản thế chấp mà vẫn còn nợ: phần còn lại thành tiền đòi gấp */
function callIn(p: Player, l: Loan, by: number) {
  if (l.lots.length || l.principal <= 0) return
  p.overdue = { amount: (p.overdue?.amount ?? 0) + l.principal, by: Math.min(by, p.overdue?.by ?? by) }
  p.loans = p.loans.filter((x) => x !== l)
}
function payDown(p: Player, l: Loan, v: number) {
  l.principal -= v
  if (l.principal <= 0) p.loans = p.loans.filter((x) => x !== l)
}

/** Gộp nhiều khoản thành một khoản lớn để được lãi thấp hơn */
export function mergeLoans(state: GameState, p: Player, ids: number[], lots: number[]): ActionResult {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length || ids.length < 2) return no('Chọn ít nhất hai khoản để gộp.')
  const list = p.loans.filter((l) => ids.includes(l.id))
  if (list.length !== ids.length) return no('Không tìm thấy khoản vay.')
  const bad = lotsProblem(state, p, lots, list)
  if (bad) return no(bad)
  const sum = list.reduce((s, l) => s + l.principal, 0)
  if (!lots.length) return no('Khoản gộp phải có tài sản thế chấp.')
  if (loanLimit(state, lots) < sum) return no(`Tài sản đã chọn chỉ đủ cho ${xu(loanLimit(state, lots))}, cần ${xu(sum)}.`)
  const fee = Math.ceil(sum * B.mergeFee)
  if (available(state, p) < fee) return no(`Không đủ tiền trả phí gộp ${xu(fee)}.`)
  p.cash -= fee
  p.loans = p.loans.filter((l) => !list.includes(l))
  const rate = loanRate(state, sum)
  p.loans.push({ id: state.nextId++, principal: sum, rate, lots: [...lots], day: state.day, warned: 0 })
  return ok(`Đã gộp thành khoản ${xu(sum)}, phí ${xu(fee)}, ${rateText(state, p, rate)}.`)
}

/** Đổi tài sản thế chấp: tài sản mới phải đủ hạn mức cho phần nợ còn lại */
export function setCollateral(state: GameState, p: Player, id: number, lots: number[]): ActionResult {
  const l = p.loans.find((x) => x.id === id)
  if (!l || !l.lots.length) return no('Không tìm thấy khoản vay có thế chấp.')
  const bad = lotsProblem(state, p, lots, [l])
  if (bad) return no(bad)
  if (!lots.length || loanLimit(state, lots) < l.principal) return no(`Tài sản mới chỉ đủ cho ${xu(loanLimit(state, lots))}, cần ${xu(l.principal)}.`)
  l.lots = [...lots]
  return ok('Đã đổi tài sản thế chấp.')
}

/** Vì sao chưa bán hoặc phá được lô này */
export const pledgeLock = (p: Player, lot: number) => (loanOn(p, lot) ? 'Lô đang thế chấp. Hãy trả khoản vay hoặc đổi tài sản thế chấp trước.' : null)

/** Lô đổi chủ: tiền nhận được trả khoản vay gắn với lô trước, còn dư mới về tay chủ cũ */
export function releaseLot(state: GameState, p: Player, lot: number, money: number): number {
  const l = loanOn(p, lot)
  if (!l) return money
  const v = Math.min(l.principal, Math.max(0, money))
  l.lots = l.lots.filter((x) => x !== lot)
  payDown(p, l, v)
  callIn(p, l, state.day + B.graceDays)
  if (v) notify(state, p.id, `Ngân hàng thu ${xu(v)} để trả khoản vay thế chấp bằng lô này.${l.principal ? ` Khoản vay còn ${xu(l.principal)}.` : ''}`)
  return money - v
}

// ---------- thu lãi và xử lý khi thiếu ----------

/** Trừ tiền đang đòi từ tiền mặt; trả về số đã trừ */
export function collect(p: Player, most = p.cash): number {
  const o = p.overdue
  if (!o) return 0
  const v = Math.min(o.amount, Math.max(0, Math.floor(most)))
  p.cash -= v
  o.amount -= v
  if (o.amount <= 0) p.overdue = null
  return v
}
export function payInterest(state: GameState, p: Player): ActionResult {
  if (!p.overdue) return no('Bạn không nợ lãi quá hạn.')
  if (p.cash <= 0) return no('Không có tiền mặt để trả.')
  // tiền đang giữ cho đấu giá, mua quán hay thâu tóm thì không đem trả lãi được
  const free = available(state, p)
  if (free <= 0) return no('Tiền mặt đang được giữ cho đấu giá hoặc mua quán.')
  const v = collect(p, free)
  return ok(p.overdue ? `Đã trả ${xu(v)}, còn thiếu ${xu(p.overdue.amount)}.` : `Đã trả đủ ${xu(v)} tiền lãi.`)
}

/** Cuối giờ mở cửa: cộng lãi trong ngày, cuối tháng thì trừ tiền. Trả về số tiền ngân hàng lấy hôm nay. */
export function settleBank(state: GameState, p: Player): number {
  const help = loanHelp(state, p.id)
  p.accrued += dailyInterest(p, help?.rate)
  let paid = collect(p)
  if (state.day % B.monthDays === 0 && p.accrued > 0) {
    const due = Math.round(p.accrued)
    p.accrued = 0
    if (due > 0) {
      p.overdue = { amount: due + (p.overdue?.amount ?? 0), by: p.overdue ? p.overdue.by : state.day + B.graceDays }
      paid += collect(p)
      if (p.overdue) notify(state, p.id, `Thiếu ${xu((p.overdue as { amount: number }).amount)} tiền lãi ngân hàng. Bạn có ${B.graceDays} ngày để xoay xở, quá hạn ngân hàng sẽ bán tài sản.`, 'xau')
      else notify(state, p.id, `Ngân hàng đã trừ ${xu(due)} tiền lãi tháng này.`)
    }
  }
  const next = monthEnd(state.day + 1)
  if (p.loans.length && next - state.day === B.noticeDays) {
    const due = interestNext({ day: state.day, phase: 'closed' }, p, help).amount
    if (due > 0) notify(state, p.id, `${B.noticeDays} ngày nữa ngân hàng trừ ${help ? 'nhiều nhất ' : ''}${xu(due)} tiền lãi.`)
  }
  // nợ vượt giá trị thế chấp quá nhiều
  for (const l of p.loans) {
    if (!l.lots.length) continue
    if (l.principal <= loanValue(state, l.lots) * B.marginCall) l.warned = 0
    else if (!l.warned) {
      l.warned = state.day
      notify(state, p.id, `Khoản vay ${xu(l.principal)} đã vượt ${Math.round(B.marginCall * 100)}% giá trị thế chấp. Trong ${B.marginDays} ngày hãy trả bớt hoặc đổi tài sản, nếu không ngân hàng sẽ bán.`, 'xau')
    }
  }
  return paid
}

/** Số tiền ngân hàng phải thu ngay bằng cách bán tài sản */
export function seizeNeed(state: GameState, p: Player): number {
  let need = p.overdue && state.day >= p.overdue.by ? p.overdue.amount : 0
  for (const l of p.loans) {
    if (l.lots.length && l.warned && state.day >= l.warned + B.marginDays) need += Math.max(0, Math.ceil(l.principal - loanValue(state, l.lots) * B.marginCall))
  }
  return need
}
/** Phần nợ phải trả ngay nếu lô này rời khỏi khoản vay */
const tied = (state: GameState, p: Player, lot: number) => {
  const l = loanOn(p, lot)
  return l ? Math.max(0, l.principal - loanLimit(state, l.lots.filter((x) => x !== lot))) : 0
}
export const seizePrice = (state: GameState, l: Lot) => Math.round(lotValue(state, l) * B.saleStart)

/** Chọn món nhỏ nhất đủ bù phần thiếu: không thế chấp trước, thế chấp sau, lô khởi đầu cuối cùng */
export function pickSeizure(state: GameState, p: Player, need: number): Lot | null {
  const free = lotsOf(state, p.id).filter((l) => !state.takeovers.some((t) => t.lot === l.id) && !state.auctions.some((a) => a.lot === l.id))
  const home = branchesOf(state, p.id).find((b) => b.id === p.firstBranch)?.lot
  const group = (l: Lot) => (l.start || l.id === home ? 2 : loanOn(p, l.id) ? 1 : 0)
  const list = free.map((l) => ({ l, g: group(l), net: seizePrice(state, l) - tied(state, p, l.id) }))
  for (const g of [0, 1, 2]) {
    const enough = list.filter((x) => x.g === g && x.net >= need).sort((a, b) => a.net - b.net || a.l.id - b.l.id)[0]
    if (enough) return enough.l
  }
  // không món nào đủ một mình: bán món lớn nhất trong nhóm được ưu tiên rồi xét tiếp
  for (const g of [0, 1, 2]) {
    const most = list.filter((x) => x.g === g && x.net > 0).sort((a, b) => b.net - a.net || a.l.id - b.l.id)[0]
    if (most) return most.l
  }
  return list.sort((a, b) => a.g - b.g || b.net - a.net)[0]?.l ?? null
}

/** Chia tiền bán tài sản: trả phần nợ gắn với lô, trả tiền đang đòi, còn dư về chủ */
export function settleSeizure(state: GameState, p: Player, l: Lot, price: number) {
  const loan = loanOn(p, l.id)
  let money = price
  // thu phần đang đòi trước, để một lần bán giải quyết xong việc
  // trừ thẳng vào tiền bán đất chứ không qua tiền mặt, vì tiền mặt có thể đang âm
  if (p.overdue) {
    const v = Math.min(money, p.overdue.amount)
    p.overdue.amount -= v
    money -= v
    if (p.overdue.amount <= 0) p.overdue = null
  }
  if (loan) {
    const rest = loan.lots.filter((x) => x !== l.id)
    const v = Math.min(money, loan.principal, Math.max(0, loan.principal - loanLimit(state, rest)))
    loan.lots = rest
    payDown(p, loan, v)
    money -= v
    callIn(p, loan, state.day)
  } else {
    // đang bị đòi vì nợ vượt giá trị thế chấp: trả bớt gốc
    for (const x of [...p.loans]) {
      const over = x.warned && state.day >= x.warned + B.marginDays ? Math.max(0, Math.ceil(x.principal - loanValue(state, x.lots) * B.marginCall)) : 0
      const v = Math.min(money, over)
      if (v <= 0) continue
      payDown(p, x, v)
      money -= v
    }
  }
  p.cash += money
  notify(state, p.id, `Ngân hàng bán lô ${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1}) được ${xu(price)}.${money ? ` Còn dư ${xu(money)} trả lại bạn.` : ''}`, 'xau')
}
