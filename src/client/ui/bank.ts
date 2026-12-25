/** Màn hình Ngân hàng: khoản đang vay, vay mới có thế chấp, gộp khoản và đổi tài sản. */
import { CONFIG } from '../../shared/config.ts'
import { num, pct, xu } from '../../shared/format.ts'
import { lendable, loanRisk, type Risk } from '../../shared/rules/bank.ts'
import type { Loan } from '../../shared/types.ts'
import type { ClientView, LotView } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, confirmBtn, free, head, kindName, lotName, tabs } from './bits.ts'
import { esc } from './html.ts'

const B = CONFIG.bank
const RISK: Record<Risk, { name: string; cls: string; mark: string; text: string }> = {
  xanh: { name: 'An toàn', cls: 'low', mark: '●', text: 'Tiền lãi nhẹ so với lãi quán làm ra.' },
  vang: { name: 'Cần để ý', cls: 'mid', mark: '▲', text: 'Tiền lãi ăn vào khá nhiều lợi nhuận. Một tháng vắng khách là khó trả.' },
  do: { name: 'Nguy hiểm', cls: 'high', mark: '■', text: 'Lợi nhuận hiện nay khó gánh tiền lãi. Rất dễ bị ngân hàng bán tài sản.' },
}
const chip = (r: Risk) => `<span class="risk ${RISK[r].cls}"><i aria-hidden="true">${RISK[r].mark}</i>${RISK[r].name}</span>`

const what = (l: LotView) => (l.shop ? l.shop.name : l.building ? CONFIG.buildings[l.building].name : 'đất trống')
const limitOf = (l: LotView) => Math.floor(lendable(l.price, l.value))
const sum = (v: ClientView, lots: number[], f: (l: LotView) => number) => lots.reduce((n, id) => n + f(v.lots[id]!), 0)
/** Lợi nhuận trung bình mỗi ngày của ba ngày gần nhất, chưa trừ lãi vay */
const dayProfit = (v: ClientView) => {
  const r = v.me.reports.slice(-3)
  return r.length ? r.reduce((n, x) => n + x.profit + x.stats.interest, 0) / r.length : 0
}
/** Lô mình còn đem thế chấp được; đang đổi tài sản hoặc gộp thì tính cả lô của các khoản ấy */
function usable(v: ClientView, keep: number[]) {
  const busy = new Set(v.me.loans.filter((l) => !keep.includes(l.id)).flatMap((l) => l.lots))
  return v.lots.filter((l) => l.owner === v.you && !busy.has(l.id) && !v.takeovers.some((t) => t.lot === l.id) && !v.auctions.some((a) => a.lot === l.id))
}
/** Đất mất giá làm khoản cũ vượt hạn mức thì phần vượt trừ vào hạn mức mới, giống hệt luật ở máy chủ */
function overUsed(v: ClientView) {
  const old = v.me.loans.filter((l) => l.lots.length)
  return Math.max(0, old.reduce((n, l) => n + l.principal, 0) - sum(v, old.flatMap((l) => l.lots), limitOf))
}
/** Nấc của thanh kéo: số tròn, riêng nấc cuối luôn đúng bằng hạn mức. Thanh kéo giữ số thứ tự nấc nên nhãn, nút và con trượt luôn khớp nhau. */
const loanStep = (limit: number) => (limit > 2000 ? 50 : 10)
export const loanNotches = (limit: number) => Math.max(0, Math.ceil((limit - B.minLoan) / loanStep(limit)))
export const loanAt = (limit: number, i: number) => Math.min(limit, B.minLoan + Math.max(0, Math.round(i)) * loanStep(limit))
export const loanNotch = (limit: number, amount: number) => (amount >= limit ? loanNotches(limit) : Math.max(0, Math.round((amount - B.minLoan) / loanStep(limit))))
export function bankState(v: ClientView) {
  const b = S.bank
  const keep = b.mode === 'gop' ? b.merge : b.mode === 'doi' && b.loan !== null ? [b.loan] : []
  const list = usable(v, keep)
  const lots = b.lots.filter((id) => list.some((l) => l.id === id))
  const limit = lots.length ? Math.max(0, sum(v, lots, limitOf) - (b.mode === 'vay' ? overUsed(v) : 0)) : v.me.bank.unsecuredLeft
  return { list, lots, limit, amount: loanAt(limit, loanNotch(limit, b.amount)) }
}
const rateOf = (v: ClientView, amount: number, secured: boolean) => (secured ? v.me.bank.tiers.reduce((r, t) => (amount >= t.from ? t.rate : r), v.me.bank.tiers[0]!.rate) : B.unsecuredRate)

