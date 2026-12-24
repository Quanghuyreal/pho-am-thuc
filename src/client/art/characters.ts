import type { CustomerType, Role } from '../../shared/types.ts'
import { circle, ellipse, INK, path, pick, rect, seeded, shade, svgDoc } from './svg.ts'

export type Pose = 'stand' | 'walk1' | 'walk2' | 'carry1' | 'carry2' | 'cook1' | 'cook2' | 'sit' | 'eat' | 'clean1' | 'clean2'
export type Face = 'vui' | 'thuong' | 'met' | 'gian'
export type CharKind = Role | CustomerType | 'treEm' | 'hangRong'

export const CHAR_W = 84
export const CHAR_H = 116
/** Số kiểu ngoại hình khác nhau của mỗi loại nhân vật */
export const LOOKS = 10

const SKIN = ['#F9D3AE', '#F2C196', '#E3A877', '#CF9163']
const HAIR = ['#2B1B16', '#3A251B', '#1F1A1C', '#5A3A26']
const GREY = '#B9B2AC'
const SHIRTS = ['#E8694F', '#F2A922', '#5AA469', '#4E8FCB', '#D98BB2', '#8C77C4', '#F1E2C6', '#5FB7B0']

type HairStyle = 'ngan' | 'bob' | 'bui' | 'dai' | 'xoan' | 'hoi'

function face(cx: number, cy: number, f: Face, skin: string, glasses: boolean, beard: boolean) {
  const e = 7.6
  let s = ellipse(cx - 13, cy + 7, 3.8, 2.6, '#F08A72', null, 0, 'opacity=".55"') + ellipse(cx + 13, cy + 7, 3.8, 2.6, '#F08A72', null, 0, 'opacity=".55"')
  if (f === 'vui') {
    s += path(`M${cx - e - 3} ${cy + 1}q3 -4.5 6 0M${cx + e - 3} ${cy + 1}q3 -4.5 6 0`, 'none', INK, 2.4)
    s += path(`M${cx - 6} ${cy + 7}q6 8.5 12 0z`, '#B3372B', INK, 1.8)
  } else {
    s += ellipse(cx - e, cy, 2.5, 3.3, INK, null) + ellipse(cx + e, cy, 2.5, 3.3, INK, null)
    s += circle(cx - e + 0.9, cy - 1.3, 0.9, '#fff', null) + circle(cx + e + 0.9, cy - 1.3, 0.9, '#fff', null)
    if (f === 'thuong') s += path(`M${cx - 4.5} ${cy + 8}q4.5 4 9 0`, 'none', INK, 2)
    if (f === 'met') s += path(`M${cx - 4} ${cy + 10}h8M${cx - e - 4} ${cy - 6}l7 -1.5M${cx + e + 4} ${cy - 6}l-7 -1.5`, 'none', INK, 2) + path(`M${cx + 19} ${cy - 9}q-4 6 0 8q4 -2 0 -8z`, '#8FD0EE', INK, 1.2)
    if (f === 'gian') s += path(`M${cx - 5} ${cy + 11}q5 -5.5 10 0M${cx - e - 4} ${cy - 8}l8 3.5M${cx + e + 4} ${cy - 8}l-8 3.5`, 'none', INK, 2.3)
  }
  s += path(`M${cx - 1} ${cy + 3.6}q1.4 1.2 2.6 0`, 'none', shade(skin, -0.35), 1.6)
  if (beard) s += path(`M${cx - 7} ${cy + 6}q3.5 -3 7 0q3.5 -3 7 0`, 'none', INK, 2.6)
  if (glasses) s += circle(cx - e, cy, 5.6, 'rgba(255,255,255,.35)', INK, 1.7) + circle(cx + e, cy, 5.6, 'rgba(255,255,255,.35)', INK, 1.7) + path(`M${cx - 2} ${cy}h4`, 'none', INK, 1.7)
  return s
}

