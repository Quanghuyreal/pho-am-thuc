import { CONFIG } from '../../shared/config.ts'
import { CUISINE_DISHES, DISH, isSnack, SCALE_NAMES, SNACK_DISHES, type Cuisine, type Dish } from '../../shared/data/dishes.ts'
import { num, signed, xu } from '../../shared/format.ts'
import { dishCost } from '../../shared/rules/pace.ts'
import { dishFits, dishLock } from '../../shared/rules/progress.ts'
import type { ClientView, MyBranch } from '../../shared/view.ts'
import { S } from '../state.ts'
import { act, branchTabs, current, dishPic, free, head, kindName, select, stepper, tabs } from './bits.ts'
import { esc } from './html.ts'

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
export const kindDishes = (b: Pick<MyBranch, 'kind'>): Dish[] => (isSnack(b.kind) ? SNACK_DISHES[b.kind] : CUISINE_DISHES[b.kind as Cuisine])

function selling(v: ClientView, b: MyBranch): string {
  const last = v.me.reports[v.me.reports.length - 1]
  const row = (id: string) => {
    const d = DISH[id]!
    const price = v.me.prices[id] ?? d.price
    const r = price / d.price
    return `<div class="dish"><div class="row">${dishPic(d, 64)}<div class="grow"><div class="nm">${esc(d.name)}</div><div class="small soft">${d.native !== d.name ? `${esc(d.native)}, ` : ''}${d.country}</div></div><button class="ghost" ${act({ type: 'setMenu', branch: b.id, dish: id, on: false })} aria-label="Ngừng bán ${esc(d.name)}">✕</button></div>
      <div class="row sp"><span class="small">Vốn ${num(d.cost)}, lãi <span class="${price > d.cost ? 'plus' : 'minus'}">${signed(price - d.cost)}</span><br><span class="soft">${r > 1.25 ? 'Khá đắt' : r < 0.85 ? 'Rẻ' : 'Giá vừa phải'}${last?.stats.dishes[id] ? `, hôm trước bán ${num(last.stats.dishes[id])} suất` : ''}</span></span>${stepper('price', id, num(price))}</div></div>`
  }
  const idle = v.me.owned.filter((id) => dishFits(b, id) && !b.menu.includes(id) && !dishLock(b, DISH[id]!))
  return `<div class="menu-paper"><h3>${esc(b.name)}</h3><div class="small center">Đang bán ${b.menu.length}/${b.menuSlots} món. Lên cấp thì bán được nhiều món hơn.</div>${b.menu.map(row).join('')}</div>
    <button class="gold" ${act({ type: 'autoMenu', branch: b.id })}>Tự chọn những món lời nhất</button>
    <div class="row"><button class="grow" data-do="allprice" data-d="-1">Giảm giá tất cả 5%</button><button class="grow" data-do="allprice" data-d="1">Tăng giá tất cả 5%</button></div>
    ${idle.length ? `<h3>Đã học nhưng chưa bán</h3><div class="dgrid">${idle.slice(0, S.more).map((id) => dishCard(v, b, DISH[id]!)).join('')}</div>${idle.length > S.more ? `<button data-do="more">Xem thêm (còn ${idle.length - S.more})</button>` : ''}` : ''}
    <button class="good" data-do="menutab" data-k="mon">Học món mới</button>`
}

function dishCard(v: ClientView, b: MyBranch, d: Dish): string {
  const own = v.me.owned.includes(d.id)
  const on = b.menu.includes(d.id)
  const lock = dishLock(b, d)
  const cost = dishCost(v, d.id)
  const full = b.menu.length >= b.menuSlots
  const btn = own
    ? `<button class="${on ? 'on' : 'good'}" ${lock || (!on && full) ? 'disabled' : ''} ${act({ type: 'setMenu', branch: b.id, dish: d.id, on: !on })}>${on ? 'Đang bán' : full ? 'Thực đơn đầy, bỏ bớt một món' : 'Bán món này'}</button>`
    : lock
      ? `<span class="small minus">${lock}</span>`
      : `<button class="gold" ${free(v) >= cost ? '' : 'disabled'} ${act({ type: 'buyDish', dish: d.id })}>Học, ${xu(cost)}</button>`
  return `<div class="dcard s-${d.scale} ${own ? 'own' : ''}">${dishPic(d, 96)}<div class="b">${esc(d.name)}</div><div class="small soft">${d.native !== d.name ? `${esc(d.native)}<br>` : ''}${d.country}</div><div class="small">${SCALE_NAMES[d.scale]}, giá ${num(d.price)}, lãi ${signed(d.price - d.cost)}</div>${btn}</div>`
}

function book(v: ClientView, b: MyBranch): string {
  const all = kindDishes(b)
  const countries = [...new Set(all.map((d) => d.country))].sort((x, y) => x.localeCompare(y, 'vi'))
  const q = plain(S.dishQuery.trim())
  const list = all.filter((d) => {
    const own = v.me.owned.includes(d.id)
    return (S.dishScale === 'all' || d.scale === S.dishScale) && (S.dishCountry === 'all' || d.country === S.dishCountry) && (S.dishOwned === 'all' || (S.dishOwned === 'co' ? own : S.dishOwned === 'chua' ? !own : !own && !dishLock(b, d) && dishCost(v, d.id) <= free(v))) && (!q || plain(`${d.name} ${d.native} ${d.country}`).includes(q))
  })
  const scales = [['all', 'Mọi quy mô'], ...(isSnack(b.kind) ? [] : (['binhDan', 'trungLuu', 'sangTrong'] as const).map((k) => [k, SCALE_NAMES[k]]))] as [string, string][]
  return `<div class="small soft">${kindName(b.kind)}: đã học ${all.filter((d) => v.me.owned.includes(d.id)).length}/${all.length} món. Món đã học dùng chung cho mọi quán cùng loại.${isSnack(b.kind) ? '' : ` Trung lưu mở từ cấp ${CONFIG.shop.scaleLevel.trungLuu}, sang trọng mở khi được công nhận.`}</div>
    <input id="dishq" type="search" data-do="dishq" value="${esc(S.dishQuery)}" placeholder="Tìm tên món hoặc nước" aria-label="Tìm món" autocomplete="off"/>
    <div class="filters">${select('dishScale', 'Lọc theo quy mô', S.dishScale, scales)}${select('dishCountry', 'Lọc theo nước', S.dishCountry, [['all', 'Mọi nước'], ...countries.map((c) => [c, c] as [string, string])])}${select('dishOwned', 'Đã học hay chưa', S.dishOwned, [['all', 'Tất cả món'], ['mua', 'Học được ngay'], ['chua', 'Chưa học'], ['co', 'Đã học']])}</div>
    <div class="small soft">Tìm thấy ${list.length} món.</div>
    <div class="dgrid">${list.slice(0, S.more).map((d) => dishCard(v, b, d)).join('')}</div>${list.length > S.more ? `<button data-do="more">Xem thêm (còn ${list.length - S.more})</button>` : ''}`
}

export function menuPanel(v: ClientView): string {
  const b = current(v)
  if (!b) return `${head('Thực đơn')}<div class="body"><div class="tip">Chưa có quán nào.</div></div>`
  return `${head('Thực đơn')}<div class="body">${branchTabs(v)}${tabs('menutab', S.menuTab, [['ban', `Đang bán (${b.menu.length})`], ['mon', 'Học món']])}${S.menuTab === 'ban' ? selling(v, b) : book(v, b)}</div>`
}