/** Đang được bà con ủng hộ thì ghi lãi lúc này, rồi tới lãi thường */
const cut = (v: ClientView, rate: number) => (v.me.support && v.me.support.rate < rate ? v.me.support.rate : null)
const rateLine = (v: ClientView, rate: number) => (cut(v, rate) === null ? `${pct(rate)} mỗi tháng` : `<b>${pct(cut(v, rate)!)}</b> trong đợt ủng hộ, sau đó ${pct(rate)} mỗi tháng`)
const monthLine = (v: ClientView, sum: number, rate: number) => (cut(v, rate) === null ? xu(Math.round(sum * rate)) : `<b>${xu(Math.round(sum * cut(v, rate)!))}</b>, sau đó ${xu(Math.round(sum * rate))}`)

function picker(v: ClientView, list: LotView[], lots: number[]) {
  if (!list.length) return '<div class="soft">Bạn không còn tài sản nào chưa thế chấp.</div>'
  return `<div class="row sp"><span class="b">Tài sản thế chấp</span><button class="ghost" data-do="bankall">${lots.length === list.length ? 'Bỏ chọn hết' : 'Chọn hết'}</button></div>
    <div class="assets">${[...list].sort((a, b) => limitOf(b) - limitOf(a)).map((l) => `<label class="check"><input type="checkbox" name="thechap" data-do="banklot" data-id="${l.id}" ${lots.includes(l.id) ? 'checked' : ''}/><span class="grow">${esc(what(l))}<br><span class="small soft">${lotName(l)}</span></span><span class="num">${num(limitOf(l))} xu</span></label>`).join('')}</div>`
}
const names = (v: ClientView, lots: number[]) => lots.map((id) => esc(what(v.lots[id]!)) + ' ở ' + lotName(v.lots[id]!)).join('; ')

/** Khoản ưu đãi trong đợt Bà con ủng hộ: hạn mức riêng, không thế chấp */
function aidBox(v: ClientView) {
  const h = v.me.support
  if (!h) return ''
  const rows = (more: string) => `<div class="kv"><span>Hạn mức còn lại</span><span>${xu(h.left)} trên ${xu(h.limit)}</span>${more}<span>Thế chấp</span><span>không cần</span></div>`
  if (h.left < B.minLoan) return `<div class="box col"><h3>Vay ưu đãi Bà con ủng hộ</h3>${rows('')}<div class="soft">Bạn đã vay hết phần ưu đãi. Trả bớt thì vay lại được trong đợt này.</div></div>`
  const amount = loanAt(h.left, loanNotch(h.left, S.bank.aid))
  const old = v.me.loans.find((l) => l.aid)
  const rate = Math.min(old?.rate ?? 1, rateOf(v, h.debt + amount, true))
  return `<div class="box col"><h3>Vay ưu đãi Bà con ủng hộ</h3>
    <label class="col"><span class="row sp"><span>Số tiền vay</span><b class="big num">${xu(amount)}</b></span>
      <input type="range" name="uudai" min="0" max="${loanNotches(h.left)}" step="1" value="${loanNotch(h.left, amount)}" ${h.left <= B.minLoan ? 'disabled' : ''} data-do="aidamount" aria-label="Số tiền vay ưu đãi" aria-valuetext="${xu(amount)}"/></label>
    ${rows(`<span>Lãi suất</span><span><b>${pct(Math.min(h.rate, rate))}</b> trong đợt ủng hộ</span>`)}
    <div class="small soft">Hết đợt, phần còn nợ tính lãi ${pct(rate)} mỗi tháng, tức ${xu(Math.round((h.debt + amount) * rate))}${old ? ' cho cả khoản ưu đãi' : ''}. Bạn trả dần lúc nào cũng được.</div>
    ${confirmBtn(`uudai${amount}`, { type: 'borrowAid', amount }, `Vay ưu đãi ${xu(amount)}`, 'Tôi hiểu, vay', false, 'gold')}</div>`
}

