import { floorButtons } from './bits.ts'
import { CONFIG } from '../../shared/config.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { num, pct } from '../../shared/format.ts'
import { layOut } from '../../shared/rules/actions.ts'
import { bestLayout, hallSwap, layoutGain } from '../../shared/rules/estimate.ts'
import { decorMax, FIXED, groupOf, layoutProblem, LAYOUTS, levelAt, openness, seating, tableCap } from '../../shared/rules/layout.ts'
import type { Placed } from '../../shared/types.ts'
import type { ClientView, MyBranch } from '../../shared/view.ts'
import { S } from '../state.ts'

const nameOf = (t: string) => ITEM[t]?.name ?? FIXED[t as keyof typeof FIXED]
/** Số bàn, chỗ ngồi, độ thoáng của một tầng */
const facts = (all: Placed[], room: number, f: number) => {
  const { tables } = seating({ items: all.filter((i) => levelAt(i) === f) })
  return { n: tables.length, seats: tables.reduce((a, t) => a + t.seats, 0), ...openness(all, room, f) }
}
/** Hình xem trước của một kiểu xếp, đúng như máy chủ sẽ xếp */
export const styled = (b: MyBranch, items: Placed[], size: number, style: number, f: number) => layOut(items, size, style, { bep: b.stoveMax, san: decorMax(b.room, 'san'), tuong: decorMax(b.room, 'tuong') }, f, b.storeys > 1)

/** Thẻ của ba kiểu xếp chỉ đổi khi đồ đạc hoặc ngày đổi, nên nhớ lại để kéo đồ không bị khựng */
let memo = { key: '', html: '' }
function styleCards(v: ClientView, b: MyBranch, items: Placed[], size: number, style: number | null, floor: number) {
  const key = `${b.id}#${floor}#${size}#${style}#${v.day}#${b.tables}#${b.mood}#${items.map((i) => `${i.id}${i.t}${i.on ? levelAt(i) : 'k'}`).join()}`
  if (memo.key === key) return memo.html
  const now = layoutGain(v, b, b.tables, b.mood)
  const { gains } = bestLayout(v, b, floor)
  const own = items.filter((i) => groupOf(i.t) === 'ban' && (!i.on || levelAt(i) === floor)).length
  const top = gains.indexOf(Math.max(...gains))
  const diff = (g: number) => {
    const d = Math.round(g - now)
    return `<span class="${d >= 0 ? 'plus' : 'minus'}">${d >= 0 ? '+' : ''}${num(d)} xu/ngày</span>`
  }
  const html = `<div class="styles">${LAYOUTS.map((name, k) => {
    const f = facts(styled(b, items, size, k, floor), b.room, floor)
    const all = hallSwap(b, floor, f.n, f.mood)
    const cap = tableCap(b.room, k)
    return `<button class="${style === k ? 'on' : ''}" data-do="edittemplate" data-i="${k}"><span class="b">${name}</span><span>${f.n} bàn, ${f.seats} chỗ, thoáng ${pct(f.open)}</span><span>${diff(layoutGain(v, b, all.tables, all.mood))}</span>${own < cap ? `<span class="soft">Đủ ${cap} bàn: ${diff(gains[k]!)}</span>` : own > cap ? `<span class="soft">Cất kho ${own - cap} bộ</span>` : ''}${k === top ? '<span class="tag">Hợp khu này nhất</span>' : ''}</button>`
  }).join('')}</div>`
  memo = { key, html }
  return html
}

/** Thanh công cụ khi sắp xếp quán. Kéo thả nằm trong cảnh, ở đây chỉ có nút, số liệu và lời nhắc. */
export function arrangeBar(v: ClientView): string {
  const e = S.edit!
  const b = v.branches.find((x) => x.id === e.branch)
  if (!b) return ''
  const bad = layoutProblem(e.items, e.size, CONFIG.shop.wallDecorMax[b.room], e.floor, b.storeys > 1)
  const sel = e.items.find((i) => i.id === e.sel)
  const f = facts(e.items, b.room, e.floor)
  // gộp đồ giống nhau thành một nút cho gọn
  const stored = new Map<string, { id: number; n: number }>()
  for (const i of e.items) if (!i.on && !(e.floor && (groupOf(i.t) === 'bep' || i.t in FIXED))) stored.set(i.t, { id: stored.get(i.t)?.id ?? i.id, n: (stored.get(i.t)?.n ?? 0) + 1 })
  return `<div class="arrange"><div class="row sp wrap"><div class="row"><h3>Sắp xếp quán</h3>${b.storeys > 1 ? floorButtons(b.storeys, e.floor) : ''}</div><span class="${bad ? 'minus' : 'plus'}">${bad ?? 'Cách bày này dùng được.'}</span></div>
    ${styleCards(v, b, e.items, e.size, e.style, e.floor)}
    <div class="small soft">Lãi là ước tính, so với cách đang bày. Xếp dày có nhiều bàn hơn nhưng khách chi ít hơn, thoáng đẹp thì ngược lại. Kéo tay cũng được tính theo độ thoáng thật.</div>
    <div class="row wrap">
      ${sel ? `<span class="tag">${nameOf(sel.t)}</span>${groupOf(sel.t) === 'tuong' ? '' : '<button data-do="editrotate">Xoay</button>'}<button data-do="editstore">Cất kho</button>` : '<span class="soft">Chạm vào một món rồi kéo tới chỗ mới.</span>'}
      <span class="grow"></span><span class="b">${f.n} bàn, ${f.seats} chỗ, thoáng ${pct(f.open)}</span>
    </div>
    ${stored.size ? `<div class="row wrap"><span class="b">Trong kho:</span>${[...stored].map(([t, i]) => `<button data-do="editplace" data-id="${i.id}">${nameOf(t)}${i.n > 1 ? ` (${i.n})` : ''}</button>`).join('')}</div>` : ''}
    <div class="row"><button data-do="editclear">Cất hết vào kho</button><span class="grow"></span><button data-do="editcancel">Thôi</button><button class="good" ${bad ? 'disabled' : ''} data-do="editsave">Lưu cách bày</button></div></div>`
}
