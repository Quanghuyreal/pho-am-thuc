import { CONFIG } from '../../shared/config.ts'
import { isSnack } from '../../shared/data/dishes.ts'
import { dec, num, pct, signed, xu } from '../../shared/format.ts'
import { promoGain } from '../../shared/rules/estimate.ts'
import { criticOdds, marketerMax, PROMO_KINDS, PROMO_NAMES, promoCost, promoOf, promoPower, promoSkill, whyNoPromo } from '../../shared/rules/marketing.ts'
import type { PromoKind } from '../../shared/types.ts'
import type { ClientView, MyBranch } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, free, lockBox, tabs } from './bits.ts'
import { esc } from './html.ts'

export const marketers = (v: ClientView) => v.me.staff.filter((s) => s.role === 'marketer')
/** Người tiếp thị đang được chọn: ưu tiên người rảnh */
export function pickedMarketer(v: ClientView) {
  const all = marketers(v)
  return all.find((s) => String(s.id) === S.promoStaff) ?? all.find((s) => !promoOf(v.me, s.id)) ?? all[0]
}

/** Mấy ngày gần nhất đạt tới đâu so với mức cần để được công nhận */
function recentTable(b: MyBranch): string {
  const Q = CONFIG.shop.recognize
  const days = b.recent.filter((d) => d.groups > 0)
  if (!days.length) return '<div class="small soft">Chưa có ngày nào để xem lại. Đợi hết một ngày mở cửa rồi hãy hẹn.</div>'
  const cell = (ok: boolean, t: string) => `<td class="${ok ? 'plus' : 'minus'}">${ok ? '✓' : '✕'} ${t}</td>`
  return `<table class="recent small"><thead><tr><th>Ngày</th><th>Số nhóm (cần ${Q.minGroups})</th><th>Hài lòng (cần ${pct(Q.satisfaction)})</th></tr></thead><tbody>${days.map((d) => `<tr><td>${d.day}</td>${cell(d.groups >= Q.minGroups, num(d.groups))}${cell(d.sat >= Q.satisfaction, pct(d.sat))}</tr>`).join('')}</tbody></table>`
}

function criticPlan(b: MyBranch, sat: number, help: string): string {
  const Q = CONFIG.shop.recognize
  const o = criticOdds(b.recent, sat)
  if (!o) return recentTable(b)
  const miss: string[] = []
  if (o.groups < Q.minGroups + 2) miss.push(`Mới có trung bình ${dec(o.groups)} nhóm mỗi ngày. Chạy Quảng bá hoặc thêm món để đông khách hơn.`)
  if (o.sat < Q.satisfaction + 0.04) miss.push(`Hài lòng dự tính ${pct(o.sat)}. Thêm người ở khâu khách chờ lâu, nâng tay nghề đầu bếp hoặc bày quán đẹp hơn.`)
  const word = o.chance >= 0.8 ? 'Cao' : o.chance >= 0.5 ? 'Khá' : o.chance >= 0.25 ? 'Thấp' : 'Rất thấp'
  return `${recentTable(b)}<div class="kv"><span>${help}</span><span>+${dec(sat * 100)}%</span><span>Khả năng đạt</span><span class="${o.chance >= 0.5 ? 'plus' : 'minus'}">${word}, ${Math.round(o.chance * 20) * 5}%</span></div>${miss.map((t) => `<div class="small minus">${t}</div>`).join('')}`
}

