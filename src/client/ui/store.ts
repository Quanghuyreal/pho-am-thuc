import { CONFIG } from '../../shared/config.ts'
import { isSnack } from '../../shared/data/dishes.ts'
import { BRANCH_STYLE, STYLE_GROUPS, ITEM, nextTier, SHOP, SHOP_GROUPS, type ShopGroup, type ShopItem } from '../../shared/data/shop.ts'
import { num, xu } from '../../shared/format.ts'
import { itemCost, upgradeCost } from '../../shared/rules/actions.ts'
import { beautyGain, decorGain, upgradeGain } from '../../shared/rules/estimate.ts'
import { decorMax, groupOf } from '../../shared/rules/layout.ts'
import type { Placed } from '../../shared/types.ts'
import type { ClientView, MyBranch } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, frameTag, branchTabs, current, free, head, itemPic, styleNames } from './bits.ts'
import { esc } from './html.ts'
import { titleBox } from './restaurant.ts'
import { ICON } from './icons.ts'

const gem = (n: number) => `<span class="gem">${ICON.da}${n}</span>`
const effect = (i: ShopItem) =>
  i.group === 'hieuUng' ? 'Hiện khi bạn đập thẻ' : i.group === 'khungTen' ? 'Hiện quanh tên bạn, ai cũng thấy' : STYLE_GROUPS.includes(i.group) ? 'Mua một lần, dùng cho mọi quán' :
  i.group === 'ban' ? (i.comfort ? `Ngồi êm, khách kiên nhẫn hơn ${Math.round(i.comfort * 100)}%` : `Bàn kèm đủ ${i.seats} ghế gỗ`) : i.group === 'bep' ? (i.speed! > 1 ? `Nấu nhanh hơn ${Math.round((i.speed! - 1) * 100)}%` : 'Bếp thường') : ''

/** Bày thêm món này (hay đổi sang kiểu này) thì quán đang chọn đẹp thêm và lời thêm bao nhiêu */
function pretty(v: ClientView, b: MyBranch, i: ShopItem) {
  if (!i.beauty || i.group === 'ban') return ''
  const gain = Math.round(decorGain(v, b, i.id))
  return `<div class="small">${b.beauty.share >= 1 ? 'Quán đã đẹp hết mức' : `Độ đẹp +${i.beauty}${gain > 0 ? `, khoảng <b class="plus">+${num(gain)} xu/ngày</b>` : ''}`}</div>`
}
/** Thanh độ đẹp của quán đang chọn */
function beautyBox(v: ClientView, b: MyBranch) {
  const { points, cap, share } = b.beauty
  const now = Math.round(beautyGain(v, b, share))
  return `<div class="box col"><div class="row sp"><h3>Độ đẹp</h3><b class="num">${num(Math.min(points, cap))} / ${num(cap)}</b></div><div class="bar"><i style="width:${share * 100}%"></i></div>
    <div class="small">${now > 0 ? `Đang giúp quán lời thêm khoảng <b class="plus">${num(now)} xu mỗi ngày</b>. ` : ''}Đủ ${num(cap)} điểm thì khách trả thêm ${Math.round(CONFIG.shop.beauty.bill * 100)}% và hài lòng hơn. Đồ trang trí, kiểu sàn, kiểu tường và bàn ghế cấp cao đều được tính, riêng bàn ghế góp nhiều nhất ${Math.round(CONFIG.shop.beauty.setShare * 100)}%; cùng một món thì món sau đẹp thêm ít dần${b.room < b.roomMax || b.storeys < b.storeyMax ? ', quán rộng hơn thì cần nhiều điểm hơn' : ''}.</div></div>`
}

