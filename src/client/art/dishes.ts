import type { Dish } from '../../shared/data/dishes.ts'
import { circle, ellipse, INK, path, rect, seeded, shade, svgDoc } from './svg.ts'

/** Hình món ăn được ghép từ khuôn (tô, đĩa, nồi, xiên...) + nguyên liệu + màu, nên 460 món chỉ cần một ít nét vẽ gốc. */
type Shape = 'la' | 'lat' | 'vien' | 'soi' | 'hat' | 'que' | 'tom' | 'ca' | 'trung' | 'khoi' | 'dui' | 'sot' | 'qua' | 'kem' | 'hoa' | 'vong'

const PARTS: Record<string, [Shape, string]> = {
  com: ['hat', '#FFFDF4'], trung: ['trung', '#F5B82E'], rau: ['la', '#5E9E4E'], ca_muoi: ['qua', '#8E6BA8'], bo: ['lat', '#A4543A'], bun: ['soi', '#FFF8E8'], hanh: ['la', '#8BC05A'], heo: ['lat', '#D98A6A'],
  ot: ['que', '#D9432F'], tom: ['tom', '#F08A5D'], bot: ['vien', '#F4E3BE'], gia: ['soi', '#F6F1DC'], mi: ['soi', '#F2C65A'], dau: ['vien', '#8A5A3A'], nam: ['lat', '#C9A27A'], cua: ['khoi', '#E8694F'],
  cachua: ['qua', '#E0523C'], nep: ['hat', '#F7F0D6'], ga: ['dui', '#D99A4E'], gao: ['hat', '#FFF9EA'], duadu: ['que', '#F2A14A'], dualeo: ['lat', '#9CCB6B'], rongbien: ['lat', '#2F5D3A'], ca: ['ca', '#E9A08A'],
  bapcai: ['la', '#B9D98A'], sot: ['sot', '#B5472E'], bachtuoc: ['vong', '#C46A7E'], he: ['la', '#4C8C4A'], dauhu: ['khoi', '#FFF1CF'], khoai: ['que', '#F2D06B'], cari: ['sot', '#E3A12B'], carot: ['que', '#F08A2E'],
  catim: ['lat', '#6E4A86'], otchuong: ['que', '#E5532D'], thila: ['la', '#7FB069'], vit: ['dui', '#A8562C'], dua: ['khoi', '#F6D34E'], toi: ['vien', '#FBF3DC'], chanh: ['lat', '#C6DB4F'], luon: ['lat', '#7A4A2C'],
  sam: ['que', '#E0BF85'], bo_sua: ['khoi', '#FBE48A'], phomai: ['khoi', '#F7C948'], tomhum: ['tom', '#D9432F'], yen: ['sot', '#F6EBD2'], sen: ['hoa', '#F2A3BE'], baongu: ['lat', '#D8B98C'], gung: ['que', '#E8C772'],
  trungca: ['hat', '#E8562E'], cucai: ['lat', '#FDF6EE'], tieu: ['hat', '#4A3A32'], la: ['la', '#3F7D44'], cuu: ['lat', '#8E4632'], hatdieu: ['vien', '#E8CF9B'], muoi: ['hat', '#FFFFFF'], oliu: ['vien', '#55603A'],
  cuden: ['lat', '#8E2F56'], xucxich: ['que', '#B4452F'], so: ['vong', '#F0D9B8'], oc: ['vong', '#8A6A4A'], hau: ['sot', '#D9D3C4'], gan: ['lat', '#8A4B40'], namcuc: ['vien', '#3E302A'], ngo: ['hat', '#F6C534'],
  quabo: ['lat', '#A9CF5F'], chuoi: ['que', '#F7DC6F'], thom: ['khoi', '#F6CE3E'], luu: ['hat', '#C22F45'], me: ['hat', '#F3E6C2'], dauga: ['vien', '#E3BE79'], luami: ['hat', '#D9B36A'], matong: ['sot', '#E9A21F'],
  man: ['qua', '#7A2F55'], dadieu: ['lat', '#93402F'], dauden: ['vien', '#3B2A2E'], da: ['khoi', '#DDF1F7'], buoi: ['khoi', '#F9D7A8'], sua: ['sot', '#FFFDF6'], vai: ['vien', '#FFF6F2'], nhan: ['vien', '#F6E6C8'],
  mit: ['que', '#F4B93A'], bap: ['hat', '#F6D04A'], tra: ['la', '#6E8F3C'], tranchau: ['vien', '#33221E'], khoaimon: ['khoi', '#B79AC8'], matcha: ['sot', '#8FB552'], dao: ['qua', '#F6A77E'], cam: ['lat', '#F59A2E'],
  caphe: ['vien', '#5B3A28'], kem: ['kem', '#FFF3DA'], socola: ['khoi', '#5A3423'], dautay: ['qua', '#DE3B45'], hanhnhan: ['vien', '#D9A66A'], cherry: ['qua', '#B3202E'], bo_trai: ['lat', '#A9CF5F'], xoai: ['khoi', '#F9B233'], hatde: ['vien', '#8A5530'],
}
const FALLBACK: [Shape, string] = ['vien', '#D9A55E']

