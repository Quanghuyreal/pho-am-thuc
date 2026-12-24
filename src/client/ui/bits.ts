import { CONFIG, ZONE_NAMES } from '../../shared/config.ts'
import { CUISINE_NAMES, DISH, isSnack, SNACK_NAMES, type Dish } from '../../shared/data/dishes.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { dec, num, signed, xu } from '../../shared/format.ts'
import type { Cuisine, ShopKind } from '../../shared/types.ts'
import type { ClientView, LotView, MyBranch } from '../../shared/view.ts'
import { iconSvg } from '../art/buildings.ts'
import { dishSvg } from '../art/dishes.ts'
import { chairSvg, itemFocus, itemSvg } from '../art/interior.ts'
import { svgDoc } from '../art/svg.ts'
import { S } from '../state.ts'
import { PLAYER_STYLES } from '../theme.ts'
import { esc, pic } from './html.ts'
import { ICON } from './icons.ts'

/** Các mảnh giao diện dùng chung cho mọi bảng */
export const free = (v: ClientView) => Math.floor(S.live?.cash ?? v.me.cash) - v.me.committed
export const money = (n: number) => `<span class="num ${n > 0 ? 'plus' : n < 0 ? 'minus' : ''}">${signed(n)} xu</span>`
export const badge = (v: ClientView, id: number, size = 26) => {
  const st = PLAYER_STYLES[v.players[id]!.color]!
  return `<span style="display:inline-flex;vertical-align:middle" title="${st.iconName}">${iconSvg(st.color, st.icon, size)}</span>`
}
export const lotName = (l: Pick<LotView, 'zone' | 'x' | 'y'>) => `${ZONE_NAMES[l.zone]} (${l.x + 1}, ${l.y + 1})`
export const head = (t: string) => `<header><h2>${t}</h2><button class="ghost" data-do="close" aria-label="Đóng bảng">✕</button></header>`
/** Đang mở cửa thì chỉ ghi kế hoạch, không cần đủ tiền ngay */
export const can = (v: ClientView, cost: number) => v.phase === 'open' || free(v) >= cost
export const act = (a: object) => `data-do="act" data-a='${JSON.stringify(a).replace(/'/g, '&#39;')}'`
export const stepper = (what: string, id: number | string, text: string) =>
  `<span class="stepper"><button data-do="step" data-what="${what}" data-id="${id}" data-d="-1" aria-label="Giảm">−</button><output>${text}</output><button data-do="step" data-what="${what}" data-id="${id}" data-d="1" aria-label="Tăng">+</button></span>`
export const confirmBtn = (key: string, a: object, text: string, sure: string, off: boolean, cls = '') =>
  S.confirm === key ? `<div class="row"><button class="main grow" ${act(a)}>${sure}</button><button data-do="unconfirm">Thôi</button></div>` : `<button class="${cls}" ${off ? 'disabled' : ''} data-do="confirm" data-key="${key}">${text}${off ? ' (khi đóng cửa)' : ''}</button>`
export const tabs = (doit: string, cur: string, list: readonly (readonly [string, string])[]) => `<div class="tabs">${list.map(([k, t]) => `<button class="${cur === k ? 'on' : ''}" data-do="${doit}" data-k="${k}">${t}</button>`).join('')}</div>`
export const select = (key: string, label: string, cur: string, list: readonly (readonly [string, string])[]) => `<select data-do="pickset" data-k="${key}" aria-label="${label}">${list.map(([k, t]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`

export const kindName = (k: ShopKind) => (isSnack(k) ? SNACK_NAMES[k] : `Món ${CUISINE_NAMES[k as Cuisine]}`)
export const medals = (n: number, size = 20) => `<span class="medals" role="img" aria-label="${n} Sao Bếp Vàng">${n ? `<span style="width:${size}px;height:${size}px">${ICON.bepvang}</span>x${n}` : ''}</span>`
export const rank = (b: { stars: number; recognized: boolean; kind: ShopKind }) => (b.stars ? `${b.stars} Sao Bếp Vàng` : b.recognized ? 'Đã được công nhận' : isSnack(b.kind) ? 'Quán món phụ' : 'Chưa được công nhận')
export const rep = (n: number) => `${dec(n)}/5`