function borrowBox(v: ClientView) {
  const { list, lots, limit, amount } = bankState(v)
  const secured = lots.length > 0
  const ok = limit >= B.minLoan
  const rate = rateOf(v, amount, secured)
  const month = Math.round(amount * rate)
  const next = secured ? v.me.bank.tiers.find((t) => t.from > amount) : null
  const now = v.me.loans.reduce((n, l) => n + l.principal * l.rate, 0)
  const value = sum(v, lots, (l) => l.value)
  const risk = loanRisk(now + month, dayProfit(v) * B.monthDays, secured ? amount / value : 0)
  const key = `vay${amount}-${lots.join(',')}`
  return `<div class="box col"><h3>Vay thêm</h3>
    ${picker(v, list, lots)}
    ${ok ? `<label class="col"><span class="row sp"><span>Số tiền vay</span><b class="big num">${xu(amount)}</b></span>
      <input type="range" name="vay" min="0" max="${loanNotches(limit)}" step="1" value="${loanNotch(limit, amount)}" ${limit <= B.minLoan ? 'disabled' : ''} data-do="bankamount" aria-label="Số tiền vay" aria-valuetext="${xu(amount)}"/></label>
      <div class="kv"><span>Hạn mức</span><span>${xu(limit)}</span><span>Lãi suất</span><span>${rateLine(v, rate)} (${B.monthDays} ngày)</span><span>Tiền lãi mỗi tháng</span><span>${monthLine(v, amount, rate)}</span></div>
      ${next ? `<div class="small soft">${next.from <= limit ? `Vay từ ${xu(next.from)} thì lãi còn ${pct(next.rate)}.` : `Khoản từ ${xu(next.from)} được lãi ${pct(next.rate)}, cần thêm tài sản thế chấp.`}</div>` : ''}
      <div>${chip(risk)} <span class="small">${RISK[risk].text}</span></div>
      ${S.confirm === key ? `<div class="warn small">${secured ? `<b>Có thể mất:</b> ${names(v, lots)}. Thiếu tiền lãi quá ${B.graceDays} ngày thì ngân hàng đem bán đấu giá từ ${pct(B.saleStart)} giá trị.` : `Khoản này không cần thế chấp, nhưng thiếu tiền lãi quá ${B.graceDays} ngày thì ngân hàng vẫn được bán một lô đất của bạn.`} Lãi trừ vào cuối ngày ${v.me.bank.monthEnd}.</div>` : ''}
      ${confirmBtn(key, { type: 'borrow', amount, lots }, `Vay ${xu(amount)}`, 'Tôi hiểu, vay', false, 'gold')}` : `<div class="soft">${secured ? 'Tài sản đã chọn chưa đủ để vay, hãy chọn thêm.' : `Đã vay hết phần không cần thế chấp (${xu(B.unsecuredMax)}). Hãy chọn tài sản.`}</div>`}
    ${secured || !ok ? '' : `<div class="small soft">Chưa chọn tài sản nào: vay được tối đa ${xu(limit)}, lãi ${pct(B.unsecuredRate)}.</div>`}</div>`
}