function shape(kind: Shape, x: number, y: number, c: string, s: number, r: () => number): string {
  const d = shade(c, -0.28)
  const w = 1.3
  switch (kind) {
    case 'la':
      return [-1, 0, 1].map((k) => path(`M${x + k * 3 * s} ${y + 2 * s}Q${x + (k * 6 - 3) * s} ${y - 5 * s} ${x + k * 6 * s} ${y - 8 * s + Math.abs(k) * 2 * s}Q${x + (k * 6 + 4) * s} ${y - 3 * s} ${x + k * 3 * s} ${y + 2 * s}z`, k ? c : shade(c, 0.16), INK, 1)).join('')
    case 'lat':
      return [-1, 1].map((k) => ellipse(x + k * 3.4 * s, y - (k > 0 ? 1.6 : 0) * s, 5.6 * s, 3.3 * s, k > 0 ? shade(c, 0.14) : c, INK, w)).join('') + path(`M${x - 6 * s} ${y}q3 -1.6 5.4 0`, 'none', shade(c, 0.4), 1.1)
    case 'vien':
      return [[-4, 1], [4, 1], [0, -3]].map(([a, b]) => circle(x + a! * s, y + b! * s, 3.5 * s, c, INK, w) + circle(x + (a! - 1) * s, y + (b! - 1.1) * s, 0.9 * s, shade(c, 0.6), null)).join('')
    case 'soi':
      return [-3, 0, 3].map((k) => path(`M${x - 9 * s} ${y + k * 0.8 * s}q4.500 ${-4 * s} 9 0t9 0`, 'none', INK, 3.4 * s) + path(`M${x - 9 * s} ${y + k * 0.8 * s}q4.500 ${-4 * s} 9 0t9 0`, 'none', c, 2 * s)).join('')
    case 'hat':
      return Array.from({ length: 9 }, () => ellipse(x + (r() - 0.5) * 15 * s, y + (r() - 0.5) * 6 * s, 1.7 * s, 1.1 * s, c, d, 0.7)).join('')
    case 'que':
      return [-1, 0, 1].map((k) => `<g transform="rotate(${-24 + k * 20} ${x} ${y})">${rect(x - 7 * s, y - 1.5 * s + k * 1.6 * s, 14 * s, 3 * s, 1.5, k ? c : shade(c, 0.14), INK, 1.1)}</g>`).join('')
    case 'tom':
      return path(`M${x + 6 * s} ${y - 4 * s}Q${x - 5 * s} ${y - 8 * s} ${x - 6 * s} ${y + 1 * s}Q${x - 5 * s} ${y + 6 * s} ${x + 2 * s} ${y + 4 * s}Q${x - 1 * s} ${y} ${x + 6 * s} ${y - 4 * s}z`, c, INK, w) + path(`M${x - 3 * s} ${y - 5 * s}q2 3 0 5M${x - 5.6 * s} ${y - 1 * s}q3 1 4 3M${x + 2 * s} ${y + 4 * s}l4 2l-1 -4`, 'none', INK, 1)
    case 'ca':
      return path(`M${x - 11 * s} ${y - 4 * s}l4 4l-4 4q0 -2 1 -4zM${x - 8 * s} ${y}Q${x} ${y - 8 * s} ${x + 10 * s} ${y}Q${x} ${y + 7 * s} ${x - 8 * s} ${y}z`, c, INK, w) + circle(x + 6 * s, y - 0.8 * s, 0.9 * s, INK, null) + path(`M${x + 2.4 * s} ${y - 3 * s}q-2 3 0 5.500`, 'none', d, 1.1)
    case 'trung':
      return ellipse(x, y, 8 * s, 4.8 * s, '#FFFDF6', INK, w) + circle(x + 0.6 * s, y - 0.8 * s, 3 * s, c, d, 1)
    case 'khoi':
      return [[-4, 1.4], [4, 1], [0, -3.4]].map(([a, b], k) => rect(x + (a! - 3) * s, y + (b! - 2.7) * s, 6 * s, 5.4 * s, 1.2, k === 2 ? shade(c, 0.2) : c, INK, 1.1)).join('')
    case 'dui':
      return path(`M${x + 4 * s} ${y - 1 * s}l6 -4`, 'none', INK, 4.4 * s) + path(`M${x + 4 * s} ${y - 1 * s}l6 -4`, 'none', '#FFF6E5', 2.4 * s) + path(`M${x - 9 * s} ${y + 1 * s}Q${x - 8 * s} ${y - 7 * s} ${x + 1 * s} ${y - 6 * s}Q${x + 8 * s} ${y - 3 * s} ${x + 5 * s} ${y + 1 * s}Q${x} ${y + 6 * s} ${x - 5 * s} ${y + 5 * s}Q${x - 9 * s} ${y + 4 * s} ${x - 9 * s} ${y + 1 * s}z`, c, INK, w) + path(`M${x - 5 * s} ${y - 2 * s}q3 -3 6 -2`, 'none', shade(c, 0.45), 1.3)
    case 'sot':
      return path(`M${x - 10 * s} ${y}Q${x - 6 * s} ${y - 5 * s} ${x} ${y - 3 * s}Q${x + 8 * s} ${y - 5 * s} ${x + 10 * s} ${y + 0.6 * s}Q${x + 4 * s} ${y + 5 * s} ${x - 3 * s} ${y + 3.4 * s}Q${x - 9 * s} ${y + 4 * s} ${x - 10 * s} ${y}z`, c, d, 1.1)
    case 'qua':
      return circle(x, y - 1 * s, 5.2 * s, c, INK, w) + circle(x - 1.8 * s, y - 3 * s, 1.3 * s, shade(c, 0.6), null) + path(`M${x} ${y - 6 * s}q1 -3 4 -3`, 'none', '#4C8C4A', 1.8)
    case 'kem':
      return circle(x, y - 3 * s, 6 * s, c, INK, w) + path(`M${x - 5 * s} ${y - 2 * s}q2.500 3 5 0t5 0`, 'none', d, 1.1)
    case 'hoa':
      return [0, 1, 2, 3, 4].map((k) => ellipse(x + Math.cos(k * 1.257) * 4 * s, y + Math.sin(k * 1.257) * 3 * s, 3 * s, 2.3 * s, c, INK, 1)).join('') + circle(x, y, 1.8 * s, '#F2A922', INK, 0.9)
    case 'vong':
      return [-4, 4].map((k) => ellipse(x + k * s, y - (k > 0 ? 2 : 0) * s, 4.4 * s, 3.2 * s, c, INK, w) + ellipse(x + k * s, y - (k > 0 ? 2 : 0) * s, 1.7 * s, 1.1 * s, shade(c, -0.35), null)).join('')
  }
}

