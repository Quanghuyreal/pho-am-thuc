import { expect, it } from 'vitest'
import { DISHES } from '../src/shared/data/dishes.ts'
import { SHOP } from '../src/shared/data/shop.ts'
import { ZONE_NAMES } from '../src/shared/config.ts'
import type { Zone } from '../src/shared/types.ts'
import { dishKit } from '../src/client/three/food.ts'
import { house, houseFor } from '../src/client/three/houses.ts'
import type { Kit } from '../src/client/three/kit.ts'
import { itemModel } from '../src/client/three/props.ts'

/** Dấu vân tay của một mô hình: vị trí và màu của mọi đỉnh */
function print(...kits: (Kit | null | undefined)[]) {
  let h = 7
  let n = 0
  for (const k of kits)
    for (const g of k?.parts ?? [])
      for (const name of ['position', 'color']) {
        const a = g.getAttribute(name).array
        for (let i = 0; i < a.length; i++) {
          if (!Number.isFinite(a[i])) throw new Error('đỉnh hỏng')
          h = (Math.imul(h, 31) + Math.round(a[i]! * 1000)) | 0
          n++
        }
      }
  return `${n}:${h}`
}
it('400 món đều có mô hình 3D, gần như không món nào trùng hình', () => {
  const all = DISHES.map((d) => print(dishKit(d)))
  expect(all.length).toBeGreaterThanOrEqual(400)
  expect(new Set(all).size).toBeGreaterThan(all.length - 4)
}, 60000)
it('món đồ nào trong cửa hàng cũng có mô hình 3D riêng', () => {
  const all = SHOP.filter((i) => i.group !== 'latSan' && i.group !== 'kieuTuong').map((i) => {
    const m = itemModel(i.id)
    return print(m.body(), m.glow?.())
  })
  expect(new Set(all).size).toBe(all.length)
})
it('khu nào cũng có nhà riêng của mình, dựng được hết', () => {
  const kinds = (Object.keys(ZONE_NAMES) as Zone[]).map((z) => {
    const keys = new Set<string>()
    for (const gap of ['hem', 'sau', 'tam'] as const) for (let i = 0; i < 40; i++) keys.add(houseFor(z, gap, (i % 8) / 8, i / 40))
    for (const k of keys) {
      const h = house(k)
      expect(print(h.body(), h.win?.(), h.glow?.()), k).not.toMatch(/^0:/)
    }
    return [...keys].map((k) => k.split(':')[0]!)
  })
  for (const [i, a] of kinds.entries()) for (const [j, b] of kinds.entries()) if (i < j) expect(a.some((k) => !b.includes(k)), `${i} và ${j}`).toBe(true)
})
