import { expect, it } from 'vitest'
import { SIZE, TEXT_PAIRS } from '../src/client/theme.ts'
import { num, signed, xu } from '../src/shared/format.ts'

const lum = (c: string) => {
  const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!
}
it.each(TEXT_PAIRS)('chữ %s trên nền %s đạt tương phản 4,5:1', (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  expect((x! + 0.05) / (y! + 0.05)).toBeGreaterThanOrEqual(4.5)
})
it('nút tối thiểu 44px, chữ tối thiểu 14px', () => {
  expect(SIZE.tap).toBeGreaterThanOrEqual(44)
  expect(SIZE.textMin).toBeGreaterThanOrEqual(14)
})
it('viết số tiền kiểu Việt Nam, lãi lỗ có dấu', () => {
  expect(xu(12500)).toBe('12.500 xu')
  expect(num(-1234567)).toBe('-1.234.567')
  expect([signed(5), signed(-5), signed(0)]).toEqual(['+5', '-5', '0'])
})