interface Mold { back: string; at: [number, number][]; front?: string; s?: number }
const soupOf = (d: Dish) => (d.parts.some((p) => ['cari', 'ot', 'sot', 'cachua', 'me'].includes(p)) ? '#D9763A' : d.parts.some((p) => ['cuden', 'luu'].includes(p)) ? '#A83A5A' : d.parts.some((p) => ['sua', 'dua', 'kem'].includes(p)) ? '#F6E8CC' : '#E3B062')
const LIQUID: Record<string, string> = { caphe: '#6A432C', matcha: '#9DBE63', tra: '#C98A3E', khoaimon: '#C3A6D4', socola: '#6B3F2A', dautay: '#EE8C94', cam: '#F7A93E', dao: '#F6B78C', xoai: '#F8BE4A', chanh: '#DDE88A', sua: '#FBF1DD', cachua: '#D9432F', dua: '#FBF6E6', vai: '#F9DDE0', luu: '#B92F48', bo_trai: '#BFD98A', quabo: '#BFD98A' }
const liquid = (d: Dish) => LIQUID[d.parts.find((p) => p in LIQUID) ?? ''] ?? '#D9A25E'
const steam = path('M24 9q-3 -4 0 -7M32 8q-3 -4 0 -7M40 9q-3 -4 0 -7', 'none', '#FFFFFF', 2.4, 'opacity=".85"')

