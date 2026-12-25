import { roomMax, SIZE_NAMES, storeyMax } from '../../shared/rules/land.ts'
import { LAYOUTS, roomSize } from '../../shared/rules/layout.ts'
import { CONFIG, ZONE_NAMES } from '../../shared/config.ts'
import { CUISINE_NAMES, DISH, isSnack, SNACK_NAMES, type Dish } from '../../shared/data/dishes.ts'
import { dec, num, signed, xu } from '../../shared/format.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { frameTier } from '../../shared/rules/investor.ts'
import { FEATURE_INFO } from '../../shared/rules/unlock.ts'
import type { Cuisine, Feature, ShopKind } from '../../shared/types.ts'
import type { ClientView, LotView, MyBranch } from '../../shared/view.ts'
import { iconSvg } from './icons.ts'
import { S } from '../state.ts'
import { PLAYER_STYLES } from '../theme.ts'
import { shot } from '../three/thumbs.ts'
import { esc } from './html.ts'
import { ICON } from './icons.ts'

/** Các mảnh giao diện dùng chung cho mọi bảng */
export const free = (v: ClientView) => Math.floor(S.live?.cash ?? v.me.cash) - v.me.committed
export const money = (n: number) => `<span class="num ${n > 0 ? 'plus' : n < 0 ? 'minus' : ''}">${signed(n)} xu</span>`
export const badge = (v: ClientView, id: number, size = 26) => {
  const st = PLAYER_STYLES[v.players[id]!.color]!
  return `<span style="display:inline-flex;vertical-align:middle" title="${st.iconName}">${iconSvg(st.color, st.icon, size)}</span>`
}
/** Khung tên: khung mua bằng kim cương, không thì khung theo mốc cấp nhà đầu tư */
const lum = (c: string) => [1, 3, 5].reduce((a, i, k) => a + (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2 * [0.2126, 0.7152, 0.0722][k]!, 0)
const TIERS = ['#C9B28C', '#B87333', '#9AA7B0', '#E0A100', '#4C8C4A', '#8445B8', '#D9432F']
export function frameTag(text: string, frame: string, rank: number, cls = '') {
  const it = frame ? ITEM[frame] : undefined
  const [line, back, kind] = it ? (it.look.split(',') as [string, string, string]) : [TIERS[Math.min(TIERS.length - 1, frameTier(rank))]!, '#FFFBF1', '']
  return `<span class="nf ${kind ? `k-${kind}` : ''} ${cls}" style="--nl:${line};--nb:${back};color:${lum(back) < 0.3 ? '#FFF6E5' : '#3B2418'}">${text}</span>`
}
export const nameTag = (v: ClientView, id: number) => {
  const p = v.players[id]!
  return p.small ? esc(p.name) : frameTag(esc(p.name), p.frame, p.rank)
}
/** Chưa mở phần này thì trả về dòng báo cấp cần có */
export const lockText = (v: ClientView, f: Feature) => (v.me.locks[f] ? `Mở khi nhà hàng đầu tiên đạt cấp ${v.me.locks[f]}` : '')
export const lockBox = (v: ClientView, f: Feature) => (v.me.locks[f] ? `<div class="locked"><span class="lock">${ICON.khoa}</span><span><b>${FEATURE_INFO[f].name}</b><br><span class="small">${lockText(v, f)}.</span></span></div>` : '')
/** Dãy nút đổi tầng */
export const floorButtons = (n: number, now: number) =>
  `<div class="floors" role="group" aria-label="Đổi tầng">${Array.from({ length: n }, (_, f) => `<button class="${now === f ? 'on' : ''}" data-do="floor" data-f="${f}" aria-pressed="${now === f}">Tầng ${f + 1}</button>`).join('')}</div>`
/** Kiểu xếp của từng tầng, viết liền trong câu */
export const styleNames = (b: Pick<MyBranch, 'halls'>) => {
  const all = b.halls.map((h) => (h.style === null ? 'tự bày' : LAYOUTS[h.style]!.toLowerCase()))
  return new Set(all).size === 1 ? all[0]! : all.map((t, f) => `tầng ${f + 1} ${t}`).join(', ')
}
/** Diện tích lô: phòng ăn rộng nhất và số tầng cao nhất */
export const sizeName = (l: Pick<LotView, 'size'>) => SIZE_NAMES[l.size]!
export const sizeText = (l: Pick<LotView, 'size'>) => `${sizeName(l)}: phòng ăn tới ${roomSize({ room: roomMax(l) })} x ${roomSize({ room: roomMax(l) })} ô, xây tới ${storeyMax(l)} tầng`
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
export const select = (key: string, label: string, cur: string, list: readonly (readonly [string, string])[]) => `<select name="${key}" data-do="pickset" data-k="${key}" aria-label="${label}">${list.map(([k, t]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`

export const kindName = (k: ShopKind) => (isSnack(k) ? SNACK_NAMES[k] : `Món ${CUISINE_NAMES[k as Cuisine]}`)
/** Dùng giữa câu: chỉ hạ chữ cái đầu, giữ nguyên tên châu lục */
export const kindLow = (k: ShopKind) => { const t = kindName(k); return t[0]!.toLowerCase() + t.slice(1) }
export const medals = (n: number, size = 20) => `<span class="medals" role="img" aria-label="${n} Sao Bếp Vàng">${n ? `<span style="width:${size}px;height:${size}px">${ICON.bepvang}</span>x${n}` : ''}</span>`
export const rank = (b: { stars: number; recognized: boolean; kind: ShopKind }) => (b.stars ? `${b.stars} Sao Bếp Vàng` : b.recognized ? 'Đã được công nhận' : isSnack(b.kind) ? 'Quán món phụ' : 'Chưa được công nhận')
export const rep = (n: number) => `${dec(n)}/5`

export const dishPic = (d: Dish, w = 72) => shot(`mon:${d.id}`, w, esc(d.name))
export const itemPic = (id: string, w = 78) => shot(ITEM[id]?.group === 'dongPhuc' ? `nguoi:waiter:5:vui:${id}` : `do:${id}`, w)

export function branchTabs(v: ClientView) {
  if (v.branches.length < 2) return ''
  // nhiều quán thì dùng danh sách chọn cho gọn
  if (v.branches.length <= 3) return `<div class="opts">${v.branches.map((b) => `<button class="${b.id === S.branch ? 'on' : ''}" data-do="branch" data-id="${b.id}">${esc(b.name)}</button>`).join('')}</div>`
  return `<label class="row"><span class="b">Quán</span><select class="grow" name="quan" data-do="branchsel" aria-label="Chọn quán">${v.branches.map((b) => `<option value="${b.id}" ${b.id === S.branch ? 'selected' : ''}>${esc(b.name)}, cấp ${b.level}${b.stars ? `, ${b.stars} sao` : ''}</option>`).join('')}</select></label>`
}
export const current = (v: ClientView): MyBranch | undefined => v.branches.find((x) => x.id === S.branch) ?? v.branches[0]

export function plansBox(v: ClientView) {
  if (!v.me.plans.length) return ''
  const text = v.me.plans.map((p) => {
    if (p.kind === 'land') return `Mua lô ${lotName(v.lots[p.lot]!)}, ${xu(v.lots[p.lot]!.price)}`
    if (p.kind === 'build') return `Xây ${(p.shop ? kindName(p.shop) : CONFIG.buildings[p.building].name).toLowerCase()} ở ${lotName(v.lots[p.lot]!)}, ${xu(v.buildCosts[p.building])}`
    if (p.kind === 'expand') {
      const b = v.branches.find((x) => x.id === p.branch)
      return `${b && b.room >= b.roomMax ? `Xây tầng ${b.storeys + 1} cho` : 'Mở rộng phòng ăn'} ${esc(b?.name ?? '')}`
    }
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
  // cả hai đều đếm theo số khách
  if (lost > 5 && lost > b.stats.served * 0.3) out.push(`${num(lost)} khách bỏ về`)
  if (b.menu.length < b.menuSlots && v.me.owned.some((d) => !b.menu.includes(d) && DISH[d]?.cuisine === b.kind)) out.push('thực đơn còn chỗ')
  if (staff.some((s) => s.mood < CONFIG.mood.poachBelow)) out.push('có người muốn nghỉ')
  if (!b.recognized && !b.recognizeMissing.length && !b.criticDay && !v.me.staff.some((s) => s.role === 'marketer')) out.push('cần người tiếp thị để mời nhà phê bình')
  if (b.reputation < 2.2) out.push('danh tiếng thấp')
  return out
}
/** Lãi ước tính trong ngày của một quán */
export const profitOf = (v: ClientView, b: MyBranch) => {
  const s = b.stats
  const wages = s.wages || v.me.staff.filter((x) => x.branchId === b.id).reduce((a, x) => a + x.wage, 0)
  return Math.round(s.revenue + s.takeaway - s.ingredients - wages - s.upkeep)
}
