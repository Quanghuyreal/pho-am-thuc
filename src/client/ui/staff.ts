import { CONFIG, RARITY, ROLE_NAMES } from '../../shared/config.ts'
import { skillsOf } from '../../shared/data/skills.ts'
import { dec, num, pct, xu } from '../../shared/format.ts'
import { marketerMax, PROMO_NAMES, promoOf, promoSkill } from '../../shared/rules/marketing.ts'
import { canEnhance, enhanceCost, fairWageOf, MAX_RARITY, staffSpeed, starUpCost } from '../../shared/rules/staff.ts'
import type { Role } from '../../shared/types.ts'
import type { ClientView, MyStaff } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, lockText, badge, branchTabs, can, confirmBtn, current, free, head, select, stepper, tabs } from './bits.ts'
import { esc, stars } from './html.ts'
import { ICON } from './icons.ts'
import { portrait, rarityTag, staffCard, staffRow } from './staffCard.ts'

const roles = [['all', 'Mọi vị trí'], ...(Object.keys(ROLE_NAMES) as Role[]).map((r) => [r, ROLE_NAMES[r]])] as [string, string][]
const rarities = [['all', 'Mọi độ hiếm'], ...RARITY.map((r, i) => [String(i), `Bậc ${r}`])] as [string, string][]
const starList = [['all', 'Mọi sao'], ...[1, 2, 3, 4, 5].map((n) => [String(n), `${n} sao`])] as [string, string][]
const sorts = [['bac', 'Độ hiếm cao trước'], ['cap', 'Cấp cao trước'], ['luong', 'Lương cao trước'], ['vui', 'Buồn nhất trước']] as const

/** Trước và sau khi nâng: người tiếp thị tính theo tay nghề, người khác theo tốc độ */
const power = (a: MyStaff, b: MyStaff) => (a.role === 'marketer' ? `Tay nghề ${pct(promoSkill(a))} thành ${pct(promoSkill(b))}` : `Tốc độ x${dec(staffSpeed(a), 2)} thành x${dec(staffSpeed(b), 2)}`)
/** Nâng cấp luôn nói trước lương hợp lý sẽ lên bao nhiêu */
function upgradeRow(v: ClientView, s: MyStaff): string {
  if (v.me.locks.nangSao) return `<button disabled style="width:100%">${ICON.khoa} Nâng sao, đập thẻ</button><div class="small soft">${lockText(v, 'nangSao')}.</div>`
  const fee = s.star < CONFIG.staff.maxStar ? starUpCost(v, s) : 0
  if (s.star < CONFIG.staff.maxStar) {
    const next = { ...s, star: s.star + 1 }
    return `<button class="gold" style="width:100%" ${free(v) >= fee ? '' : 'disabled'} ${act({ type: 'starUp', staff: s.id })}>Lên ${s.star + 1} sao, ${xu(fee)}</button><div class="small soft">${power(s, next)}. Lương hợp lý ${num(s.fair)} thành ${num(fairWageOf(next))} xu.</div>`
  }
  if (!canEnhance(s)) return '<div class="tag">Bậc cao nhất, không ai hơn được</div>'
  return `<button class="main" style="width:100%" data-do="smash" data-id="${s.id}">Đập thẻ lên bậc ${RARITY[s.rarity + 1]}</button><div class="small soft">Tỉ lệ ${pct(s.rate)}, mỗi lần ${xu(enhanceCost(v, s.rarity))}.</div>`
}

/** Người tiếp thị đang lo việc gì, ở quán nào */
function jobNow(v: ClientView, id: number) {
  const x = promoOf(v.me, id)
  if (!x) return 'Đang rảnh, làm cho cả chuỗi'
  return `${PROMO_NAMES[x.kind]} ở ${esc(v.branches.find((b) => b.id === x.branch)?.name ?? '')}, ${x.day > v.day ? `từ ngày ${x.day}` : `tới hết ngày ${x.end}`}`
}
const fullMarketers = (v: ClientView) => v.me.staff.filter((s) => s.role === 'marketer').length >= marketerMax(v.branches.length)
const chainNote = (v: ClientView) => `<div class="small soft">${v.me.locks.tiepThi ? `${lockText(v, 'tiepThi')}.` : `Làm cho cả chuỗi, không chiếm chỗ của quán. Bạn đang có ${v.me.staff.filter((s) => s.role === 'marketer').length}/${marketerMax(v.branches.length)} người.`}</div>`