function mergeBox(v: ClientView) {
  const { list, lots, limit } = bankState(v)
  const pick = v.me.loans.filter((l) => S.bank.merge.includes(l.id))
  const total = pick.reduce((n, l) => n + l.principal, 0)
  const old = pick.reduce((n, l) => n + l.principal * l.rate, 0)
  const rate = rateOf(v, total, true)
  const fee = Math.ceil(total * B.mergeFee)
  const why = pick.length < 2 ? 'Chọn ít nhất hai khoản.' : !lots.length || limit < total ? `Cần tài sản đủ hạn mức ${xu(total)}, đang chọn ${xu(lots.length ? limit : 0)}.` : free(v) < fee ? `Cần ${xu(fee)} tiền phí.` : ''
  return `<div class="box col"><h3>Gộp khoản vay</h3><div class="small soft">Gộp thành khoản lớn để được lãi thấp hơn, phí ${pct(B.mergeFee)} số tiền gộp.</div>
    <div class="assets">${v.me.loans.map((l) => `<label class="check"><input type="checkbox" name="gop" data-do="bankmerge" data-id="${l.id}" ${S.bank.merge.includes(l.id) ? 'checked' : ''}/><span class="grow">${xu(l.principal)}</span><span class="num">lãi ${pct(l.rate)}</span></label>`).join('')}</div>
    ${picker(v, list, lots)}
    <div class="kv"><span>Khoản mới</span><span>${xu(total)}, lãi ${pct(rate)}</span><span>Tiền lãi mỗi tháng</span><span>${xu(Math.round(old))} thành ${xu(Math.round(total * rate))}</span><span>Phí gộp</span><span>${xu(fee)}</span></div>
    ${why ? `<div class="small minus">${why}</div>` : ''}<button class="gold" ${why ? 'disabled' : ''} ${act({ type: 'mergeLoans', loans: pick.map((l) => l.id), lots })}>Gộp ${pick.length} khoản</button></div>`
}
function swapBox(v: ClientView, loan: Loan) {
  const { list, lots, limit } = bankState(v)
  const enough = lots.length > 0 && limit >= loan.principal
  return `<div class="box col"><h3>Đổi tài sản thế chấp</h3><div>Khoản ${xu(loan.principal)}, lãi ${pct(loan.rate)}. Tài sản mới phải đủ hạn mức cho số nợ còn lại.</div>
    ${picker(v, list, lots)}<div class="kv"><span>Hạn mức đang chọn</span><span class="${enough ? '' : 'minus'}">${xu(lots.length ? limit : 0)}</span></div>
    <div class="row"><button class="gold grow" ${enough ? '' : 'disabled'} ${act({ type: 'setCollateral', loan: loan.id, lots })}>Đổi tài sản</button><button data-do="bankmode" data-k="vay">Thôi</button></div></div>`
}

function loanCard(v: ClientView, l: Loan) {
  const value = sum(v, l.lots, (x) => x.value)
  const risk: Risk = l.warned ? 'do' : loanRisk(l.principal * l.rate, dayProfit(v) * B.monthDays, value ? l.principal / value : 0)
  const cash = Math.max(0, free(v))
  const part = Math.min(l.principal, Math.max(10, Math.round(l.principal / 4 / 10) * 10))
  const pay = (n: number, t: string) => `<button class="good grow" ${cash >= n ? '' : 'disabled'} ${act({ type: 'repay', loan: l.id, amount: n })}>${t} ${xu(n)}</button>`
  const links = l.lots.map((id) => `<button class="ghost link" data-do="gotolot" data-id="${id}">${esc(what(v.lots[id]!))}, ${lotName(v.lots[id]!)}</button>`).join('')
  return `<div class="box col"><div class="row sp"><span><b class="big num">${xu(l.principal)}</b>${l.aid ? ' <span class="small soft">vay ưu đãi</span>' : ''}</span>${chip(risk)}</div>
    <div class="kv"><span>Lãi suất</span><span>${rateLine(v, l.rate)}</span><span>Tiền lãi mỗi tháng</span><span>${monthLine(v, l.principal, l.rate)}</span><span>Vay từ</span><span>ngày ${l.day}</span></div>
    ${l.warned ? `<div class="warn small">Nợ đã vượt ${pct(B.marginCall)} giá trị thế chấp. Trước ngày ${l.warned + B.marginDays} hãy trả bớt hoặc đổi tài sản, nếu không ngân hàng sẽ bán.</div>` : ''}
    <div class="small"><span class="soft">Thế chấp:</span> ${l.lots.length > 2 ? `<details><summary>${l.lots.length} tài sản</summary>${links}</details>` : links || 'không cần'}</div>
    <div class="row wrap">${part < l.principal ? pay(part, 'Trả') : ''}${pay(l.principal, 'Trả hết')}${l.lots.length ? `<button class="grow" data-do="bankswap" data-id="${l.id}">Đổi tài sản</button>` : ''}</div></div>`
}