function hairBack(style: HairStyle, cx: number, cy: number, c: string) {
  if (style === 'dai') return path(`M${cx - 23} ${cy - 2}Q${cx - 26} ${cy + 30} ${cx - 17} ${cy + 33}H${cx + 17}Q${cx + 26} ${cy + 30} ${cx + 23} ${cy - 2}z`, c)
  if (style === 'bob') return path(`M${cx - 24} ${cy - 4}Q${cx - 27} ${cy + 19} ${cx - 16} ${cy + 19}H${cx + 16}Q${cx + 27} ${cy + 19} ${cx + 24} ${cy - 4}z`, c)
  if (style === 'bui') return circle(cx, cy - 24, 8.5, c)
  return ''
}
function hairFront(style: HairStyle, cx: number, cy: number, c: string) {
  if (style === 'hoi') return path(`M${cx - 22} ${cy + 2}q-3 -8 1 -12q2 6 3 9zM${cx + 22} ${cy + 2}q3 -8 -1 -12q-2 6 -3 9z`, c, INK, 1.8)
  if (style === 'xoan')
    return path(`M${cx - 22} ${cy - 2}q-7 -6 0 -12q-1 -9 9 -9q5 -7 13 -2q9 -4 13 5q8 2 5 10q5 5 -1 9q-3 -9 -11 -10q-9 4 -17 0q-8 1 -11 9z`, c)
  const top = `M${cx - 22} ${cy + 1}Q${cx - 25} ${cy - 23} ${cx} ${cy - 24}Q${cx + 25} ${cy - 23} ${cx + 22} ${cy + 1}`
  if (style === 'ngan') return path(top + `Q${cx + 18} ${cy - 9} ${cx + 12} ${cy - 11}Q${cx + 2} ${cy - 5} ${cx - 9} ${cy - 11}Q${cx - 18} ${cy - 8} ${cx - 22} ${cy + 1}z`, c)
  return path(top + `Q${cx + 16} ${cy - 5} ${cx + 9} ${cy - 13}Q${cx - 6} ${cy - 5} ${cx - 16} ${cy - 7}Q${cx - 20} ${cy - 5} ${cx - 22} ${cy + 1}z`, c)
}

const nonLa = (cx: number, cy: number) =>
  path(`M${cx - 31} ${cy - 6}Q${cx} ${cy + 3} ${cx + 31} ${cy - 6}L${cx + 3} ${cy - 32}Q${cx} ${cy - 35} ${cx - 3} ${cy - 32}z`, '#F3DDA6') +
  path(`M${cx - 21} ${cy - 13}Q${cx} ${cy - 6} ${cx + 21} ${cy - 13}M${cx - 12} ${cy - 21}Q${cx} ${cy - 16} ${cx + 12} ${cy - 21}`, 'none', '#C9A65F', 1.6)

export interface CharSpec {
  kind: CharKind
  look: number
  pose?: Pose
  face?: Face
  star?: number
}

