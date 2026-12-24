import { expect, it } from 'vitest'
import { dishSvg, knownPart } from '../src/client/art/dishes.ts'
import { DISHES } from '../src/shared/data/dishes.ts'

it('món nào cũng vẽ được từ khuôn và nguyên liệu có sẵn, gần như không món nào trùng hình', () => {
  const missing = new Set(DISHES.flatMap((d) => d.parts).filter((p) => !knownPart(p)))
  expect([...missing]).toEqual([])
  const all = DISHES.map((d) => dishSvg(d))
  for (const [i, s] of all.entries()) expect(s, DISHES[i]!.name).not.toMatch(/NaN|undefined/)
  expect(new Set(all).size).toBeGreaterThan(DISHES.length - 3)
})