export const dishPic = (d: Dish, w = 72) => pic(`dish:${d.id}`, () => dishSvg(d), w, Math.round((w * 52) / 64), esc(d.name))
export function itemPic(id: string, w = 78): string {
  const it = ITEM[id]!
  if (it.group === 'ghe') return pic(`it:${id}`, () => chairSvg(id, 2).replace('viewBox="0 0 90 100"', 'viewBox="12 14 66 76"'), w, w)
  if (it.group === 'latSan' || it.group === 'kieuTuong') {
    const [a, b] = it.look.split(',') as [string, string]
    const body = it.group === 'latSan' ? `<path d="M32 6L62 32L32 58L2 32z" fill="${a}" stroke="#3B2418" stroke-width="2.4"/><path d="M32 6L47 19L32 32L17 19zM32 32L47 45L32 58L17 45z" fill="${b}"/>` : `<rect x="4" y="6" width="56" height="52" rx="3" fill="${a}" stroke="#3B2418" stroke-width="2.4"/><rect x="5" y="42" width="54" height="15" fill="${b}"/><rect x="5" y="7" width="54" height="6" fill="${b}"/>`
    return pic(`it:${id}`, () => svgDoc(64, 64, body), w, w)
  }
  // đồ đạc: chỉ lấy ô vuông quanh món đồ, bỏ lề trống của khung hình trong quán
  const [x, y, half] = itemFocus(id)
  return pic(`it:${id}`, () => itemSvg(id, 0).replace(/viewBox="[^"]+"/, `viewBox="${x - half} ${y - half} ${half * 2} ${half * 2}"`).replace(/width="[\d.]+" height="[\d.]+"/, 'width="160" height="160"'), w, w)
}

export function branchTabs(v: ClientView) {
  if (v.branches.length < 2) return ''
  // nhiều quán thì dùng danh sách chọn cho gọn
  if (v.branches.length <= 3) return `<div class="opts">${v.branches.map((b) => `<button class="${b.id === S.branch ? 'on' : ''}" data-do="branch" data-id="${b.id}">${esc(b.name)}</button>`).join('')}</div>`
  return `<label class="row"><span class="b">Quán</span><select class="grow" data-do="branchsel" aria-label="Chọn quán">${v.branches.map((b) => `<option value="${b.id}" ${b.id === S.branch ? 'selected' : ''}>${esc(b.name)}, cấp ${b.level}${b.stars ? `, ${b.stars} sao` : ''}</option>`).join('')}</select></label>`
}
export const current = (v: ClientView): MyBranch | undefined => v.branches.find((x) => x.id === S.branch) ?? v.branches[0]

export function plansBox(v: ClientView) {
  if (!v.me.plans.length) return ''
  const text = v.me.plans.map((p) => {
    if (p.kind === 'land') return `Mua lô ${lotName(v.lots[p.lot]!)}, ${xu(v.lots[p.lot]!.price)}`
    if (p.kind === 'build') return `Xây ${(p.shop ? kindName(p.shop) : CONFIG.buildings[p.building].name).toLowerCase()} ở ${lotName(v.lots[p.lot]!)}, ${xu(v.buildCosts[p.building])}`
    if (p.kind === 'expand') return `Mở rộng phòng ăn ${esc(v.branches.find((b) => b.id === p.branch)?.name ?? '')}`
    return `Đào tạo ${esc(v.me.staff.find((s) => s.id === p.staff)?.name ?? '')}`
  })
  return `<div class="tip"><div class="b">Kế hoạch khi đóng cửa</div>${text.map((t, i) => `<div class="row sp"><span>${i + 1}. ${t}</span><button class="ghost" ${act({ type: 'cancelPlan', index: i })} aria-label="Bỏ kế hoạch">✕</button></div>`).join('')}</div>`
}
/** Những việc đang làm quán kém đi, dùng cho danh sách tóm tắt và bộ lọc */
export function troubles(v: ClientView, b: MyBranch): string[] {
  const out: string[] = []
  const staff = v.me.staff.filter((s) => s.branchId === b.id)
  if (!staff.some((s) => s.role === 'chef')) out.push('không có đầu bếp')
  if (!staff.some((s) => s.role === 'waiter')) out.push('không có phục vụ')
  const lost = Object.values(b.stats.lost).reduce((a, n) => a + n, 0)
  if (lost > 5 && lost > b.stats.groups * 0.3) out.push(`${num(lost)} nhóm bỏ về`)
  if (b.seats < b.seatMax) out.push(`thiếu ${b.seatMax - b.seats} ghế`)
  if (b.menu.length < b.menuSlots && v.me.owned.some((d) => !b.menu.includes(d) && DISH[d]?.cuisine === b.kind)) out.push('thực đơn còn chỗ')
  if (staff.some((s) => s.mood < CONFIG.mood.poachBelow)) out.push('có người muốn nghỉ')
  if (b.reputation < 2.2) out.push('danh tiếng thấp')
  return out
}
/** Lãi ước tính trong ngày của một quán */
export const profitOf = (v: ClientView, b: MyBranch) => {
  const s = b.stats
  const wages = s.wages || v.me.staff.filter((x) => x.branchId === b.id).reduce((a, x) => a + x.wage, 0)
  return Math.round(s.revenue + s.takeaway - s.ingredients - wages - s.upkeep)
}