export function bankPanel(v: ClientView): string {
  const I = v.me.bank.interest
  const left = I.day - v.day
  const cash = free(v)
  const o = v.me.overdue
  const swap = v.me.loans.find((l) => l.id === S.bank.loan)
  const mode = S.bank.mode === 'gop' && v.me.loans.length < 2 ? 'vay' : S.bank.mode === 'doi' && !swap ? 'vay' : S.bank.mode
  const soon = v.me.loans.length > 0 && left <= B.noticeDays
  const help = v.me.support
  return `${head('Ngân hàng')}<div class="body">
    ${help ? `<div class="tip"><b>Bà con ủng hộ:</b> mọi khoản vay của bạn ${help.rate ? `chỉ tính lãi tối đa ${pct(help.rate)} mỗi tháng` : 'đang được miễn lãi'}. Đầu ngày ${help.until} bà con xem lại; hết đợt thì tính lãi như thường, không tính bù.</div>` : ''}
    ${o ? `<div class="warn col"><b>Thiếu ${xu(o.amount)} tiền lãi hoặc nợ đòi gấp.</b><div>Hết ngày ${o.by} chưa trả đủ thì ngân hàng bán tài sản của bạn, bắt đầu từ món nhỏ nhất đủ bù.</div><button class="main" ${v.me.cash > 0 ? '' : 'disabled'} ${act({ type: 'payInterest' })}>Trả ngay ${xu(Math.min(o.amount, Math.max(0, Math.floor(v.me.cash))))}</button></div>` : ''}
    ${v.me.loans.length && help && !I.amount ? `<div class="tip"><b>Cuối ngày ${I.day} không phải trả tiền lãi.</b></div>` : v.me.loans.length ? `<div class="${soon && cash < I.amount ? 'warn' : 'tip'}"><b>${left <= 0 ? 'Tối nay' : `Còn ${left} ngày`} trừ ${help && I.amount ? 'nhiều nhất ' : ''}${xu(I.amount)} tiền lãi</b> (cuối ngày ${I.day}). ${cash < I.amount ? `Hiện bạn còn thiếu ${xu(I.amount - Math.max(0, cash))}.` : `Bạn đang có ${xu(cash)}, đủ trả.`}</div>` : ''}
    ${v.me.loans.length ? `<div class="row sp"><h3>Đang nợ ${xu(v.me.debt)}</h3>${v.me.loans.length > 1 ? `<span class="small soft">${v.me.loans.length} khoản</span>` : ''}</div>${v.me.loans.map((l) => loanCard(v, l)).join('')}` : '<div class="tip">Bạn không nợ ngân hàng. Vay giúp mua đất sớm hơn, đổi lại mỗi tháng phải trả lãi và có thể mất tài sản thế chấp.</div>'}
    ${mode === 'vay' ? aidBox(v) : ''}
    ${mode !== 'doi' && v.me.loans.length > 1 ? tabs('bankmode', mode, [['vay', 'Vay thêm'], ['gop', 'Gộp khoản']]) : ''}
    ${mode === 'doi' ? swapBox(v, swap!) : mode === 'gop' ? mergeBox(v) : borrowBox(v)}
    <div class="box col"><h3>Biểu lãi suất</h3><table class="t2"><tr><th>Một khoản từ</th><th>Lãi mỗi tháng</th></tr>${v.me.bank.tiers.map((t) => `<tr><td>${t.from ? xu(t.from) : 'dưới mức đầu'}</td><td>${pct(t.rate)}</td></tr>`).join('')}<tr><td>Không thế chấp, tối đa ${xu(B.unsecuredMax)}</td><td>${pct(B.unsecuredRate)}</td></tr></table>
      <div class="small soft">Hạn mức bằng ${pct(B.landShare)} giá đất cộng ${pct(B.buildingShare)} giá trị công trình. Lãi suất giữ nguyên đến khi trả hết. Lô đang thế chấp không bán, không phá được.</div>
      <div class="small soft">Tiền mặt âm ${CONFIG.bankruptcy.days} ngày liên tiếp là phá sản.${v.me.negativeDays ? ` <span class="minus">Bạn đã âm ${v.me.negativeDays} ngày.</span>` : ''}</div></div></div>`
}