function card(v: ClientView, b: MyBranch, i: ShopItem, items: Placed[]): string {
  const g = i.group
  const style = STYLE_GROUPS.includes(g)
  const cost = i.gem ?? itemCost(v, i.id)
  const locked = b.level < (i.level ?? 1)
  const poor = i.gem ? v.me.gems < i.gem : free(v) < cost
  const price = i.gem ? gem(i.gem) : xu(cost)
  const have = items.filter((x) => x.t === i.id).length
  const count = items.filter((x) => x.on && groupOf(x.t) === g).length
  const max = g === 'ban' ? b.tableMax : g === 'bep' ? b.stoveMax : g === 'san' || g === 'tuong' ? decorMax(b.room, g) * b.storeys : Infinity
  let btn: string
  if (style) {
    const own = v.me.styles.includes(i.id)
    const field = BRANCH_STYLE[g]
    const wear = g === 'hieuUng' ? 'cardFx' : 'frame'
    const used = field ? S.live?.branch?.[field] === i.id : v.me[wear] === i.id
    btn = own ? `<button class="${used ? 'on' : 'good'}" ${used ? 'disabled' : ''} ${act(field ? { type: 'setStyle', branch: b.id, item: i.id } : { type: 'wear', slot: wear, item: i.id })}>${used ? 'Đang dùng' : field ? 'Dùng cho quán này' : 'Dùng'}</button>` : `<button class="gold" ${poor ? 'disabled' : ''} ${act({ type: 'buyStyle', item: i.id })}>${price}</button>`
  } else if (locked) btn = `<span class="small minus">Mở ở cấp ${i.level}</span>`
  else btn = count >= max ? '<span class="small minus">Đã hết chỗ đặt</span>' : `<button class="gold" ${poor ? 'disabled' : ''} ${act({ type: 'buyItem', branch: b.id, item: i.id })}>${price}</button>`
  const looking = S.preview === i.id
  const look = i.gem && !have && g !== 'khungTen' && !(style && v.me.styles.includes(i.id) && g !== 'hieuUng') ? `<button class="${looking ? 'on' : ''}" data-do="preview" data-id="${i.id}">${looking ? 'Thôi ngắm' : 'Ngắm thử'}</button>` : ''
  const pic = g === 'khungTen' ? `<div class="framepic">${frameTag(esc(v.players[v.you]!.name), i.id, v.me.rank)}</div>` : itemPic(i.id, 88)
  // bàn ghế và bếp có mục "đang có" riêng để nâng và bán
  const sold = style || !have || i.tier ? '' : sellBtn(b, i, items, cost)
  return `<div class="dcard ${i.gem ? 'gemmy' : ''}">${pic}<div class="b">${i.name}</div>${effect(i) ? `<div class="small soft">${effect(i)}</div>` : ''}${pretty(v, b, i)}${look}${btn}${sold}</div>`
}
/** Bán bớt một món, hỏi lại một lần; món đang cất kho được bán trước */
function sellBtn(b: MyBranch, i: ShopItem, items: Placed[], cost: number) {
  const id = (items.find((x) => x.t === i.id && !x.on) ?? items.findLast((x) => x.t === i.id))!.id
  const back = i.gem ? 0 : Math.round(cost * CONFIG.shop.itemRefund)
  const key = `sell${i.id}`
  return S.confirm === key ? `<button class="main" ${act({ type: 'sellItem', branch: b.id, id })}>${back ? `Bán 1, nhận ${num(back)}` : 'Bỏ, không được xu'}</button>` : `<button class="ghost" data-do="confirm" data-key="${key}">Bán bớt (có ${items.filter((x) => x.t === i.id).length})</button>`
}