function mine(v: ClientView, list: MyStaff[]) {
  const shown = list.slice(0, S.more * 2)
  return (
    shown
      .map((s) => {
        const wage = S.wageEdit[s.id] ?? s.wage
        const trained = s.trainedDay === v.day
        const planned = v.me.plans.some((p) => p.kind === 'train' && p.staff === s.id)
        const openSlots = s.slots - s.skills.length
        const foot = `${openSlots > 0 ? `<button class="good" style="width:100%;margin-top:8px" data-do="skill" data-id="${s.id}">Chọn skill mới (${openSlots} ô trống)</button>` : ''}
        <div class="col" style="margin-top:8px">${upgradeRow(v, s)}</div>
        <div class="row sp" style="margin-top:8px"><span class="small">Lương hợp lý ${num(s.fair)}<br>Bận rộn ${pct(s.load)}</span>${stepper('wage', s.id, num(wage))}</div>
        <div class="row wrap" style="margin-top:8px">
          ${s.level >= CONFIG.staff.maxLevel ? '<span class="tag">Cấp cao nhất</span>' : `<button class="good grow" ${trained || planned || !can(v, s.trainCost) ? 'disabled' : ''} ${act({ type: 'train', staff: s.id })}>${planned ? 'Sẽ học khi đóng cửa' : trained ? 'Đã học hôm nay' : `Đào tạo ${num(s.trainCost)} xu`}</button>`}
          ${confirmBtn('nghi' + s.id, { type: 'fire', staff: s.id }, 'Cho nghỉ', 'Cho nghỉ thật?', false)}
          ${s.role === 'marketer' ? `<span class="tag">${jobNow(v, s.id)}</span>` : v.branches.length > 1 ? `<select name="chuyen" data-do="move" data-id="${s.id}" aria-label="Chuyển sang quán khác">${v.branches.map((x) => `<option value="${x.id}" ${x.id === s.branchId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}
        </div>`
        const quick = openSlots > 0 ? `<button class="good" data-do="skill" data-id="${s.id}">Chọn skill</button>` : ''
        return staffRow(s, S.staffOpen === s.id, s.role === 'marketer' ? jobNow(v, s.id).toLowerCase() : `lương ${num(s.wage)}, bận ${pct(s.load)}`, quick) + (S.staffOpen === s.id ? staffCard(s, foot) : '')
      })
      .join('') + (list.length > shown.length ? `<button data-do="more">Xem thêm ${Math.min(12, list.length - shown.length)} người (còn ${list.length - shown.length})</button>` : '')
  )
}

export function staffPanel(v: ClientView): string {
  const list = [['doi', `Đội của tôi (${v.me.staff.length})`], ['cho', `Chợ việc (${v.market.length})`], ['moi', `Mời về (${v.poachable.length})`]] as const
  const ok = (s: { role: Role; rarity: number; star: number }) => (S.roleFilter === 'all' || S.roleFilter === s.role) && (S.rarityFilter === 'all' || Number(S.rarityFilter) === s.rarity) && (S.starFilter === 'all' || Number(S.starFilter) === s.star)
  const filters = `<div class="filters">${select('roleFilter', 'Lọc theo vị trí', S.roleFilter, roles)}${select('rarityFilter', 'Lọc theo độ hiếm', S.rarityFilter, rarities)}${select('starFilter', 'Lọc theo sao', S.starFilter, starList)}${S.staffTab === 'doi' ? select('staffSort', 'Sắp xếp', S.staffSort, sorts) : ''}</div>`
  const b = current(v)
  const dest = b ? `Người mời về sẽ làm ở <b>${esc(b.name)}</b>.` : '<b>Bạn chưa có quán nào.</b> Hãy xây quán trên đất của bạn ở Bản đồ trước, rồi mới mời người được.'
  let body = ''
  if (S.staffTab === 'doi') {
    const all = v.me.staff.filter((s) => ok(s) && (v.branches.length < 2 || S.branchFilter === 'tatca' || s.branchId === b?.id || s.role === 'marketer'))
    const key = { bac: (s: MyStaff) => -(s.rarity * 100 + s.star * 10 + s.level / 10), cap: (s: MyStaff) => -s.level, luong: (s: MyStaff) => -s.wage, vui: (s: MyStaff) => s.mood }[S.staffSort]
    all.sort((x, y) => key(x) - key(y))
    body = `${v.branches.length > 1 ? tabs('branchfilter', S.branchFilter, [['quan', 'Ở một quán'], ['tatca', 'Ở mọi quán']]) + (S.branchFilter === 'quan' ? branchTabs(v) : '') : ''}<div class="small soft">Tổng lương ${xu(v.me.wages)} mỗi ngày${v.day < v.me.wageStart ? `, <b>được miễn tới hết ngày ${v.me.wageStart - 1}</b>` : ''}.${b ? ` ${esc(b.name)}: ${v.me.staff.filter((s) => s.branchId === b.id).length}/${b.staffCap} chỗ.` : ''} Bấm vào từng người để đào tạo, nâng sao, đổi lương.</div>${mine(v, all)}`
    if (!all.length) body += '<div class="tip">Chưa có ai khớp bộ lọc. Sang Chợ việc để tuyển thêm.</div>'
  } else if (S.staffTab === 'cho') {
    body = branchTabs(v) + `<div class="tip small">Chợ dùng chung cho mọi người chơi, mỗi ngày làm mới một lần. Ai trả lương cao hơn sẽ được. Bấm vào từng người để xem skill và đổi mức lương. ${dest}</div>`
    body += v.market
      .filter(ok)
      .slice(0, S.more)
      .map((c) => {
        const wage = S.wageEdit[c.id] ?? c.myOffer ?? Math.max(c.ask, c.fair)
        const rivals = c.rivals ? `<span class="minus small">${c.rivals} chủ quán khác đang mời</span>` : '<span class="small soft">Chưa ai mời</span>'
        const chain = c.role === 'marketer'
        const shut = chain && (!!v.me.locks.tiepThi || fullMarketers(v))
        const foot = `${chain ? chainNote(v) : ''}<div class="row sp" style="margin-top:8px"><span>${rivals}${c.endsIn !== null ? `<br><span class="small">Chọn quán sau ${Math.ceil(c.endsIn)} giây</span>` : ''}</span>${stepper('wage', c.id, num(wage))}</div>
        <div class="row" style="margin-top:8px"><button class="good grow" ${b && !shut ? '' : 'disabled'} data-do="hire" data-id="${c.id}" data-wage="${wage}">${c.myOffer !== null ? `Đã mời ${num(c.myOffer)} xu${wage !== c.myOffer ? ', đổi giá' : ''}` : `Mời với lương ${num(wage)} xu`}</button>${c.myOffer !== null ? `<button ${act({ type: 'cancelHire', candidate: c.id })}>Rút lại</button>` : ''}</div>`
        const open = S.staffOpen === c.id
        const quick = c.myOffer !== null ? `<button ${act({ type: 'cancelHire', candidate: c.id })}>Rút lại</button>` : `<button class="good" ${b && !shut ? '' : 'disabled'} data-do="hire" data-id="${c.id}" data-wage="${wage}">Mời ${num(wage)} xu</button>`
        return staffRow({ ...c, wage: c.ask, mood: null }, open, `${c.myOffer !== null ? `<b class="plus">bạn đã mời ${num(c.myOffer)} xu</b>` : `muốn ${num(c.ask)} xu`}${c.rivals ? `, ${c.rivals} chủ khác đang mời` : ''}${c.endsIn !== null ? `, chọn quán sau ${Math.ceil(c.endsIn)} giây` : ''}`, open ? '' : quick) + (open ? staffCard({ ...c, wage: c.ask, wageLabel: 'Muốn ít nhất', mood: null }, foot) : '')
      })
      .join('')
    const total = v.market.filter(ok).length
    if (!total) body += '<div class="box">Hôm nay chợ không có ai đúng bộ lọc này. Chợ có người mới mỗi sáng.</div>'
    if (total > S.more) body += `<button data-do="more">Xem thêm (còn ${total - S.more})</button>`
  } else {
    body = branchTabs(v) + `<div class="tip small">Nhân viên đang chán nản ở quán đối thủ. Cuối ngày họ sẽ sang nếu chủ cũ không kịp tăng lương. Người từ bậc S trở lên thì phải bồi thường cho chủ cũ một nửa số xu đã đầu tư. ${dest}</div>`
    body += v.poachable
      .filter(ok)
      .slice(0, S.more)
      .map((s) => {
        const wage = S.wageEdit[s.id] ?? s.myOffer ?? s.need
        const open = S.staffOpen === s.id
        const okay = b && free(v) >= s.fee && !(s.role === 'marketer' && (v.me.locks.tiepThi || fullMarketers(v)))
        const go = `${okay ? '' : 'disabled'} data-do="poach" data-id="${s.id}" data-wage="${wage}"`
        const where = v.branches.length > 1 && b && s.role !== 'marketer' ? `Mời về ${esc(b.name)}` : 'Mời về làm'
        const note = `${s.myOffer !== null ? `<b class="plus">bạn đã mời ${num(s.myOffer)} xu</b>` : `cần ít nhất ${num(s.need)} xu`}, đang ở ${esc(v.players[s.owner]!.name)}${s.fee ? `, bồi thường ${num(s.fee)} xu` : ''}`
        return staffRow({ ...s, wage: s.need }, open, note, open || s.myOffer !== null ? '' : `<button class="good" ${go} title="${where}">Mời ${num(wage)} xu</button>`) + (!open ? '' : staffCard({ ...s, wage: s.need, wageLabel: 'Trả ít nhất' }, `<div class="row sp" style="margin-top:8px"><span class="small">Đang làm cho<br>${badge(v, s.owner, 20)} ${esc(v.players[s.owner]!.name)}</span>${stepper('wage', s.id, num(wage))}</div>${s.fee ? `<div class="small minus">Bồi thường chủ cũ ${xu(s.fee)} khi mời thành công.</div>` : ''}${s.role === 'marketer' ? chainNote(v) : ''}<button class="good" style="width:100%;margin-top:8px" ${go}>${s.myOffer !== null ? `Đã mời ${num(s.myOffer)} xu` : where}</button>`))
      })
      .join('')
    if (!v.poachable.length) body += '<div class="box">Hiện không có ai muốn đổi chỗ làm.</div>'
  }
  return `${head('Nhân sự')}<div class="body">${tabs('stafftab', S.staffTab, list)}${filters}${body}</div>`
}

/** Cảnh đập thẻ: búa gõ, thẻ rung, thành công thì bung sáng, thất bại thì thẻ nứt nhẹ rồi lành */
export function smashModal(v: ClientView): string {
  const m = S.smash!
  const s = v.me.staff.find((x) => x.id === m.id)
  if (!s) return ''
  const hitting = m.phase === 'dap'
  // trong lúc búa đang gõ vẫn hiện bậc cũ, không để lộ kết quả
  const { rarity: shown, star } = hitting && m.from ? m.from : s
  const cost = enhanceCost(v, s.rarity)
  const up = { ...s, rarity: Math.min(MAX_RARITY, s.rarity + 1), star: 1 }
  const ready = canEnhance(s)
  const budget = Math.max(cost, m.budget || cost * 5)
  const word = m.phase === 'ok' ? `<div class="big plus">Lên bậc ${RARITY[s.rarity]}!</div><div>Dùng ${xu(m.result!.spent)} sau ${m.result!.tries} lần đập. ${s.slots > s.skills.length ? 'Có thêm ô skill mới.' : ''} Lương hợp lý giờ là ${num(s.fair)} xu.</div>` : m.phase === 'hong' ? `<div class="big minus">Chưa thành công</div><div>Đã dùng ${xu(m.result!.spent)} sau ${m.result!.tries} lần đập. Thẻ vẫn nguyên, lần sau tỉ lệ cao hơn.</div>` : ''
  return `<div class="veil"><div class="modal smash" ${hitting ? 'data-do="skipsmash"' : ''}><div class="row sp"><h2>Đập thẻ</h2><button class="ghost" data-do="closesmash" aria-label="Đóng">✕</button></div>
    <div class="anvil ${m.phase}"><div class="bigcard card r${shown}">${portrait(s.role, s.look, m.phase === 'ok' ? 'vui' : 'thuong', 116)}<div class="row sp">${rarityTag(shown)}${stars(star)}</div><div class="b">${esc(s.name)}</div><i class="crack"></i></div><span class="rays"></span><span class="hammer">${ICON.bua}</span></div>
    <div class="col">${hitting ? '<div class="center">Đang đập... <button data-do="skipsmash">Bỏ qua cảnh này</button></div>' : `<div class="center">${word}</div>${ready ? `
      <div class="odds"><div><span class="small">Tỉ lệ lần này</span><b>${pct(s.rate)}</b></div><div><span class="small">Nếu thất bại, lần sau</span><b>${pct(s.nextRate)}</b></div><div><span class="small">Giá một lần</span><b>${num(cost)} xu</b></div></div>
      <div class="small soft">Thành công: bậc ${RARITY[s.rarity]} thành ${RARITY[s.rarity + 1]}, về 1 sao, ${power(s, up).toLowerCase()}, lương hợp lý ${num(s.fair)} thành ${num(fairWageOf(up))} xu. Thất bại chỉ mất xu.</div>
      <button class="main" ${free(v) >= cost ? '' : 'disabled'} data-do="hit" data-n="1">Đập một lần, ${xu(cost)}</button>
      <div class="row wrap"><span class="grow">Đập liên tiếp, dừng khi thành công hoặc hết</span>${stepper('budget', s.id, num(budget))}</div>
      <button class="gold" ${free(v) >= budget ? '' : 'disabled'} data-do="hit" data-budget="${budget}">Đập liên tiếp, tối đa ${xu(budget)}</button>
      <div class="small soft">Bạn đang có ${xu(free(v))}.</div>` : `<div class="row">${s.slots > s.skills.length ? `<button class="good grow" data-do="skill" data-id="${s.id}">Chọn skill mới</button>` : ''}<button class="grow" data-do="closesmash">Xong</button></div>`}`}</div></div></div>`
}

export function skillModal(v: ClientView): string {
  const s = v.me.staff.find((x) => x.id === S.skillFor)
  if (!s) return ''
  const left = s.slots - s.skills.length
  return `<div class="veil"><div class="modal wide"><div class="row sp"><h2>Chọn skill cho ${esc(s.name)}</h2><button class="ghost" data-do="closeskill" aria-label="Đóng">✕</button></div>
    <div>${rarityTag(s.rarity)} ${ROLE_NAMES[s.role]}, còn ${left} ô trống. Skill đã học thì giữ mãi, không đổi được.</div>
    <div class="grid2">${skillsOf(s.role).map((k) => { const has = s.skills.includes(k.id); return `<div class="box row sp"><div class="grow"><div class="b">${k.name}</div><div class="small soft">${k.desc}.</div></div>${has ? '<span class="tag">Đã có</span>' : `<button class="good" ${left > 0 ? '' : 'disabled'} data-do="learn" data-id="${s.id}" data-k="${k.id}">Học</button>`}</div>` }).join('')}</div></div></div>`
}
