/** Các lớp xem của bản đồ: mỗi lớp một thang màu đơn sắc, luôn kèm số trên từng lô và ở chú giải. */
import { dec, num } from '../../shared/format.ts'
import { crowd } from '../../shared/rules/estimate.ts'
import { SIZE_NAMES } from '../../shared/rules/land.ts'
import type { ClientView, LotView } from '../../shared/view.ts'

export type LayerId = 'density' | 'income' | 'price' | 'trend' | 'rivals' | 'size'
interface Layer {
  name: string
  hint: string
  get: (v: ClientView, l: LotView) => number
  text: (n: number) => string
  /** nhạt -> đậm; riêng xu hướng: giảm -> đứng yên -> tăng */
  ramp: string[]
}
const short = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${dec(n / 1000)}k` : num(n))
export const LAYERS: Record<LayerId, Layer> = {
  density: { name: 'Mật độ', hint: 'Số nhóm khách mỗi ngày', get: (_v, l) => l.density, text: (n) => num(Math.round(n)), ramp: ['#FFF3D6', '#F6B25E', '#A8480E'] },
  income: { name: 'Thu nhập', hint: 'Mức sống của dân quanh lô, từ 0 đến 100', get: (_v, l) => l.income, text: (n) => num(Math.round(n)), ramp: ['#E8F5EE', '#7CC3AE', '#14614F'] },
  price: { name: 'Giá đất', hint: 'Giá lô trống hiện nay, xu', get: (_v, l) => l.price, text: short, ramp: ['#F3ECFA', '#B79ADB', '#54308A'] },
  trend: { name: 'Xu hướng', hint: 'Giá đất còn tăng hay giảm bao nhiêu phần trăm', get: (_v, l) => Math.round(l.trend * 100), text: (n) => `${n > 0 ? '+' : ''}${n}%`, ramp: ['#C4513B', '#F1ECE2', '#3F8A4B'] },
  size: { name: 'Diện tích', hint: 'Lô lớn có phòng rộng sớm và rẻ hơn, lô nhỏ phòng hẹp nhưng xây được nhiều tầng', get: (_v, l) => l.size, text: (n) => SIZE_NAMES[Math.round(n)]!, ramp: ['#EAF1DC', '#A9C46C', '#4F7A2A'] },
  rivals: { name: 'Cạnh tranh', hint: 'Số quán trong vòng 3 lô', get: crowd, text: num, ramp: ['#FBE9EC', '#E58A9C', '#9A2340'] },
}
export const LAYER_IDS = Object.keys(LAYERS) as LayerId[]
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
export function rampColor(ramp: string[], t: number) {
  const x = Math.min(0.9999, Math.max(0, t)) * (ramp.length - 1)
  const [a, b] = [rgb(ramp[Math.floor(x)]!), rgb(ramp[Math.floor(x) + 1]!)]
  return '#' + a.map((n, i) => Math.round(n + (b[i]! - n) * (x % 1)).toString(16).padStart(2, '0')).join('')
}
/** Giá trị nhỏ nhất và lớn nhất của lớp; xu hướng thì hai đầu bằng nhau để mức 0 nằm giữa */
export function layerRange(v: ClientView, id: LayerId): { values: number[]; lo: number; hi: number } {
  const values = v.lots.map((l) => LAYERS[id].get(v, l))
  let [lo, hi] = [Math.min(...values), Math.max(...values)]
  if (id === 'trend') lo = -(hi = Math.max(5, hi, -lo))
  return { values, lo, hi: hi === lo ? lo + 1 : hi }
}
