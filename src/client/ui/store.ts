import { CONFIG } from '../../shared/config.ts'
import { isSnack } from '../../shared/data/dishes.ts'
import { ACHIEVEMENTS, ITEM, SHOP, SHOP_GROUPS, type ShopGroup, type ShopItem } from '../../shared/data/shop.ts'
import { num, xu } from '../../shared/format.ts'
import { itemCost } from '../../shared/rules/actions.ts'
import { groupOf } from '../../shared/rules/layout.ts'
import type { Placed } from '../../shared/types.ts'
import type { ClientView, MyBranch } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, branchTabs, current, free, head, itemPic } from './bits.ts'
import { titleBox } from './restaurant.ts'
import { ICON } from './icons.ts'

const gem = (n: number) => `<span class="gem">${ICON.da}${n}</span>`
const effect = (i: ShopItem) =>
  i.group === 'ban' ? `Đủ chỗ cho ${i.seats} ghế` : i.group === 'ghe' ? (i.comfort ? `Khách kiên nhẫn hơn ${Math.round(i.comfort * 100)}%` : 'Ghế thường') : i.group === 'bep' ? (i.speed! > 1 ? `Nấu nhanh hơn ${Math.round((i.speed! - 1) * 100)}%` : 'Bếp thường') : i.group === 'latSan' || i.group === 'kieuTuong' ? 'Mua một lần, dùng cho mọi quán' : 'Để ngắm cho đẹp'

function card(v: ClientView, b: MyBranch, i: ShopItem, items: Placed[], chairs: Record<string, number>): string {
  const g = i.group
  const style = g === 'latSan' || g === 'kieuTuong'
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
    const used = S.live?.branch && (S.live.branch.floor === i.id || S.live.branch.wall === i.id)
    btn = own ? `<button class="${used ? 'on' : 'good'}" ${used ? 'disabled' : ''} ${act({ type: 'setStyle', branch: b.id, item: i.id })}>${used ? 'Đang dùng' : 'Dùng cho quán này'}</button>` : `<button class="gold" ${poor ? 'disabled' : ''} ${act({ type: 'buyStyle', item: i.id })}>${price}</button>`
  } else if (locked) btn = `<span class="small minus">Mở ở cấp ${i.level}</span>`
  else if (g === 'ghe') {
    const need = b.seatMax - b.chairs
    btn = `<button class="gold" ${poor || need <= -6 ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: i.id, n: 1 })}>1 ghế, ${price}</button>${need > 1 ? `<button class="gold" ${free(v) < cost * need ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: i.id, n: need })}>${need} ghế, ${num(cost * need)}</button>` : ''}`
  } else btn = count >= max ? '<span class="small minus">Đã hết chỗ đặt</span>' : `<button class="gold" ${poor ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: i.id })}>${price}</button>`
  // bán: món đang cất kho được bán trước
  const sell = g === 'ghe' ? { chair: i.id } : { id: (items.find((x) => x.t === i.id && !x.on) ?? items.findLast((x) => x.t === i.id))?.id }
  const back = i.gem ? 0 : Math.round(cost * CONFIG.shop.itemRefund)
  const key = `sell${i.id}`
  const sold = style || !have ? '' : S.confirm === key ? `<button class="main" ${act({ type: 'sellItem', branch: b.id, ...sell })}>${back ? `Bán, nhận ${num(back)}` : 'Bỏ, không được xu'}</button>` : `<button class="ghost" data-do="confirm" data-key="${key}">Bán bớt (có ${have})</button>`
  return `<div class="dcard ${i.gem ? 'gemmy' : ''}">${itemPic(i.id, 88)}<div class="b">${i.name}</div><div class="small soft">${effect(i)}</div>${btn}${sold}</div>`
}

export function storePanel(v: ClientView): string {
  const b = current(v)
  if (!b) return `${head('Cửa hàng')}<div class="body"><div class="tip">Chưa có quán nào để mua đồ.</div></div>`
  const live = S.live?.branch?.id === b.id ? S.live.branch : null
  const groups: [string, string][] = [...(Object.entries(SHOP_GROUPS) as [string, string][]), ...(isSnack(b.kind) ? [] : [['sao', 'Lên Sao Bếp Vàng'] as [string, string]]), ['thanhtuu', 'Thành tựu']]
  const g = S.store === 'sao' && isSnack(b.kind) ? 'ban' : S.store
  let body: string
  if (g === 'sao') body = titleBox(v, b)
  else if (g === 'thanhtuu')
    body = `<div class="small soft">Đá quý chỉ kiếm được trong ván, từ Sao Bếp Vàng và thành tựu, chỉ dùng để trang trí. Không đổi thành xu và không tính vào tài sản.</div>${ACHIEVEMENTS.map((a) => { const done = v.me.achievements.includes(a.id); return `<div class="box row sp ${done ? 'done' : ''}"><div class="grow"><div class="b">${done ? '✓ ' : ''}${a.name}</div><div class="small soft">${a.desc}</div></div>${gem(a.gems)}</div>` }).join('')}`
  else if (!live) body = '<div class="tip">Đang mở quán...</div>'
  else {
    const stored = live.items.filter((x) => !x.on)
    const seats = g === 'ghe' ? `<div class="small ${b.seats < b.seatMax ? 'minus' : 'soft'}">Các bàn chứa được ${b.seatMax} ghế, đang có ${b.chairs}. Ghế tự xếp vào bàn.</div>` : g === 'ban' ? `<div class="small soft">Đang bày ${live.items.filter((x) => x.on && groupOf(x.t) === 'ban').length}/${b.tableMax} bàn. Bàn từ ${CONFIG.customers.familySeats} ghế mới đón được khách gia đình.</div>` : g === 'bep' ? `<div class="small soft">Đang có ${b.stoves.length}/${b.stoveMax} bếp. Mỗi đầu bếp cần một bếp.</div>` : ''
    body = `${seats}<div class="dgrid">${SHOP.filter((i) => i.group === (g as ShopGroup)).map((i) => card(v, b, i, live.items, live.chairs)).join('')}</div>${stored.length ? `<div class="tip small">Trong kho có ${stored.length} món: ${[...new Set(stored.map((x) => ITEM[x.t]?.name ?? x.t))].join(', ')}.</div>` : ''}<button class="good" data-do="arrange">Sắp xếp quán</button>`
  }
  return `${head('Cửa hàng')}<div class="body"><div class="row sp"><span class="b">Bạn có ${xu(free(v))}</span>${gem(v.me.gems)}</div>${branchTabs(v)}<div class="opts groups">${groups.map(([k, t]) => `<button class="${g === k ? 'on' : ''}" data-do="gostore" data-k="${k}">${t}</button>`).join('')}</div>${body}</div>`
}