function build(spec: CharSpec) {
  const { kind, look } = spec
  const pose = spec.pose ?? 'stand'
  const r = seeded(look * 97 + kind.length * 13 + 5)
  const child = kind === 'treEm'
  const female = look % 2 === 1
  const skin = pick(r, SKIN)
  const old = !child && kind !== 'khachVoi' && r() < 0.16
  const hair = old ? GREY : pick(r, HAIR)
  const style: HairStyle = female ? pick(r, ['bob', 'bui', 'dai'] as const) : pick(r, old ? (['hoi', 'ngan'] as const) : (['ngan', 'ngan', 'xoan'] as const))
  let shirt = pick(r, SHIRTS)
  let pants = pick(r, ['#4A5A78', '#5B4636', '#3F4650', '#7A6A58'])
  let glasses = r() < 0.14
  let beard = !female && !child && r() < 0.18

  if (kind === 'chef') shirt = '#FFFFFF'
  if (kind === 'waiter') shirt = '#C94A38'
  if (kind === 'cleaner') shirt = '#5B9BC8'
  if (kind === 'cashier') shirt = '#F3E6CE'
  if (kind === 'manager') shirt = '#3E4F78'
  if (kind === 'sanhAn') {
    shirt = female ? '#7C3F5D' : '#4B4152'
    pants = '#2F2A35'
    glasses = glasses || r() < 0.4
  }
  if (kind === 'khachVoi') shirt = look % 3 === 0 ? '#3FA15B' : '#DCE7F2'
  if (kind === 'hangRong') {
    shirt = '#8C6BA8'
    pants = '#2E2A2A'
    beard = false
  }

  const cook = pose === 'cook1' || pose === 'cook2'
  const carry = pose === 'carry1' || pose === 'carry2'
  const sit = pose === 'sit' || pose === 'eat'
  const clean = pose === 'clean1' || pose === 'clean2'
  const step = pose === 'walk1' || pose === 'carry1' ? 1 : pose === 'walk2' || pose === 'carry2' ? -1 : 0
  const alt = pose === 'cook2' || pose === 'clean2' || pose === 'eat'

  const cx = 42
  const hy = 42 + (step ? -1.5 : 0)
  const by = 62
  let s = ''
  if (!sit) s += ellipse(cx, 110, 20, 5, INK, null, 0, 'opacity=".2"')

  s += hairBack(style, cx, hy, hair)

  // chân
  const shoe = kind === 'hangRong' || kind === 'binhDan' ? shade(skin, -0.1) : '#4A332A'
  if (sit) {
    s += rect(cx - 13, 90, 11, 12, 5, pants) + rect(cx + 2, 90, 11, 12, 5, pants)
    s += ellipse(cx - 7, 103, 6.5, 4, shoe) + ellipse(cx + 8, 103, 6.5, 4, shoe)
  } else {
    const l1 = step === 1 ? -4 : 0
    const l2 = step === -1 ? -4 : 0
    s += rect(cx - 12, 88, 10.5, 18 + l1, 4.5, pants) + rect(cx + 1.5, 88, 10.5, 18 + l2, 4.5, pants)
    s += ellipse(cx - 7 - step, 107 + l1, 7, 4, shoe) + ellipse(cx + 7 - step, 107 + l2, 7, 4, shoe)
  }

  // tay phía sau
  const sleeve = kind === 'manager' ? shirt : shade(shirt, -0.08)
  const arm = (d: string) => path(d, 'none', INK, 11.5) + path(d, 'none', sleeve, 7.4)
  const hand = (x: number, y: number) => circle(x, y, 4.4, skin, INK, 1.9)
  if (!cook && !carry && !clean) {
    s += arm(`M${cx - 15} 69Q${cx - 21} 78 ${cx - 19 + step * 3} 85`) + hand(cx - 19 + step * 3, 88)
  }

  // thân
  const longDress = female && (kind === 'manager' || (kind === 'sanhAn' && look % 4 === 1))
  if (longDress) {
    // áo dài
    s += path(`M${cx - 14} ${by}Q${cx - 18} 80 ${cx - 17} 100H${cx - 3}L${cx} 86L${cx + 3} 100H${cx + 17}Q${cx + 18} 80 ${cx + 14} ${by}z`, shirt)
    s += circle(cx - 9, 91, 2, '#F2D08A', null) + circle(cx + 9, 94, 2, '#F2D08A', null) + circle(cx + 6, 88, 1.5, '#F2D08A', null)
  } else {
    s += path(`M${cx - 14} ${by}Q${cx - 20} 76 ${cx - 17} 93Q${cx} 98 ${cx + 17} 93Q${cx + 20} 76 ${cx + 14} ${by}z`, shirt)
  }
  if (kind === 'chef') {
    s += path(`M${cx - 15} 82Q${cx} 87 ${cx + 15} 82L${cx + 16} 94Q${cx} 98 ${cx - 16} 94z`, '#D9432F')
    s += circle(cx - 5, 73, 1.6, INK, null) + circle(cx + 5, 73, 1.6, INK, null) + circle(cx - 5, 79, 1.6, INK, null) + circle(cx + 5, 79, 1.6, INK, null)
  }
  if (kind === 'waiter') {
    s += path(`M${cx - 11} 76H${cx + 11}L${cx + 14} 95Q${cx} 99 ${cx - 14} 95z`, '#FFF6E5')
    s += rect(cx - 6, 84, 12, 7, 2, '#F2A922', INK, 1.6)
    s += path(`M${cx - 9} 63L${cx} 71L${cx + 9} 63`, 'none', '#FFF6E5', 3)
  }
  if (kind === 'cleaner') s += path(`M${cx - 10} 74H${cx + 10}L${cx + 14} 95Q${cx} 99 ${cx - 14} 95z`, '#F6D36B')
  if (kind === 'cashier') s += path(`M${cx - 14} ${by}Q${cx - 20} 76 ${cx - 17} 93L${cx - 3} 96L${cx - 5} 64zM${cx + 14} ${by}Q${cx + 20} 76 ${cx + 17} 93L${cx + 3} 96L${cx + 5} 64z`, '#4C8C4A') + circle(cx, 78, 1.5, INK, null) + circle(cx, 85, 1.5, INK, null)
  if (kind === 'manager' && !longDress) s += path(`M${cx - 6} 62L${cx} 78L${cx + 6} 62z`, '#fff') + path(`M${cx - 2} 65h4l1.5 9l-3.5 4l-3.5 -4z`, '#D9432F', INK, 1.4)
  if (kind === 'sanhAn' && !female) s += path(`M${cx - 6} 62L${cx} 74L${cx + 6} 62z`, '#fff') + path(`M${cx - 5} 64l5 3l5 -3v6l-5 -3l-5 3z`, '#C93A4C', INK, 1.3)
  if (kind === 'khachVoi') s += path(`M${cx - 11} 63L${cx + 12} 92`, 'none', INK, 6) + path(`M${cx - 11} 63L${cx + 12} 92`, 'none', '#7A5230', 3)
  if (kind === 'binhDan' && look % 3 === 1) s += path(`M${cx - 17} 77Q${cx} 82 ${cx + 17} 77M${cx - 18} 84Q${cx} 89 ${cx + 18} 84`, 'none', shade(shirt, 0.45), 3)

  // đầu
  s += ellipse(cx - 21.5, hy + 3, 4, 5, skin) + ellipse(cx + 21.5, hy + 3, 4, 5, skin)
  s += ellipse(cx, hy, 22, 21, skin)
  s += face(cx, hy + 3, spec.face ?? 'thuong', skin, glasses, beard)
  s += hairFront(style, cx, hy, hair)

  // mũ nón
  if (kind === 'chef') {
    s += path(`M${cx - 16} ${hy - 13}V${hy - 23}Q${cx - 27} ${hy - 28} ${cx - 18} ${hy - 36}Q${cx - 11} ${hy - 44} ${cx} ${hy - 38}Q${cx + 11} ${hy - 44} ${cx + 18} ${hy - 36}Q${cx + 27} ${hy - 28} ${cx + 16} ${hy - 23}V${hy - 13}Q${cx} ${hy - 18} ${cx - 16} ${hy - 13}z`, '#fff')
    s += path(`M${cx - 16} ${hy - 19}Q${cx} ${hy - 24} ${cx + 16} ${hy - 19}`, 'none', '#D9432F', 3)
  }
  if (kind === 'waiter') s += path(`M${cx - 21} ${hy - 8}Q${cx} ${hy - 26} ${cx + 21} ${hy - 8}L${cx + 20} ${hy - 14}Q${cx} ${hy - 33} ${cx - 20} ${hy - 14}z`, '#F2A922')
  if (kind === 'cleaner') {
    s += path(`M${cx - 23} ${hy - 3}Q${cx - 22} ${hy - 25} ${cx} ${hy - 25}Q${cx + 22} ${hy - 25} ${cx + 23} ${hy - 3}Q${cx} ${hy - 16} ${cx - 23} ${hy - 3}z`, '#F6D36B')
    s += circle(cx - 8, hy - 17, 1.8, '#D9432F', null) + circle(cx + 6, hy - 19, 1.8, '#D9432F', null) + circle(cx + 15, hy - 12, 1.8, '#D9432F', null)
  }
  if (kind === 'khachVoi') {
    const hc = pick(r, ['#D9432F', '#3FA15B', '#F2A922', '#4E8FCB'])
    s += path(`M${cx - 24} ${hy - 5}Q${cx - 25} ${hy - 28} ${cx} ${hy - 28}Q${cx + 25} ${hy - 28} ${cx + 24} ${hy - 5}Q${cx} ${hy - 13} ${cx - 24} ${hy - 5}z`, hc) + path(`M${cx - 12} ${hy - 22}Q${cx} ${hy - 27} ${cx + 8} ${hy - 23}`, 'none', '#fff', 3, 'opacity=".7"')
  }
  if (kind === 'hangRong' || (kind === 'binhDan' && look % 5 === 2)) s += nonLa(cx, hy - 3)
  if (kind === 'sanhAn' && !female && look % 4 === 0) s += path(`M${cx - 27} ${hy - 12}Q${cx} ${hy - 4} ${cx + 27} ${hy - 12}Q${cx + 20} ${hy - 17} ${cx + 16} ${hy - 17}L${cx + 14} ${hy - 31}Q${cx} ${hy - 35} ${cx - 14} ${hy - 31}L${cx - 16} ${hy - 17}Q${cx - 20} ${hy - 17} ${cx - 27} ${hy - 12}z`, '#6A5140')
  if (child) s += path(`M${cx - 7} ${hy - 23}l7 4l7 -4v8l-7 -4l-7 4z`, '#D9432F', INK, 1.6)

  // tay phía trước và đồ cầm
  if (cook) {
    const dy = alt ? -7 : 0
    s += arm(`M${cx - 14} 70Q${cx - 20} 78 ${cx - 13} 83`) + hand(cx - 12, 84)
    s += path(`M${cx + 20} ${82 + dy}L${cx + 35} ${70 + dy}`, 'none', INK, 4.6) + path(`M${cx + 20} ${82 + dy}L${cx + 35} ${70 + dy}`, 'none', '#C98B52', 2.2) + ellipse(cx + 36, 69 + dy, 5, 3.6, '#C9CDD0')
    s += arm(`M${cx + 14} 70Q${cx + 23} 74 ${cx + 20} ${81 + dy}`) + hand(cx + 20, 83 + dy)
  } else if (carry) {
    s += arm(`M${cx + 14} 70Q${cx + 24} 76 ${cx + 25} 66`) + hand(cx + 25, 64)
    s += ellipse(cx + 24, 59, 16, 5, '#D9A05B') + path(`M${cx + 14} 54q10 13 20 0z`, '#fff', INK, 1.9) + ellipse(cx + 24, 54, 10, 3, '#E98A3C', INK, 1.7)
    s += path(`M${cx + 20} 46q-3 -4 0 -7q3 -3 0 -7M${cx + 28} 46q-3 -4 0 -7q3 -3 0 -7`, 'none', '#fff', 2.2, 'opacity=".85"')
    s += arm(`M${cx - 14} 70Q${cx - 21} 79 ${cx - 17} 86`) + hand(cx - 17, 88)
  } else if (clean) {
    const dx = alt ? 7 : -2
    s += ellipse(cx + 18 + dx, 91, 8, 4.4, '#9FD6E8')
    s += arm(`M${cx + 14} 70Q${cx + 23} 78 ${cx + 18 + dx} 86`) + hand(cx + 18 + dx, 88)
    s += arm(`M${cx - 14} 70Q${cx - 21} 79 ${cx - 17} 86`) + hand(cx - 17, 88)
  } else if (pose === 'eat') {
    s += path(`M${cx + 9} 66L${cx + 20} 58M${cx + 11} 69L${cx + 22} 61`, 'none', '#7A4A24', 2.2)
    s += arm(`M${cx + 14} 71Q${cx + 23} 77 ${cx + 13} 69`) + hand(cx + 12, 68)
  } else {
    s += arm(`M${cx + 15} 69Q${cx + 21} 78 ${cx + 19 + step * 3} 85`) + hand(cx + 19 + step * 3, 88)
    if (kind === 'manager') s += rect(cx + 10, 74, 15, 19, 2, '#C98B52') + rect(cx + 12, 77, 11, 14, 1, '#fff', null) + path(`M${cx + 14} 81h7M${cx + 14} 85h7`, 'none', INK, 1.3)
    if (kind === 'khachVoi' && !sit) s += rect(cx + 14, 82, 8, 12, 2, '#33414F', INK, 1.5)
  }
  if (kind === 'waiter' && !carry) s += path(`M${cx - 24} 74q6 -4 11 0l-1 13q-5 3 -9 0z`, '#fff', INK, 1.7)
  return s
}

