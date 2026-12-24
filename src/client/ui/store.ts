import { CONFIG } from '../../shared/config.ts'
import { isSnack } from '../../shared/data/dishes.ts'
import { BRANCH_STYLE, STYLE_GROUPS, ITEM, SHOP, SHOP_GROUPS, type ShopGroup, type ShopItem } from '../../shared/data/shop.ts'
import { num, xu } from '../../shared/format.ts'
import { itemCost } from '../../shared/rules/actions.ts'
import { groupOf } from '../../shared/rules/layout.ts'
import type { Placed } from '../../shared/types.ts'
import type { ClientView, MyBranch } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, frameTag, branchTabs, current, free, head, itemPic } from './bits.ts'
import { esc } from './html.ts'
import { titleBox } from './restaurant.ts'
import { ICON } from './icons.ts'

const gem = (n: number) => `<span class="gem">${ICON.da}${n}</span>`
const effect = (i: ShopItem) =>
  i.group === 'hieuUng' ? 'Hiện khi bạn đập thẻ' : i.group === 'khungTen' ? 'Hiện quanh tên bạn, ai cũng thấy' : STYLE_GROUPS.includes(i.group) ? 'Mua một lần, dùng cho mọi quán' :
  i.group === 'ban' ? `Đủ chỗ cho ${i.seats} ghế, ghế mua riêng` : i.group === 'ghe' ? (i.comfort ? `Khách kiên nhẫn hơn ${Math.round(i.comfort * 100)}%` : 'Ghế thường') : i.group === 'bep' ? (i.speed! > 1 ? `Nấu nhanh hơn ${Math.round((i.speed! - 1) * 100)}%` : 'Bếp thường') : 'Để ngắm cho đẹp'

function card(v: ClientView, b: MyBranch, i: ShopItem, items: Placed[], chairs: Record<string, number>): string {
  const g = i.group
  const style = STYLE_GROUPS.includes(g)
  const cost = i.gem ?? itemCost(v, i.id)
  const locked = b.level < (i.level ?? 1)
  const poor = i.gem ? v.me.gems < i.gem : free(v) < cost
  const price = i.gem ? gem(i.gem) : xu(cost)
  const have = g === 'ghe' ? (chairs[i.id] ?? 0) : items.filter((x) => x.t === i.id).length
  const count = items.filter((x) => x.on && groupOf(x.t) === g).length
  const max = g === 'ban' ? b.tableMax : g === 'bep' ? b.stoveMax : g === 'san' ? CONFIG.shop.floorDecorMax[b.room]! : g === 'tuong' ? CONFIG.shop.wallDecorMax[b.room]! : Infinity
  let btn: string
  if (style) {
    const own = v.me.styles.includes(i.id)
    const field = BRANCH_STYLE[g]
    const wear = g === 'hieuUng' ? 'cardFx' : 'frame'
    const used = field ? S.live?.branch?.[field] === i.id : v.me[wear] === i.id
    btn = own ? `<button class="${used ? 'on' : 'good'}" ${used ? 'disabled' : ''} ${act(field ? { type: 'setStyle', branch: b.id, item: i.id } : { type: 'wear', slot: wear, item: i.id })}>${used ? 'Đang dùng' : field ? 'Dùng cho quán này' : 'Dùng'}</button>` : `<button class="gold" ${poor ? 'disabled' : ''} ${act({ type: 'buyStyle', item: i.id })}>${price}</button>`
  } else if (locked) btn = `<span class="small minus">Mở ở cấp ${i.level}</span>`
  else if (g === 'ghe') {
    const need = b.seatMax - b.chairs
    btn = `<button class="gold" ${poor || need <= -6 ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: i.id, n: 1 })}>1 ghế, ${price}</button>${need > 1 ? `<button class="gold" ${free(v) < cost * need ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: i.id, n: need })}>${need} ghế, ${num(cost * need)}</button>` : ''}`
  } else btn = count >= max ? '<span class="small minus">Đã hết chỗ đặt</span>' : `<button class="gold" ${poor ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: i.id })}>${price}</button>`
  const looking = S.preview === i.id
  const look = i.gem && !have && g !== 'khungTen' && !(style && v.me.styles.includes(i.id) && g !== 'hieuUng') ? `<button class="${looking ? 'on' : ''}" data-do="preview" data-id="${i.id}">${looking ? 'Thôi ngắm' : 'Ngắm thử'}</button>` : ''
  const pic = g === 'khungTen' ? `<div class="framepic">${frameTag(esc(v.players[v.you]!.name), i.id, v.me.rank)}</div>` : itemPic(i.id, 88)
  // bán: món đang cất kho được bán trước
  const sell = g === 'ghe' ? { chair: i.id } : { id: (items.find((x) => x.t === i.id && !x.on) ?? items.findLast((x) => x.t === i.id))?.id }
  const back = i.gem ? 0 : Math.round(cost * CONFIG.shop.itemRefund)
  const key = `sell${i.id}`
  const sold = style || !have ? '' : S.confirm === key ? `<button class="main" ${act({ type: 'sellItem', branch: b.id, ...sell })}>${back ? `Bán, nhận ${num(back)}` : 'Bỏ, không được xu'}</button>` : `<button class="ghost" data-do="confirm" data-key="${key}">Bán bớt (có ${have})</button>`
  return `<div class="dcard ${i.gem ? 'gemmy' : ''}">${pic}<div class="b">${i.name}</div><div class="small soft">${effect(i)}</div>${look}${btn}${sold}</div>`
}