/** Bàn ghế và bếp đang có: nâng từng món hoặc nâng cả loạt lên cấp kế tiếp, chỉ trả phần chênh lệch */
function ownedBox(v: ClientView, b: MyBranch, g: 'ban' | 'bep', items: Placed[]): string {
  const mine = items.filter((x) => groupOf(x.t) === g)
  if (!mine.length) return ''
  const kinds = [...new Set(mine.map((x) => x.t))].sort((x, y) => ITEM[x]!.tier! - ITEM[y]!.tier! || (ITEM[x]!.seats ?? 0) - (ITEM[y]!.seats ?? 0))
  const row = (t: string) => {
    const it = ITEM[t]!
    const all = mine.filter((x) => x.t === t)
    const next = nextTier(t)
    const cost = upgradeCost(v, t)
    const open = next && b.level >= (next.level ?? 1)
    const up = !next ? '<span class="small plus">Cấp cao nhất</span>' : !open ? `<span class="small soft">Cấp sau mở khi quán đạt cấp ${next.level}</span>` : `<button class="gold" ${free(v) < cost ? 'disabled' : ''} ${act({ type: 'upgradeItems', branch: b.id, ids: [all[0]!.id] })}>Nâng 1, ${xu(cost)}</button>`
    return `<div class="gear">${itemPic(t, 62)}<div class="grow"><div class="b">${it.name} <span class="soft">x${all.length}</span></div><div class="small soft">${effect(it)}${open ? `. Cấp sau: ${effect(next).toLowerCase().replace('ngồi êm, ', '')}` : ''}</div><div class="row wrap">${up}${sellBtn(b, it, items, itemCost(v, t))}</div></div></div>`
  }
  // nâng tất cả: những món thấp cấp nhất cùng lên một cấp
  const low = Math.min(...mine.map((x) => ITEM[x.t]!.tier!))
  const batch = mine.filter((x) => ITEM[x.t]!.tier === low && nextTier(x.t))
  const ready = batch.length > 1 && batch.every((x) => b.level >= (nextTier(x.t)!.level ?? 1))
  const total = batch.reduce((a, x) => a + upgradeCost(v, x.t), 0)
  const every = ready ? `<button class="good" ${free(v) < total ? 'disabled' : ''} ${act({ type: 'upgradeItems', branch: b.id, ids: batch.map((x) => x.id) })}>Nâng tất cả ${batch.length} món cấp ${low} lên cấp ${low + 1}, ${xu(total)}</button>` : ''
  // cả loạt lên một cấp thì đẹp thêm và lời thêm chừng nào
  const more = g === 'ban' && ready ? upgradeGain(v, b, batch.filter((x) => x.on).map((x) => x.t)) : 0
  const worth = Math.round(more) > 0 ? `<div class="small">Cả loạt đẹp hơn, lời thêm khoảng <b class="plus">+${num(more)} xu/ngày</b>, chưa kể khách ngồi êm nên chờ được lâu hơn.</div>` : ''
  return `<div class="box col"><h3>${g === 'ban' ? 'Bàn ghế đang có' : 'Bếp đang có'}</h3>${every}${worth}${kinds.map(row).join('')}<div class="small soft">Nâng cấp chỉ trả phần chênh lệch, đồ giữ nguyên chỗ.</div></div>`
}
/** Chọn cấp bộ bàn ghế để mua */
function tierTabs(b: MyBranch) {
  const names = ['Gỗ', 'Mây', 'Nệm', 'Nhung']
  return `<div class="tabs">${names.map((n, k) => `<button class="${S.setTier === k + 1 ? 'on' : ''}" data-do="settier" data-k="${k + 1}">${n}${b.level < CONFIG.shop.sets.level[k]! ? `<br><span class="small">cấp ${CONFIG.shop.sets.level[k]}</span>` : ''}</button>`).join('')}</div>`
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
  const looks: ShopGroup[] = ['san', 'tuong', ...STYLE_GROUPS]
  const all = Object.entries(SHOP_GROUPS) as [string, string][]
  const row = (list: [string, string][]) => `<div class="opts groups">${list.map(([k, t]) => `<button class="${g === k ? 'on' : ''}" data-do="gostore" data-k="${k}">${t}</button>`).join('')}</div>`
  const g = S.store === 'sao' && isSnack(b.kind) ? 'ban' : S.store
  let body: string
  if (g === 'sao') body = titleBox(v, b)
  else if (!live) body = '<div class="tip">Đang mở quán...</div>'
  else {
    const stored = live.items.filter((x) => !x.on)
    const on = live.items.filter((x) => x.on && groupOf(x.t) === 'ban').length
    const note = g === 'ban' ? `<div class="small soft">Đang bày ${on}/${b.tableMax} bàn, ${b.seats} chỗ ngồi, kiểu ${styleNames(b)}. Mỗi bộ đã đủ ghế. Từ ${CONFIG.customers.familySeats} chỗ mới đón được khách gia đình.</div>` : g === 'bep' ? `<div class="small soft">Đang có ${b.stoves.length}/${b.stoveMax} bếp. Mỗi đầu bếp cần một bếp.</div>` : ''
    const list = SHOP.filter((i) => i.group === (g as ShopGroup) && (g !== 'ban' || i.tier === S.setTier))
    const foot = STYLE_GROUPS.includes(g as ShopGroup) ? plain(v, b, g) + (SHOP.some((i) => i.group === g && i.gem) ? '<div class="small soft">Kim cương có được khi lên cấp nhà đầu tư và khi quán lên Sao Bếp Vàng. Không mua được bằng xu và không đổi ra xu.</div>' : '') : '<button class="good" data-do="arrange">Sắp xếp quán</button>'
    body = `${['ban', 'san', 'tuong', 'latSan', 'kieuTuong'].includes(g) ? beautyBox(v, b) : ''}${note}${g === 'ban' ? tierTabs(b) : ''}<div class="dgrid">${list.map((i) => card(v, b, i, live.items)).join('')}</div>${stored.length ? `<div class="tip small">Trong kho có ${stored.length} món: ${[...new Set(stored.map((x) => ITEM[x.t]?.name ?? x.t))].join(', ')}.</div>` : ''}${g === 'ban' || g === 'bep' ? ownedBox(v, b, g, live.items) : ''}${foot}`
  }
  return `${head('Cửa hàng')}<div class="body"><div class="row sp"><span class="b">Bạn có ${xu(free(v))}</span>${gem(v.me.gems)}</div>${branchTabs(v)}<div class="small b">Để quán chạy tốt</div>${row([...all.filter(([k]) => !looks.includes(k as ShopGroup)), ...(isSnack(b.kind) ? [] : [['sao', 'Lên Sao Bếp Vàng'] as [string, string]])])}<div class="small b">Làm đẹp</div>${row(all.filter(([k]) => looks.includes(k as ShopGroup)))}${S.preview && ITEM[S.preview] ? `<div class="tip row sp"><span>Đang ngắm thử <b>${ITEM[S.preview]!.name}</b>. Chỉ mình bạn thấy.</span><button data-do="preview" data-id="${S.preview}">Thôi ngắm</button></div>` : ''}${body}</div>`
}
