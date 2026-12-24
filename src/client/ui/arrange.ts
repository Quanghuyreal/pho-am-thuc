import { CONFIG } from '../../shared/config.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { FIXED, groupOf, layoutProblem, LAYOUTS } from '../../shared/rules/layout.ts'
import { S } from '../state.ts'

const nameOf = (t: string) => ITEM[t]?.name ?? FIXED[t as keyof typeof FIXED]
/** Thanh công cụ khi sắp xếp quán. Kéo thả nằm trong cảnh, ở đây chỉ có nút và lời nhắc. */
export function arrangeBar(): string {
  const e = S.edit!
  const bad = layoutProblem(e.items, e.size, CONFIG.shop.wallDecorMax[CONFIG.shop.rooms.findIndex((r) => r.size === e.size)])
  const sel = e.items.find((i) => i.id === e.sel)
  // gộp đồ giống nhau thành một nút cho gọn
  const stored = new Map<string, { id: number; n: number }>()
  for (const i of e.items) if (!i.on) stored.set(i.t, { id: stored.get(i.t)?.id ?? i.id, n: (stored.get(i.t)?.n ?? 0) + 1 })
  return `<div class="arrange"><div class="row sp wrap"><h3>Sắp xếp quán</h3><span class="${bad ? 'minus' : 'plus'}">${bad ?? 'Cách bày này dùng được.'}</span></div>
    <div class="row wrap">
      ${sel ? `<span class="tag">${nameOf(sel.t)}</span>${groupOf(sel.t) === 'tuong' ? '' : '<button data-do="editrotate">Xoay</button>'}<button data-do="editstore">Cất kho</button>` : '<span class="soft">Chạm vào một món rồi kéo tới chỗ mới.</span>'}
      <span class="grow"></span>${LAYOUTS.map((t, i) => `<button data-do="edittemplate" data-i="${i}">${t}</button>`).join('')}
    </div>
    ${stored.size ? `<div class="row wrap"><span class="b">Trong kho:</span>${[...stored].map(([t, i]) => `<button data-do="editplace" data-id="${i.id}">${nameOf(t)}${i.n > 1 ? ` (${i.n})` : ''}</button>`).join('')}</div>` : ''}
    <div class="row"><button data-do="editclear">Cất hết vào kho</button><span class="grow"></span><button data-do="editcancel">Thôi</button><button class="good" ${bad ? 'disabled' : ''} data-do="editsave">Lưu cách bày</button></div></div>`
}