/** Bàn chưa đủ ghế thì khách không ngồi được: nhắc ngay và cho mua đủ bằng một nút */
export function chairBox(v: ClientView, b: MyBranch) {
  const need = b.seatMax - b.chairs
  if (need <= 0) return ''
  const cost = need * itemCost(v, 'gheGo')
  return `<div class="tip"><b>Bàn đang thiếu ${need} ghế.</b> Bàn không có ghế thì khách không ngồi được.<button class="good" ${free(v) < cost ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: 'gheGo', n: need })}>Mua đủ ${need} ghế gỗ, ${xu(cost)}</button></div>`
}

/** Trả một quán về kiểu mặc định */
function plain(v: ClientView, b: MyBranch, g: string) {
  if (g === 'hieuUng') return v.me.cardFx ? `<button ${act({ type: 'wear', slot: 'cardFx', item: '' })}>Về hiệu ứng thường</button>` : ''
  if (g === 'khungTen') return v.me.frame ? `<button ${act({ type: 'wear', slot: 'frame', item: '' })}>Về khung theo cấp</button>` : ''
  const field = BRANCH_STYLE[g as ShopGroup]
  if (field !== 'uniform' && field !== 'sign' && field !== 'facade') return ''
  return S.live?.branch?.[field] ? `<button ${act({ type: 'setStyle', branch: b.id, item: '', slot: field })}>Về kiểu mặc định của quán</button>` : ''
}
export function storePanel(v: ClientView): string {
  const b = current(v)
  if (!b) return `${head('Cửa hàng')}<div class="body"><div class="tip">Chưa có quán nào để mua đồ.</div></div>`
  const live = S.live?.branch?.id === b.id ? S.live.branch : null
  const pretty: ShopGroup[] = ['san', 'tuong', ...STYLE_GROUPS]
  const all = Object.entries(SHOP_GROUPS) as [string, string][]
  const row = (list: [string, string][]) => `<div class="opts groups">${list.map(([k, t]) => `<button class="${g === k ? 'on' : ''}" data-do="gostore" data-k="${k}">${t}</button>`).join('')}</div>`
  const g = S.store === 'sao' && isSnack(b.kind) ? 'ban' : S.store
  let body: string
  if (g === 'sao') body = titleBox(v, b)
  else if (!live) body = '<div class="tip">Đang mở quán...</div>'
  else {
    const stored = live.items.filter((x) => !x.on)
    const seats = g === 'ghe' ? `<div class="small ${b.seats < b.seatMax ? 'minus' : 'soft'}">Các bàn chứa được ${b.seatMax} ghế, đang có ${b.chairs}. Ghế tự xếp vào bàn.</div>` : g === 'ban' ? `<div class="small soft">Đang bày ${live.items.filter((x) => x.on && groupOf(x.t) === 'ban').length}/${b.tableMax} bàn. Bàn từ ${CONFIG.customers.familySeats} ghế mới đón được khách gia đình.</div>` : g === 'bep' ? `<div class="small soft">Đang có ${b.stoves.length}/${b.stoveMax} bếp. Mỗi đầu bếp cần một bếp.</div>` : ''
    body = `${g === 'ban' ? chairBox(v, b) : ''}${seats}<div class="dgrid">${SHOP.filter((i) => i.group === (g as ShopGroup)).map((i) => card(v, b, i, live.items, live.chairs)).join('')}</div>${stored.length ? `<div class="tip small">Trong kho có ${stored.length} món: ${[...new Set(stored.map((x) => ITEM[x.t]?.name ?? x.t))].join(', ')}.</div>` : ''}${STYLE_GROUPS.includes(g as ShopGroup) ? plain(v, b, g) + (SHOP.some((i) => i.group === g && i.gem) ? '<div class="small soft">Kim cương có được khi lên cấp nhà đầu tư và khi quán lên Sao Bếp Vàng. Không mua được bằng xu và không đổi ra xu.</div>' : '') : '<button class="good" data-do="arrange">Sắp xếp quán</button>'}`
  }
  return `${head('Cửa hàng')}<div class="body"><div class="row sp"><span class="b">Bạn có ${xu(free(v))}</span>${gem(v.me.gems)}</div>${branchTabs(v)}<div class="small b">Để quán chạy tốt</div>${row([...all.filter(([k]) => !pretty.includes(k as ShopGroup)), ...(isSnack(b.kind) ? [] : [['sao', 'Lên Sao Bếp Vàng'] as [string, string]])])}<div class="small b">Làm đẹp</div>${row(all.filter(([k]) => pretty.includes(k as ShopGroup)))}${S.preview && ITEM[S.preview] ? `<div class="tip row sp"><span>Đang ngắm thử <b>${ITEM[S.preview]!.name}</b>. Chỉ mình bạn thấy.</span><button data-do="preview" data-id="${S.preview}">Thôi ngắm</button></div>` : ''}${body}</div>`
}