function mold(d: Dish): Mold {
  const rim = d.scale === 'sangTrong' ? '#E0A100' : d.scale === 'trungLuu' ? '#4E8FCB' : '#FFFFFF'
  const plate = ellipse(32, 36, 29, 12, '#FFFFFF', INK, 2) + ellipse(32, 35, 23, 8.600, '#F5EFE2', rim === '#FFFFFF' ? '#DDCFB6' : rim, 1.8)
  const onPlate: [number, number][] = [[23, 32], [40, 32], [32, 37], [32, 26]]
  switch (d.mold) {
    case 'to':
      return { back: ellipse(32, 25, 26, 9.500, '#FFFFFF', INK, 2) + ellipse(32, 25.500, 22, 7.200, d.parts[0] === 'com' ? '#F6EFD9' : soupOf(d), null), at: [[23, 25], [41, 25], [32, 28], [32, 20]], front: path('M6 26Q8 46 24 47h16Q56 46 58 26Q56 35 32 35Q8 35 6 26z', '#FFFFFF', INK, 2) + path('M11 37Q32 45 53 37', 'none', rim === '#FFFFFF' ? '#D9432F' : rim, 2) + (d.parts[0] === 'com' ? '' : steam) }
    case 'chao':
      return { back: ellipse(30, 28, 25, 9, '#4B4244', INK, 2) + ellipse(30, 28.500, 21, 6.600, '#6A5C58', null), at: [[21, 27], [38, 27], [30, 31], [30, 22]], front: path('M5 29Q9 44 24 45h12Q51 44 55 29Q50 38 30 38Q10 38 5 29z', '#3E3638', INK, 2) + path('M54 26l9 -5', 'none', INK, 6) + path('M54 26l9 -5', 'none', '#8A5530', 3.200) }
    case 'noi':
    case 'lau': {
      const c = d.mold === 'lau' ? '#C9CDD0' : '#B5673F'
      return { back: ellipse(32, 24, 24, 8.500, c, INK, 2) + ellipse(32, 24.500, 20, 6.300, soupOf(d), null), at: [[23, 24], [41, 24], [32, 27], [32, 19]], front: path('M8 25v13Q10 47 32 47Q54 47 56 38V25Q54 33 32 33Q10 33 8 25z', c, INK, 2) + path('M8 30H3v6h5M56 30h5v6h-5', 'none', INK, 2.400) + path('M12 39Q32 46 52 39', 'none', shade(c, 0.35), 1.800) + steam }
    }
    case 'la':
      return { back: path('M4 38Q14 22 32 25Q50 20 61 33Q50 47 32 45Q14 48 4 38z', '#5E9E4E', INK, 2) + path('M8 38Q32 32 57 34M20 40l5 -11M34 41l3 -13M46 39l1 -11', 'none', '#8BC05A', 1.500), at: [[23, 34], [41, 33], [32, 38], [32, 27]] }
    case 'xien':
      return { back: plate + [0, 1, 2].map((k) => path(`M${8 + k * 6} ${40 - k * 5}L${60 - (2 - k) * 2} ${30 - k * 6}`, 'none', INK, 3) + path(`M${8 + k * 6} ${40 - k * 5}L${60 - (2 - k) * 2} ${30 - k * 6}`, 'none', '#E3BE79', 1.500)).join(''), at: [[23, 35], [43, 29], [33, 29], [45, 21]], s: 0.92 }
    case 'cuon':
      return { back: plate + [0, 1, 2].map((k) => `<g transform="rotate(-18 ${18 + k * 14} 30)">${rect(12 + k * 14, 20, 12, 20, 5.500, '#F6E8C6', INK, 1.700)}${ellipse(18 + k * 14, 22, 5, 3, shade('#F6E8C6', -0.12), INK, 1.200)}</g>`).join(''), at: [[16, 20], [30, 19], [45, 18]], s: 0.6 }
    case 'banhmi':
      return { back: ellipse(32, 41, 27, 6, INK, null, 0, 'opacity=".15"') + path('M5 33Q6 24 32 25Q58 24 59 33Q58 42 32 42Q6 42 5 33z', '#C98540', INK, 2), at: [[17, 27], [32, 26], [47, 27]], s: 0.9, front: path('M5 34Q14 31 32 31Q50 31 59 34Q57 43 32 43Q7 43 5 34z', '#E0A458', INK, 2) + path('M15 36l4 -3M27 36l4 -4M39 36l4 -4M50 36l3 -3', 'none', '#FBE3B4', 2) }
    case 'pizza':
      return { back: ellipse(32, 32, 29, 14, '#D9994E', INK, 2) + ellipse(32, 31, 24, 10.500, '#F6CE6A', '#C93A2A', 2) + path('M8 31H56M32 20.500V41.500M15 24L49 38M49 24L15 38', 'none', '#C98540', 1.100), at: [[20, 30], [44, 30], [32, 36], [32, 25]], s: 0.8 }
    case 'banh':
      return { back: plate + path('M14 30Q14 17 32 17Q50 17 50 30Q50 38 32 38Q14 38 14 30z', '#E6B566', INK, 2) + path('M20 24Q31 18 42 23', 'none', '#FBE3B4', 2.200), at: [[24, 27], [40, 27], [32, 21]], s: 0.72 }
    case 'khay':
      return { back: path('M6 28L20 20H58L46 44H4z', '#8A5530', INK, 2) + path('M11 29L22 23H53L44 41H9z', '#F2DDB0', null), at: [[22, 29], [40, 28], [28, 37], [35, 23]] }
    case 'vi':
      return { back: ellipse(32, 33, 28, 12, '#4B4244', INK, 2) + path('M10 29H54M7 34H57M11 39H53', 'none', '#8E8486', 1.800) + path('M18 46q2 -5 4 0M32 48q2 -5 4 0M44 46q2 -5 4 0', '#F2A922', '#D9432F', 1.600), at: onPlate }
    case 'thoto':
      return { back: ellipse(32, 26, 25, 9.5, '#A9562F', INK, 2) + ellipse(32, 26.5, 21, 7, '#E3A12B', null) + path('M18 25q4 -3 8 0M36 30q4 -3 8 0M30 22q3 -2 6 0', 'none', '#F8D78A', 1.8), at: [[23, 26], [41, 26], [32, 29], [32, 22]], s: 0.85, front: path('M7 27Q8 46 22 47h20Q56 46 57 27Q54 35.5 32 35.5Q10 35.5 7 27z', '#C96F3F', INK, 2) + path('M7 30H2v6h6M57 30h5v6h-6', 'none', INK, 2.4) + path('M13 40Q32 47 51 40', 'none', '#EBA877', 1.8) }
    case 'tagine':
      return { back: ellipse(32, 38, 27, 8.500, '#A9562F', INK, 2) + ellipse(32, 36, 22, 6, '#E3A12B', null), at: [[24, 34], [40, 34], [32, 38]], front: path('M22 27Q29 22 30 8h4Q35 22 42 27Q50 30 51 33Q32 38 13 33Q14 30 22 27z', '#C96F3F', INK, 2, 'opacity=".96"') + path('M25 27Q31 22 32 13', 'none', '#EBA877', 2) + circle(32, 7, 3, '#C96F3F', INK, 1.700), s: 0.85 }
    case 'ly': {
      const c = liquid(d)
      return { back: path('M18 12h28l-4 34q-10 4 -20 0z', '#FFFFFF', INK, 2) + path('M20 19h24l-3 25.500q-9 3 -18 0z', c, null), at: d.parts.slice(1).map((_, k) => [32 + (k - 0.5) * 7, 38 - k * 9] as [number, number]), s: 0.72, front: path('M36 14L43 1', 'none', INK, 4.600) + path('M36 14L43 1', 'none', '#D9432F', 2.600) + path('M23 20l2 20', 'none', '#FFFFFF', 2.600, 'opacity=".6"') + ellipse(32, 12, 14, 3.600, 'none', INK, 1.800) }
    }
    case 'tach': {
      const c = liquid(d)
      return { back: ellipse(30, 43, 26, 6.500, '#FFFFFF', INK, 2) + path('M48 24q12 -1 9 8q-3 6 -12 5', 'none', INK, 6) + path('M48 24q12 -1 9 8q-3 6 -12 5', 'none', '#FFFFFF', 2.600) + path('M10 20Q11 42 24 43h12Q49 42 50 20z', '#FFFFFF', INK, 2) + ellipse(30, 20, 20, 6.600, c, INK, 2), at: d.parts.slice(1, 2).map((): [number, number] => [30, 19]), s: 0.62, front: (d.parts.length > 1 ? '' : ellipse(30, 20, 9, 2.600, shade(c, 0.4), null)) + path('M24 9q-3 -4 0 -7M34 9q-3 -4 0 -7', 'none', '#FFFFFF', 2.400) }
    }
    case 'oc':
      return { back: path('M20 24L32 50L44 24z', '#E3A95A', INK, 2) + path('M24 31l13 -6M28 40l12 -12M27 25l10 12', 'none', '#B5793A', 1.300), at: [[26, 20], [38, 20], [32, 12]], s: 1 }
    default:
      return { back: plate, at: onPlate }
  }
}

export function dishSvg(d: Dish, size = 64): string {
  const m = mold(d)
  const r = seeded([...d.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 99991)
  const parts = d.mold === 'ly' || d.mold === 'tach' ? d.parts.slice(1) : d.parts
  // chỗ phía sau vẽ trước để nguyên liệu chồng lên nhau tự nhiên; món ít nguyên liệu thì lặp lại nguyên liệu chính
  const spots = m.at.map((p, i) => ({ p, part: parts[i % Math.max(1, parts.length)] })).filter((x, i) => x.part && (i < parts.length || i < 3))
  spots.sort((a, b) => a.p[1] - b.p[1])
  const body = spots
    .map(({ p, part }) => {
      const [k, c] = PARTS[part!] ?? FALLBACK
      return shape(k, p[0] + (r() - 0.5) * 3, p[1] + (r() - 0.5) * 1.4, c, (m.s ?? 1) * (0.94 + r() * 0.16), r)
    })
    .join('')
  return svgDoc(size, (size * 52) / 64, m.back + body + (m.front ?? ''), '0 0 64 52')
}
export const knownPart = (p: string) => p in PARTS