/** Chọn chương trình, người chạy và ngày bắt đầu cho quán đang xem */
export function promoBox(v: ClientView, b: MyBranch): string {
  if (v.me.locks.tiepThi) return lockBox(v, 'tiepThi')
  const all = marketers(v)
  const mine = v.me.promos.filter((x) => x.branch === b.id)
  const running = mine.map((x) => {
    const s = all.find((y) => y.id === x.staff)
    const on = x.day <= v.day
    return `<div class="tip row sp"><span><b>${PROMO_NAMES[x.kind]}</b>, ${esc(s?.name ?? '')}<br><span class="small">${on ? `Đang chạy tới hết ngày ${x.end}` : x.end > x.day ? `Ngày ${x.day} đến ngày ${x.end}` : `Trong ngày ${x.day}`}</span></span>${on ? '' : `<button ${act({ type: 'cancelPromo', promo: x.id })}>Hủy${x.paid ? `, hoàn ${xu(x.paid)}` : ''}</button>`}</div>`
  }).join('')
  const top = `<div class="box col" id="tiepthi"><div class="row sp"><h3>Tiếp thị</h3><span class="tag">${all.length}/${marketerMax(v.branches.length)} người</span></div>${running}`
  const s = pickedMarketer(v)
  if (!s) return `${top}<div>Một nhân viên tiếp thị lo được cho cả chuỗi: đón nhà phê bình, quảng bá, chăm danh tiếng.</div><button class="good" data-do="findmarketer">Tuyển người tiếp thị</button></div>`
  // ai cũng đang bận thì chưa chọn thêm được gì
  if (all.every((x) => promoOf(v.me, x.id))) {
    const next = all.map((x) => promoOf(v.me, x.id)!).sort((x, y) => x.end - y.end)[0]!
    const place = v.branches.find((x) => x.id === next.branch)
    return `${top}<div class="small soft">${esc(all.find((x) => x.id === next.staff)!.name)} ${next.day > v.day ? 'đã nhận việc' : 'đang lo việc'}${place && place.id !== b.id ? ` ở ${esc(place.name)}` : ''} tới hết ngày ${next.end}. Xong rồi mới nhận chương trình tiếp theo.</div></div>`
  }
  const kinds = PROMO_KINDS.filter((k) => k !== 'pheBinh' || (!isSnack(b.kind) && !b.recognized))
  const kind: PromoKind = kinds.includes(S.promoKind) ? S.promoKind : kinds[0]!
  const last = Math.min(v.day + CONFIG.marketing.maxAhead, v.totalDays || Infinity)
  const days = Array.from({ length: Math.max(0, last - v.day) }, (_, i) => v.day + 1 + i)
  const good = days.filter((d) => !whyNoPromo(v, v.me, s, b, kind, d))
  const day = good.includes(Number(S.promoDay)) ? Number(S.promoDay) : (good[0] ?? v.day + 1)
  const why = days.length ? whyNoPromo(v, v.me, s, b, kind, day) : 'Ván sắp hết, không kịp chạy chương trình nữa.'
  const k = promoPower(s, kind)
  const cost = promoCost(v, s, kind)
  const gain = kind === 'quangBa' ? promoGain(v, b, k) : 0
  const full = b.lastFull ? b.lastFull[0] : 0
  const body = kind === 'pheBinh'
    ? `<div class="small">Trong ngày được chấm, ${esc(s.name)} đốc thúc cả quán: làm nhanh thêm ${pct(k.speed)}, khách vui hơn. Hôm sau nhân viên quán hơi mệt (tinh thần giảm ${Math.round(k.tired)}).</div>${criticPlan(b, k.sat, 'Hài lòng nhờ tiếp thị')}`
    : kind === 'quangBa'
      ? `<div class="small">Khách được mời gọi thêm món, mỗi hóa đơn cao hơn ${pct(k.spend)} trong ${k.days} ngày. Khách tìm đến cũng nhiều hơn khoảng ${pct(k.demand)}${full >= CONFIG.marketing.fullFrom ? `, nhưng bàn đang có khách ${pct(full)} thời gian nên phần này ít giúp được` : ''}.</div>${gain > 0 ? `<div class="kv"><span>Lời thêm cả đợt, đã trừ phí</span><span class="${gain > cost ? 'plus' : 'minus'}">khoảng ${signed(Math.round((gain - cost) / 10) * 10)} xu</span></div>` : ''}`
      : `<div class="small">Danh tiếng tăng nhanh thêm ${pct(k.rep)} trong ${k.days} ngày. Chỉ có ích khi khách đang hài lòng hơn mức danh tiếng hiện có (${dec(b.reputation)}).</div>`
  const opt = (value: string | number, cur: string | number, text: string) => `<option value="${value}" ${String(value) === String(cur) ? 'selected' : ''}>${text}</option>`
  return `${top}${tabs('promokind', kind, kinds.map((x) => [x, PROMO_NAMES[x]] as const))}
    <div class="row wrap"><label class="grow small">Người chạy<select name="promoStaff" data-do="pickset" data-k="promoStaff">${all.map((x) => { const busy = promoOf(v.me, x.id); return opt(x.id, s.id, `${esc(x.name)}, tay nghề ${pct(promoSkill(x))}${busy ? `, bận tới ngày ${busy.end}` : ''}`) }).join('')}</select></label>
    <label class="small">${kind === 'pheBinh' ? 'Ngày chấm' : 'Bắt đầu'}<select name="promoDay" data-do="pickset" data-k="promoDay">${days.map((d) => opt(d, day, `Ngày ${d}`)).join('')}</select></label></div>
    ${body}${why ? `<div class="small minus">${why}</div>` : ''}
    <button class="gold" ${why || free(v) < cost ? 'disabled' : ''} ${act({ type: 'startPromo', kind, staff: s.id, branch: b.id, day })}>${kind === 'pheBinh' ? `Hẹn nhà phê bình ngày ${day}` : `Chạy từ ngày ${day}`}, ${cost ? xu(cost) : 'không tốn phí'}</button></div>`
}

/** Thẻ của người tiếp thị nói rõ họ giúp được gì thay cho tốc độ làm việc */
export function marketerPerks(s: Parameters<typeof promoPower>[0]): string {
  const [c, q, d] = PROMO_KINDS.map((k) => promoPower(s, k)) as [ReturnType<typeof promoPower>, ReturnType<typeof promoPower>, ReturnType<typeof promoPower>]
  return `<div class="kv small"><span>${PROMO_NAMES.pheBinh}</span><span>hài lòng +${dec(c.sat * 100)}%</span><span>${PROMO_NAMES.quangBa}</span><span>hóa đơn +${pct(q.spend)}, khách +${pct(q.demand)}, ${q.days} ngày</span><span>${PROMO_NAMES.danhTieng}</span><span>+${pct(d.rep)}, ${d.days} ngày</span></div>`
}