export function charSvg(spec: CharSpec) {
  const k = spec.kind === 'treEm' ? 0.76 : 1
  const body = build(spec)
  return svgDoc(CHAR_W, CHAR_H, k === 1 ? body : `<g transform="translate(${(CHAR_W * (1 - k)) / 2} ${CHAR_H * (1 - k)}) scale(${k})">${body}</g>`)
}

/** Chân dung nửa người cho thẻ nhân viên */
export function portraitSvg(spec: CharSpec) {
  const bg = { chef: '#FFE3B8', waiter: '#FAD6CC', cleaner: '#D6EBF7', cashier: '#DDEFD3', manager: '#DAD9F2' }[spec.kind as Role] ?? '#FCE1A6'
  const inner =
    `<rect x="2" y="0" width="80" height="88" fill="${bg}"/>` +
    circle(42, 44, 36, shade(bg, 0.4), null) +
    path('M2 6Q12 16 22 6Q32 16 42 6Q52 16 62 6Q72 16 82 6V0H2z', '#D9432F', null) +
    path('M22 6Q32 16 42 6V0H22zM62 6Q72 16 82 6V0H62z', '#FFF6E5', null) +
    build({ ...spec, pose: 'stand' })
  return svgDoc(80, 88, inner, '2 0 80 88')
}

export const charKey = (s: CharSpec) => `c:${s.kind}:${s.look % LOOKS}:${s.pose ?? 'stand'}:${s.face ?? 'thuong'}`
