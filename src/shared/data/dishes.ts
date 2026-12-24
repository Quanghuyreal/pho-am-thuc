import { CHAU_A } from './chau-a.ts'
import { CHAU_AU } from './chau-au.ts'
import { CHAU_MY } from './chau-my.ts'
import { TRUNG_DONG_CHAU_PHI } from './trung-dong-chau-phi.ts'
import { SNACK_DATA } from './quan-phu.ts'

export type Cuisine = 'chauA' | 'chauAu' | 'chauMy' | 'trungDong'
export type SnackKind = 'che' | 'traSua' | 'caPhe' | 'banhNgot' | 'kem'
export type Scale = 'coBan' | 'binhDan' | 'trungLuu' | 'sangTrong' | 'phu'
/** Nhóm cách nấu, dùng cho skill của đầu bếp */
export type CookKind = 'nuoc' | 'nuong' | 'bot' | 'khac'

export interface Dish {
  id: string
  name: string
  /** tên gốc */
  native: string
  country: string
  cuisine: Cuisine | 'coBan' | SnackKind
  scale: Scale
  mold: string
  parts: string[]
  cook: CookKind
  price: number
  cost: number
  time: number
  appeal: number
  /** giá học món, chưa nhân nhịp độ ván */
  learn: number
}

export const CUISINES: Cuisine[] = ['chauA', 'chauAu', 'chauMy', 'trungDong']
export const CUISINE_NAMES: Record<Cuisine, string> = { chauA: 'Châu Á', chauAu: 'Châu Âu', chauMy: 'Châu Mỹ', trungDong: 'Trung Đông và châu Phi' }
export const SNACKS: SnackKind[] = ['che', 'traSua', 'caPhe', 'banhNgot', 'kem']
export const SNACK_NAMES: Record<SnackKind, string> = { che: 'Quán chè', traSua: 'Tiệm trà sữa', caPhe: 'Quán cà phê', banhNgot: 'Tiệm bánh ngọt', kem: 'Tiệm kem' }
export const SCALE_NAMES: Record<Scale, string> = { coBan: 'Cơ bản', binhDan: 'Bình dân', trungLuu: 'Trung lưu', sangTrong: 'Sang trọng', phu: 'Món phụ' }

/** Khoảng giá, thời gian nấu, giá học của từng quy mô. Số thứ tự trong tệp quyết định vị trí trong khoảng, nên bốn hướng cân bằng ngay từ cách dựng. */
export const SCALE_STATS = {
  binhDan: { price: [15, 25], time: [4.6, 7], learn: [70, 300] },
  trungLuu: { price: [27, 42], time: [6.4, 9.2], learn: [320, 950] },
  sangTrong: { price: [46, 78], time: [9, 12.5], learn: [1300, 3600] },
  phu: { price: [14, 28], time: [2.4, 4.4], learn: [60, 260] },
} as const

const COOK: Record<string, CookKind> = { to: 'nuoc', noi: 'nuoc', lau: 'nuoc', thoto: 'nuoc', tagine: 'nuoc', xien: 'nuong', vi: 'nuong', chao: 'nuong', banh: 'bot', banhmi: 'bot', cuon: 'bot', pizza: 'bot' }

export const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function parse(text: string, cuisine: Dish['cuisine'], scale: Exclude<Scale, 'coBan'>): Dish[] {
  const S = SCALE_STATS[scale]
  const lines = text.trim().split('\n')
  return lines.map((line, i) => {
    const [name, native, country, mold, parts] = line.split('|') as [string, string, string, string, string]
    const f = lines.length > 1 ? i / (lines.length - 1) : 0
    const at = (r: readonly [number, number], x: number) => r[0] + (r[1] - r[0]) * x
    // dao động đều quanh đường thẳng để món cùng giá vẫn khác nhau về độ hút khách và tốc độ
    const w = ((i * 7) % 5) / 4 - 0.5
    const price = Math.round(at(S.price, f))
    return {
      id: `${cuisine}-${slug(name)}`, name, native, country, cuisine, scale, mold, parts: parts.split(','), cook: COOK[mold] ?? 'khac', price,
      cost: Math.max(2, Math.round(price * (0.36 + 0.03 * w))), time: Math.round(at(S.time, Math.min(1, Math.max(0, f + w * 0.5))) * 10) / 10,
      appeal: Math.round((1 + 0.12 * (((i * 3) % 7) / 6 - 0.5)) * 100) / 100, learn: Math.round(at(S.learn, f) / 10) * 10,
    }
  })
}

const basic = (id: string, name: string, mold: string, parts: string[], price: number, time: number): Dish => ({
  id, name, native: name, country: 'Việt Nam', cuisine: 'coBan', scale: 'coBan', mold, parts, cook: 'khac', price, cost: Math.round(price * 0.32), time, appeal: 0.9, learn: 0,
})
export const BASIC_DISHES: Dish[] = [
  basic('com-trang', 'Cơm trắng', 'to', ['com'], 10, 3.2),
  basic('trung-ga', 'Trứng gà', 'dia', ['trung'], 12, 3.6),
  basic('canh-rau-vat', 'Canh rau vặt', 'to', ['rau'], 13, 4.2),
  basic('ca-muoi', 'Cà muối', 'dia', ['ca_muoi'], 9, 2.6),
]

const RAW: Record<Cuisine, { binhDan: string; trungLuu: string; sangTrong: string }> = { chauA: CHAU_A, chauAu: CHAU_AU, chauMy: CHAU_MY, trungDong: TRUNG_DONG_CHAU_PHI }
export const CUISINE_DISHES = Object.fromEntries(
  CUISINES.map((c) => [c, (['binhDan', 'trungLuu', 'sangTrong'] as const).flatMap((s) => (RAW[c][s].trim() ? parse(RAW[c][s], c, s) : []))]),
) as Record<Cuisine, Dish[]>
export const SNACK_DISHES = Object.fromEntries(SNACKS.map((k) => [k, parse(SNACK_DATA[k], k, 'phu')])) as Record<SnackKind, Dish[]>

export const DISHES: Dish[] = [...BASIC_DISHES, ...CUISINES.flatMap((c) => CUISINE_DISHES[c]), ...SNACKS.flatMap((k) => SNACK_DISHES[k])]
/** Bảng tra không có khóa thừa kế, để mã lạ như "constructor" gửi lên không trúng gì */
export const DISH: Record<string, Dish> = Object.assign(Object.create(null), Object.fromEntries(DISHES.map((d) => [d.id, d])))
export const BASIC_IDS = BASIC_DISHES.map((d) => d.id)
export const isSnack = (k: string): k is SnackKind => (SNACKS as string[]).includes(k)
