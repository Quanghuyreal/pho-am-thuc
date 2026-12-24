import type { BuildingType, SnackKind, Zone } from '../../shared/types.ts'
import { circle, ellipse, INK, Iso, path, pick, poly, rect, seeded, shade, svgDoc, type Pt } from './svg.ts'

/** Khung hình của mọi vật trên ô đất: đáy ô là hình thoi 128x64, tâm ô ở (B_CX, B_CY) */
export const B_W = 168
export const B_H = 250
export const B_CX = 84
export const B_CY = 206
const iso = () => new Iso(B_CX, B_CY - 32, 64)

const PASTEL = ['#F5C76B', '#8CC6B2', '#F0A08A', '#BFD693', '#F2DDB0', '#9DBFE0', '#E8B4C4']

export function lantern(x: number, y: number, s = 1, c = '#E0442E') {
  return (
    path(`M${x} ${y - 9 * s}V${y - 5 * s}`, 'none', INK, 1.4) +
    ellipse(x, y, 5.4 * s, 5.8 * s, c, INK, 1.5) +
    path(`M${x - 2 * s} ${y - 5 * s}Q${x - 4 * s} ${y} ${x - 2 * s} ${y + 5 * s}M${x + 2 * s} ${y - 5 * s}Q${x + 4 * s} ${y} ${x + 2 * s} ${y + 5 * s}`, 'none', '#FFC94D', 1.1) +
    rect(x - 2.6 * s, y - 6.8 * s, 5.2 * s, 2 * s, 0.6, '#F2A922', INK, 1) +
    path(`M${x} ${y + 6 * s}v${5 * s}`, 'none', '#F2A922', 1.8)
  )
}

function awningY(i: Iso, y: number, x0: number, x1: number, z: number, d: number, drop: number, a: string, b: string, k = 6) {
  let s = ''
  const w = (x1 - x0) / k
  for (let j = 0; j < k; j++) {
    const xa = x0 + j * w
    s += poly([i.p(xa, y, z), i.p(xa + w, y, z), i.p(xa + w, y + d, z - drop), i.p(xa, y + d, z - drop)], j % 2 ? a : b, null)
    s += poly([i.p(xa, y + d, z - drop), i.p(xa + w, y + d, z - drop), i.p(xa + w, y + d, z - drop - 5), i.p(xa + w / 2, y + d, z - drop - 8), i.p(xa, y + d, z - drop - 5)], j % 2 ? shade(a, -0.1) : shade(b, -0.1), INK, 1.2)
  }
  return s + poly([i.p(x0, y, z), i.p(x1, y, z), i.p(x1, y + d, z - drop), i.p(x0, y + d, z - drop)], 'none', INK, 2)
}
function awningX(i: Iso, x: number, y0: number, y1: number, z: number, d: number, drop: number, a: string, b: string, k = 6) {
  let s = ''
  const w = (y1 - y0) / k
  for (let j = 0; j < k; j++) {
    const ya = y0 + j * w
    s += poly([i.p(x, ya, z), i.p(x, ya + w, z), i.p(x + d, ya + w, z - drop), i.p(x + d, ya, z - drop)], j % 2 ? shade(a, -0.1) : shade(b, -0.1), null)
    s += poly([i.p(x + d, ya, z - drop), i.p(x + d, ya + w, z - drop), i.p(x + d, ya + w, z - drop - 5), i.p(x + d, ya + w / 2, z - drop - 8), i.p(x + d, ya, z - drop - 5)], j % 2 ? shade(a, -0.2) : shade(b, -0.2), INK, 1.2)
  }
  return s + poly([i.p(x, y0, z), i.p(x, y1, z), i.p(x + d, y1, z - drop), i.p(x + d, y0, z - drop)], 'none', INK, 2)
}

/** Mái dốc, sóng mái chạy theo trục x */
function gable(i: Iso, x0: number, y0: number, x1: number, y1: number, z: number, h: number, c: string, wall: string, lines = 7, e = 0.07) {
  const ym = (y0 + y1) / 2
  let s = poly([i.p(x1, y0, z), i.p(x1, y1, z), i.p(x1, ym, z + h)], shade(wall, -0.16))
  s += poly([i.p(x0 - e, y0 - e, z - 3), i.p(x1 + e, y0 - e, z - 3), i.p(x1 + e, ym, z + h), i.p(x0 - e, ym, z + h)], shade(c, -0.22))
  s += poly([i.p(x0 - e, y1 + e, z - 3), i.p(x1 + e, y1 + e, z - 3), i.p(x1 + e, ym, z + h), i.p(x0 - e, ym, z + h)], c)
  let d = ''
  for (let k = 1; k < lines; k++) {
    const x = x0 - e + ((x1 - x0 + 2 * e) * k) / lines
    const a = i.p(x, y1 + e, z - 3)
    const b = i.p(x, ym, z + h)
    d += `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`
  }
  return s + path(d, 'none', shade(c, -0.25), 1.5) + path(`M${i.p(x0 - e, ym, z + h)}L${i.p(x1 + e, ym, z + h)}`, 'none', INK, 3.2)
}

export function bush(x: number, y: number, s = 1, c = '#5E9E4E') {
  return path(`M${x - 12 * s} ${y}Q${x - 17 * s} ${y - 9 * s} ${x - 8 * s} ${y - 11 * s}Q${x - 4 * s} ${y - 19 * s} ${x + 4 * s} ${y - 13 * s}Q${x + 14 * s} ${y - 14 * s} ${x + 12 * s} ${y}Q${x} ${y + 4 * s} ${x - 12 * s} ${y}z`, c, INK, 1.8)
}
/** Giàn hoa giấy */
function hoaGiay(x: number, y: number, w: number, h: number, seed: number) {
  const r = seeded(seed + 3)
  let s = path(`M${x} ${y}q${w * 0.2} ${-h * 0.6} ${w * 0.5} ${-h * 0.4}q${w * 0.4} ${-h * 0.3} ${w * 0.5} ${h * 0.35}q${-w * 0.2} ${h * 0.6} ${-w * 0.5} ${h * 0.35}q${-w * 0.4} ${h * 0.2} ${-w * 0.5} ${-h * 0.3}z`, '#5E9E4E', INK, 1.6)
  for (let k = 0; k < 9; k++) s += circle(x + r() * w, y - h * 0.35 + r() * h * 0.6, 2.6, pick(r, ['#E3508F', '#F07BB0', '#D63C7C']), null)
  return s
}
function bonNuoc(i: Iso, x: number, y: number, z: number) {
  const [a, b] = i.p(x, y, z)
  return path(`M${a - 8} ${b + 5}V${b - 1}M${a + 8} ${b + 5}V${b - 1}`, 'none', INK, 2) + rect(a - 12, b - 12, 24, 12, 6, '#D5DEE3', INK, 1.7) + path(`M${a - 6} ${b - 9}h11`, 'none', '#fff', 2)
}

function tree(x: number, y: number, s = 1, kind = 0) {
  if (kind === 1) {
    // dừa
    let t = path(`M${x - 3 * s} ${y}Q${x + 5 * s} ${y - 30 * s} ${x} ${y - 58 * s}l${5 * s} 0Q${x + 11 * s} ${y - 28 * s} ${x + 5 * s} ${y}z`, '#B78A5A', INK, 1.8)
    for (const [dx, dy] of [[-26, 6], [-22, -14], [0, -22], [22, -14], [28, 6]] as Pt[])
      t += path(`M${x + 2 * s} ${y - 58 * s}Q${x + dx * 0.6 * s} ${y + (dy - 72) * s} ${x + dx * s} ${y + (dy - 54) * s}Q${x + dx * 0.4 * s} ${y + (dy - 58) * s} ${x + 2 * s} ${y - 54 * s}z`, '#6BAA4E', INK, 1.6)
    return t + circle(x - 1 * s, y - 53 * s, 3.4 * s, '#8A6A3A', INK, 1.3) + circle(x + 6 * s, y - 53 * s, 3.4 * s, '#8A6A3A', INK, 1.3)
  }
  if (kind === 2) {
    // chuối
    let t = path(`M${x - 4 * s} ${y}L${x - 2 * s} ${y - 28 * s}h${5 * s}L${x + 4 * s} ${y}z`, '#A9B86A', INK, 1.7)
    for (const [dx, dy] of [[-20, -26], [-13, -46], [5, -52], [19, -40], [21, -20]] as Pt[])
      t += path(`M${x} ${y - 26 * s}Q${x + (dx - 7) * s} ${y + (dy - 5) * s} ${x + dx * s} ${y + dy * s}Q${x + (dx + 5) * s} ${y + (dy + 9) * s} ${x} ${y - 26 * s}z`, '#7DBB55', INK, 1.6)
    return t
  }
  return (
    rect(x - 3.5 * s, y - 22 * s, 7 * s, 22 * s, 2, '#9A6A42', INK, 1.8) +
    path(`M${x - 22 * s} ${y - 24 * s}Q${x - 30 * s} ${y - 42 * s} ${x - 13 * s} ${y - 46 * s}Q${x - 8 * s} ${y - 64 * s} ${x + 6 * s} ${y - 57 * s}Q${x + 25 * s} ${y - 58 * s} ${x + 22 * s} ${y - 40 * s}Q${x + 31 * s} ${y - 24 * s} ${x + 13 * s} ${y - 20 * s}Q${x - 5 * s} ${y - 13 * s} ${x - 22 * s} ${y - 24 * s}z`, '#6BA653') +
    path(`M${x - 13 * s} ${y - 36 * s}q5 -8 12 -7M${x + 3 * s} ${y - 30 * s}q8 1 11 -6`, 'none', '#92C573', 2.6)
  )
}

function motorbike(x: number, y: number, c: string, s = 1, rider = false) {
  let t =
    circle(x - 12 * s, y, 5.6 * s, '#3A3336', INK, 1.6) + circle(x + 12 * s, y, 5.6 * s, '#3A3336', INK, 1.6) + circle(x - 12 * s, y, 2 * s, '#C9CDD0', null) + circle(x + 12 * s, y, 2 * s, '#C9CDD0', null) +
    path(`M${x - 16 * s} ${y - 6 * s}Q${x - 12 * s} ${y - 13 * s} ${x - 3 * s} ${y - 11 * s}L${x + 4 * s} ${y - 5 * s}L${x + 8 * s} ${y - 18 * s}L${x + 13 * s} ${y - 17 * s}L${x + 15 * s} ${y - 5 * s}L${x + 9 * s} ${y - 6 * s}L${x + 6 * s} ${y - 1 * s}H${x - 7 * s}z`, c, INK, 1.7) +
    path(`M${x - 15 * s} ${y - 12 * s}Q${x - 8 * s} ${y - 16 * s} ${x - 1 * s} ${y - 12 * s}`, 'none', '#4A332A', 4 * s) +
    path(`M${x + 9 * s} ${y - 18 * s}l${-3 * s} ${-5 * s}h${-4 * s}`, 'none', INK, 2)
  if (rider)
    t +=
      path(`M${x - 7 * s} ${y - 13 * s}L${x - 5 * s} ${y - 30 * s}H${x + 2 * s}L${x + 1 * s} ${y - 13 * s}L${x + 6 * s} ${y - 5 * s}h${-5 * s}z`, '#F1E2C6', INK, 1.7) +
      path(`M${x - 1 * s} ${y - 27 * s}L${x + 7 * s} ${y - 21 * s}`, 'none', INK, 5) +
      path(`M${x - 1 * s} ${y - 27 * s}L${x + 7 * s} ${y - 21 * s}`, 'none', '#F1E2C6', 2.6) +
      circle(x - 1 * s, y - 38 * s, 9 * s, '#F2C196', INK, 1.7) +
      path(`M${x - 10.5 * s} ${y - 38 * s}Q${x - 10 * s} ${y - 50 * s} ${x - 1 * s} ${y - 50 * s}Q${x + 9 * s} ${y - 50 * s} ${x + 9 * s} ${y - 40 * s}z`, c, INK, 1.7) +
      ellipse(x + 4 * s, y - 37 * s, 1.1 * s, 1.6 * s, INK, null)
  return t
}
export const motorbikeSvg = (c: string) => svgDoc(60, 64, ellipse(30, 57, 21, 4, INK, null, 0, 'opacity=".18"') + motorbike(29, 53, c, 1, true))
export const parkedBikeSvg = (c: string) => svgDoc(60, 64, ellipse(30, 57, 21, 4, INK, null, 0, 'opacity=".18"') + motorbike(29, 53, c, 1))

// ---------- nhà dân theo vùng ----------

function tinHouse(v: number) {
  const i = iso()
  const r = seeded(v + 11)
  const wall = pick(r, ['#EBD9B0', '#D9C2A0', '#BFD3C6', '#E9C5A7'])
  const roof = pick(r, ['#B0705A', '#8FA6B0', '#C08A5A'])
  let s = i.shadow(0.55, 0.55, 0.5)
  if (v % 2) s += tree(...i.p(0.12, 0.2), 0.95, 1)
  s += i.box(0.2, 0.22, 0.82, 0.78, 0, 34, wall)
  s += i.wallY(0.78, 0.42, 0.58, 0, 24, '#7A5230') + i.wallY(0.78, 0.65, 0.76, 11, 23, '#9FD0DC')
  s += i.wallX(0.82, 0.36, 0.52, 11, 23, '#9FD0DC') + path(`M${i.p(0.82, 0.44, 11)}L${i.p(0.82, 0.44, 23)}`, 'none', INK, 1.4)
  s += gable(i, 0.2, 0.22, 0.82, 0.78, 34, 20, roof, wall)
  const [jx, jy] = i.p(0.24, 0.9)
  s += path(`M${jx - 6} ${jy - 11}q-5 8 1 12h10q6 -4 1 -12z`, '#B5673F', INK, 1.7)
  s += v % 2 ? bush(...i.p(0.92, 0.6), 0.8) : tree(...i.p(0.92, 0.42), 0.75, 2)
  return s
}
function tubeHouse(v: number) {
  const i = iso()
  const r = seeded(v * 7 + 23)
  const wall = PASTEL[v % PASTEL.length]!
  const floors = 2 + (v % 3)
  const fh = 33
  const a = 0.12
  const b = 0.88
  let s = i.shadow(0.55, 0.55, 0.55)
  for (let f = 0; f < floors; f++) {
    const z = f * fh
    s += i.box(a, a, b, b, z, z + fh, f % 2 ? shade(wall, 0.12) : wall, shade(wall, 0.3))
    if (f === 0) {
      s += i.wallY(b, 0.2, 0.8, 0, 23, '#8FA6B0')
      for (let k = 1; k < 5; k++) s += path(`M${i.p(0.2, b, k * 4.6)}L${i.p(0.8, b, k * 4.6)}`, 'none', shade('#8FA6B0', -0.25), 1.2)
      s += i.wallX(b, 0.25, 0.45, 0, 22, '#7A5230') + i.wallX(b, 0.55, 0.78, 9, 22, '#9FD0DC')
    } else {
      s += i.wallY(b, 0.2, 0.42, z + 7, z + 26, '#9FD0DC') + i.wallY(b, 0.56, 0.78, z + 7, z + 26, '#7FB7A6')
      s += i.wallX(b, 0.2, 0.42, z + 7, z + 26, '#8CC0CF') + i.wallX(b, 0.56, 0.78, z + 7, z + 26, '#6FA796')
      s += i.wallY(b + 0.05, 0.14, 0.86, z, z + 8, shade(wall, 0.45), INK, 1.6)
      if ((f + v) % 2) {
        const [hx, hy] = i.p(0.2, b + 0.06, z + 9)
        s += hoaGiay(hx - 2, hy + 2, 30, 17, v + f)
      }
    }
  }
  s += awningY(i, b, 0.14, 0.86, 30, 0.16, 7, pick(r, ['#D9432F', '#4C8C4A', '#3B78B8']), '#FFF6E5')
  const top = floors * fh
  s += i.box(a + 0.04, a + 0.04, b - 0.3, b - 0.3, top, top + 14, shade(wall, -0.06)) + bonNuoc(i, 0.68, 0.42, top + 2)
  if (v % 2) {
    // biển dọc
    s += i.wallX(b + 0.03, 0.8, 0.95, 30, 66, '#D9432F') + path(`M${i.p(b + 0.03, 0.875, 60)}L${i.p(b + 0.03, 0.875, 36)}`, 'none', '#FFE08A', 3, 'stroke-dasharray="5 5"')
  }
  return s
}
function tower(v: number) {
  const i = iso()
  const c = ['#8FA7C4', '#C9A9B8', '#A9C0B4', '#D8BE97'][v % 4]!
  const h = 118 + (v % 3) * 14
  let s = i.shadow(0.55, 0.55, 0.6)
  s += i.box(0.06, 0.06, 0.94, 0.94, 0, 26, '#F0DDC0')
  for (let k = 0; k < 4; k++) s += i.wallY(0.94, 0.12 + k * 0.2, 0.27 + k * 0.2, 0, 19, '#FCE1A6', INK, 1.5) + i.wallX(0.94, 0.12 + k * 0.2, 0.27 + k * 0.2, 0, 19, '#F2C97A', INK, 1.5)
  s += i.box(0.13, 0.13, 0.87, 0.87, 26, h, c)
  for (let z = 34; z < h - 10; z += 13)
    for (let k = 0; k < 4; k++) {
      const lit = (k * 7 + z + v * 3) % 5 < 2
      s += i.wallY(0.87, 0.18 + k * 0.17, 0.3 + k * 0.17, z, z + 8, lit ? '#FFE08A' : '#D9ECF5', null) + i.wallX(0.87, 0.18 + k * 0.17, 0.3 + k * 0.17, z, z + 8, lit ? '#FFD35E' : '#B7D3E2', null)
    }
  s += i.box(0.3, 0.3, 0.7, 0.7, h, h + 10, shade(c, -0.1))
  const [ax, ay] = i.p(0.5, 0.5, h + 14)
  s += path(`M${ax} ${ay}v-20`, 'none', INK, 2.4) + circle(ax, ay - 21, 2.6, '#D9432F', INK, 1.2)
  // biển đèn
  const neon = ['#E3508F', '#F2A922', '#3FB6A8', '#D9432F'][v % 4]!
  s += i.wallX(0.9, 0.72, 0.9, 34, 88, neon) + poly([i.p(0.9, 0.75, 38), i.p(0.9, 0.87, 38), i.p(0.9, 0.87, 84), i.p(0.9, 0.75, 84)], 'none', '#FFF6E5', 1.6)
  for (let k = 0; k < 3; k++) s += circle(...(i.p(0.9, 0.81, 48 + k * 14) as Pt), 3.6, '#FFF6E5', null)
  s += awningY(i, 0.94, 0.08, 0.92, 27, 0.14, 7, neon, '#FFF6E5', 8)
  return s
}

/** Khu hành chính: công sở có hàng cột và tháp đồng hồ */
function civic(v: number) {
  const i = iso()
  const c = ['#E9DFC8', '#D9E2E6', '#EAD3B4'][v % 3]!
  const roof = ['#7A8FA0', '#A5542A', '#5E7E72'][(v >> 1) % 3]!
  let s = i.shadow(0.55, 0.55, 0.6) + i.box(0.04, 0.04, 0.96, 0.96, 0, 7, '#C9C2B4') + i.box(0.12, 0.12, 0.88, 0.84, 7, 62, c)
  for (let k = 0; k < 4; k++) {
    if (k !== 1) s += i.wallY(0.84, 0.17 + k * 0.18, 0.28 + k * 0.18, 38, 54, '#9FD0DC', INK, 1.5)
    s += i.wallX(0.88, 0.17 + k * 0.17, 0.27 + k * 0.17, 14, 30, '#8CC0CF', INK, 1.5) + i.wallX(0.88, 0.17 + k * 0.17, 0.27 + k * 0.17, 38, 54, '#8CC0CF', INK, 1.5)
  }
  s += i.wallY(0.84, 0.36, 0.54, 7, 31, '#7A5230')
  for (let k = 0; k < 5; k++) s += i.box(0.13 + k * 0.17, 0.88, 0.18 + k * 0.17, 0.93, 7, 36, '#FFF6E5', undefined, 1.4)
  s += i.box(0.1, 0.8, 0.9, 0.95, 36, 42, shade(c, 0.3)) + i.box(0.09, 0.09, 0.91, 0.87, 62, 68, roof)
  if (v % 2) s += i.box(0.36, 0.34, 0.64, 0.62, 68, 104, c) + circle(...i.p(0.5, 0.62, 88), 7, '#FFFBF1', INK, 1.6) + path(`M${i.p(0.5, 0.62, 88)}v-5M${i.p(0.5, 0.62, 88)}l3 2`, 'none', INK, 1.4) + poly([i.p(0.33, 0.65, 104), i.p(0.67, 0.65, 104), i.p(0.5, 0.48, 128)], roof) + poly([i.p(0.67, 0.65, 104), i.p(0.67, 0.31, 104), i.p(0.5, 0.48, 128)], shade(roof, -0.2))
  else s += i.box(0.28, 0.26, 0.72, 0.66, 68, 80, shade(c, -0.05)) + bush(...i.p(0.06, 1), 0.6) + bush(...i.p(0.98, 0.98), 0.6)
  return s
}
/** Khu nhà giàu: biệt thự sân vườn có hồ bơi */
function villa(v: number) {
  const i = iso()
  const c = ['#FFF6E5', '#F2E3EA', '#E6EFE0'][v % 3]!
  const roof = ['#3E6E86', '#A63A2B', '#6B4A78'][(v >> 1) % 3]!
  let s = i.floor(0.04, 0.04, 0.96, 0.96, '#9CCB76', INK) + tree(...i.p(0.12, 0.2), 0.6, v % 2)
  s += i.box(0.2, 0.12, 0.84, 0.56, 0, 32, c) + i.box(0.3, 0.14, 0.84, 0.52, 32, 60, shade(c, -0.04))
  for (let k = 0; k < 3; k++) s += i.wallY(0.56, 0.25 + k * 0.2, 0.39 + k * 0.2, k === 1 ? 0 : 8, 25, k === 1 ? '#7A5230' : '#9FD0DC', INK, 1.5) + i.wallY(0.52, 0.35 + k * 0.17, 0.46 + k * 0.17, 38, 54, '#FFE3A0', INK, 1.5)
  s += i.wallX(0.84, 0.2, 0.34, 8, 25, '#8CC0CF', INK, 1.5) + i.wallX(0.84, 0.2, 0.44, 38, 54, '#FFD98A', INK, 1.5)
  s += gable(i, 0.3, 0.14, 0.84, 0.52, 60, 18, roof, c, 7)
  s += i.floor(0.14, 0.68, 0.6, 0.9, '#FFF6E5', INK) + i.floor(0.18, 0.71, 0.56, 0.87, '#6CC5DC', INK, 0, 1.4) + path(`M${i.p(0.26, 0.78)}q5 -3 10 0`, 'none', '#FFFFFF', 1.8)
  return s + bush(...i.p(0.78, 0.9), 0.62) + bush(...i.p(0.93, 0.66), 0.55, '#E3508F')
}

export function lotSvg(zone: Zone, v: number) {
  if (zone === 'hanhChinh') return svgDoc(B_W, B_H, civic(v))
  if (zone === 'nhaGiau') return svgDoc(B_W, B_H, villa(v))
  if (zone === 'ngoaiO') {
    const i = iso()
    if (v % 5 === 4) return svgDoc(B_W, B_H, i.shadow(0.5, 0.5, 0.5) + tree(...i.p(0.25, 0.3), 1, 0) + tree(...i.p(0.8, 0.35), 0.85, 1) + tree(...i.p(0.45, 0.85), 0.9, 2) + bush(...i.p(0.85, 0.85), 0.9))
    return svgDoc(B_W, B_H, tinHouse(v))
  }
  if (zone === 'khuPho') return svgDoc(B_W, B_H, tubeHouse(v))
  return svgDoc(B_W, B_H, tower(v))
}

// ---------- quán ăn theo cấp ----------

function plasticSet(i: Iso, x: number, y: number) {
  const [a, b] = i.p(x, y)
  return (
    rect(a - 7, b - 10, 14, 5, 1.5, '#4E8FCB', INK, 1.4) + path(`M${a - 5} ${b - 5}v6M${a + 5} ${b - 5}v6`, 'none', INK, 1.6) +
    rect(a - 17, b - 4, 7, 6, 1.5, '#D9432F', INK, 1.3) + rect(a + 10, b - 4, 7, 6, 1.5, '#D9432F', INK, 1.3) + ellipse(a, b - 11, 3.6, 1.8, '#fff', INK, 1)
  )
}

export function restaurantSvg(tier: number) {
  const i = iso()
  let s = i.shadow(0.55, 0.55, 0.62)
  if (tier <= 1) {
    s += i.box(0.1, 0.1, 0.72, 0.42, 0, 26, '#D9C2A0')
    s += path(`M${i.p(0.08, 0.86)}L${i.p(0.08, 0.86, 44)}M${i.p(0.86, 0.86)}L${i.p(0.86, 0.86, 44)}`, 'none', INK, 3)
    const cart = i.p(0.36, 0.56)
    s += i.box(0.2, 0.5, 0.56, 0.7, 5, 21, '#4C8C4A') + circle(cart[0] - 4, cart[1] + 6, 5, '#3A3336', INK, 1.5) + ellipse(cart[0] + 5, cart[1] - 15, 8, 4, '#C9CDD0') + path(`M${cart[0] + 2} ${cart[1] - 21}q-3 -4 0 -7M${cart[0] + 8} ${cart[1] - 21}q-3 -4 0 -7`, 'none', '#fff', 2.2)
    s += plasticSet(i, 0.74, 0.62) + plasticSet(i, 0.5, 0.92) + plasticSet(i, 0.92, 0.88)
    s += poly([i.p(0.04, 0.12, 62), i.p(0.9, 0.12, 62), i.p(0.9, 0.9, 42), i.p(0.04, 0.9, 42)], '#4E8FCB')
    for (let k = 1; k < 6; k += 2) s += poly([i.p(0.04 + k * 0.143, 0.12, 62), i.p(0.04 + (k + 1) * 0.143, 0.12, 62), i.p(0.04 + (k + 1) * 0.143, 0.9, 42), i.p(0.04 + k * 0.143, 0.9, 42)], '#FFF6E5', null)
    s += poly([i.p(0.04, 0.12, 62), i.p(0.9, 0.12, 62), i.p(0.9, 0.9, 42), i.p(0.04, 0.9, 42)], 'none')
    const [lx, ly] = i.p(0.86, 0.9, 30)
    return svgDoc(B_W, B_H, s + lantern(lx, ly, 0.9))
  }
  if (tier === 2) {
    s += i.box(0.1, 0.1, 0.86, 0.8, 0, 42, '#F2D48F')
    s += i.wallY(0.8, 0.18, 0.6, 0, 27, '#6B4A36') + i.wallY(0.8, 0.22, 0.56, 3, 25, '#FFE08A', null) + i.wallX(0.86, 0.22, 0.5, 11, 28, '#9FD0DC') + i.wallX(0.86, 0.56, 0.72, 0, 26, '#7A5230')
    s += gable(i, 0.1, 0.1, 0.86, 0.8, 42, 20, '#C0563B', '#F2D48F', 9)
    s += awningY(i, 0.8, 0.12, 0.84, 38, 0.2, 9, '#D9432F', '#FFF6E5', 7)
    s += i.wallY(0.84, 0.24, 0.72, 41, 55, '#4C8C4A') + path(`M${i.p(0.3, 0.84, 48)}L${i.p(0.66, 0.84, 48)}`, 'none', '#FFF6E5', 3.4, 'stroke-dasharray="6 5"')
    s += lantern(...(i.p(0.16, 1.02, 20) as Pt), 0.9) + lantern(...(i.p(0.82, 1.02, 20) as Pt), 0.9) + plasticSet(i, 1.02, 0.7)
    return svgDoc(B_W, B_H, s)
  }
  const fancy = tier >= 4
  const wall = fancy ? '#E9C46A' : '#F0B67F'
  const roof = fancy ? '#A63A2B' : '#B5533C'
  const n = fancy ? 3 : 2
  for (let f = 0; f < n; f++) {
    const m = 0.06 + f * 0.05
    const z = f * 44
    s += i.box(m, m, 1 - m, 1 - m, z, z + 36, f % 2 ? shade(wall, 0.18) : wall)
    for (let k = 0; k < 3; k++) {
      const u = m + 0.08 + k * 0.27
      s += i.wallY(1 - m, u, u + 0.18, z + (f ? 6 : 0), z + 27, f === 0 && k === 1 ? '#7A2F22' : '#FFE08A', INK, 1.6) + i.wallX(1 - m, u, u + 0.18, z + 6, z + 27, '#FFD35E', INK, 1.6)
    }
    // mái ngói cong từng tầng
    const e = 0.09
    s += poly([i.p(m - e, 1 - m + e, z + 34), i.p(1 - m + e, 1 - m + e, z + 34), i.p(1 - m - 0.02, 1 - m - 0.02, z + 45), i.p(m + 0.02, 1 - m - 0.02, z + 45)], roof)
    s += poly([i.p(1 - m + e, m - e, z + 34), i.p(1 - m + e, 1 - m + e, z + 34), i.p(1 - m - 0.02, 1 - m - 0.02, z + 45), i.p(1 - m - 0.02, m + 0.02, z + 45)], shade(roof, -0.18))
    for (let k = 0; k < 4; k++) s += lantern(...(i.p(m + 0.04 + (k * (0.92 - 2 * m)) / 3, 1 - m + e, z + 24) as Pt), 0.72, k % 2 ? '#F2A922' : '#E0442E')
  }
  const zt = (n - 1) * 44 + 45
  const m = 0.06 + (n - 1) * 0.05
  s += poly([i.p(m, m, zt), i.p(1 - m, m, zt), i.p(1 - m, 1 - m, zt), i.p(m, 1 - m, zt)], shade(roof, 0.12))
  if (fancy) {
    const [gx, gy] = i.p(0.5, 0.5, zt)
    s += i.box(0.36, 0.36, 0.64, 0.64, zt, zt + 10, '#F2A922') + path(`M${gx - 22} ${gy - 8}Q${gx} ${gy - 16} ${gx} ${gy - 36}Q${gx} ${gy - 16} ${gx + 22} ${gy - 8}z`, roof) + circle(gx, gy - 38, 4, '#FFD35E', INK, 1.6)
  } else s += hoaGiay(i.p(0.1, 0.9, 80)[0], i.p(0.1, 0.9, 78)[1], 40, 20, 4)
  s += i.wallY(1 - 0.02, 0.26, 0.76, 38, 52, fancy ? '#7A2F22' : '#4C8C4A') + path(`M${i.p(0.32, 0.98, 45)}L${i.p(0.7, 0.98, 45)}`, 'none', '#FFE08A', 3.4, 'stroke-dasharray="6 5"')
  s += bush(...i.p(0.12, 1.08), 0.7) + bush(...i.p(0.98, 0.98), 0.7)
  return svgDoc(B_W, B_H, s)
}

const SNACK_LOOK: Record<SnackKind, [string, string]> = { che: ['#4C8C4A', '#F2D06B'], traSua: ['#B8845A', '#5B3A28'], caPhe: ['#7A4A2C', '#FFF6E5'], banhNgot: ['#E58AA8', '#FFF6E5'], kem: ['#5FB3D9', '#FFF0C9'] }
/** Quán món phụ: ki ốt nhỏ, biểu tượng to trên nóc cho biết bán gì */
export function snackSvg(kind: SnackKind) {
  const i = iso()
  const [c, d] = SNACK_LOOK[kind]
  let s = i.shadow(0.55, 0.55, 0.55) + i.box(0.16, 0.18, 0.84, 0.76, 0, 40, shade(c, 0.55))
  s += i.wallY(0.76, 0.24, 0.76, 14, 32, '#FFE9B5', INK, 1.6) + i.box(0.22, 0.76, 0.78, 0.86, 9, 14, '#C98B52', undefined, 1.6) + i.wallX(0.84, 0.3, 0.62, 0, 30, '#7A5230', INK, 1.6)
  s += i.box(0.12, 0.14, 0.88, 0.8, 40, 47, c) + awningY(i, 0.78, 0.14, 0.86, 42, 0.2, 9, c, '#FFF6E5', 7)
  const [x, y] = i.p(0.5, 0.47, 49)
  s += ellipse(x, y, 24, 9, shade(c, -0.15))
  if (kind === 'kem') s += path(`M${x - 11} ${y - 24}L${x} ${y + 2}L${x + 11} ${y - 24}z`, '#E3A95A') + circle(x - 6, y - 29, 10, '#F7B9C8') + circle(x + 7, y - 30, 10, d) + circle(x, y - 40, 10, '#FFFFFF')
  else if (kind === 'banhNgot') s += path(`M${x - 18} ${y - 4}v-14q18 -9 36 0v14q-18 9 -36 0z`, '#F6D9A8') + ellipse(x, y - 18, 18, 7, '#FFF6E5') + circle(x, y - 27, 6, '#D9432F') + path(`M${x - 18} ${y - 11}q18 9 36 0`, 'none', c, 3)
  else if (kind === 'traSua') s += path(`M${x - 13} ${y - 34}h26l-4 34q-9 4 -18 0z`, '#D9A878') + rect(x - 15, y - 39, 30, 6, 2, '#FFF6E5') + path(`M${x + 3} ${y - 39}l5 -14`, 'none', '#D9432F', 4) + [-6, 1, 7].map((k) => circle(x + k, y - 5, 2.8, d, null)).join('')
  else if (kind === 'caPhe') s += path(`M${x + 13} ${y - 20}q12 -2 8 8q-3 5 -10 4`, 'none', INK, 5) + path(`M${x - 17} ${y - 24}q0 24 11 25h12q11 -1 11 -25z`, d) + ellipse(x, y - 24, 17, 6, '#6A432C') + path(`M${x - 5} ${y - 34}q-4 -5 0 -10M${x + 6} ${y - 34}q-4 -5 0 -10`, 'none', '#FFFFFF', 3)
  else s += path(`M${x - 19} ${y - 20}q2 22 14 22h10q12 0 14 -22z`, '#FFFFFF') + ellipse(x, y - 20, 19, 7, d) + circle(x - 7, y - 22, 4, '#B5472E', INK, 1.3) + circle(x + 3, y - 24, 4, '#7DBB55', INK, 1.3) + circle(x + 10, y - 20, 3.4, '#FFFFFF', INK, 1.3)
  return svgDoc(B_W, B_H, s)
}

export function buildingSvg(type: Exclude<BuildingType, 'branch' | 'snack'>) {
  const i = iso()
  let s = i.shadow(0.55, 0.55, 0.58)
  switch (type) {
    case 'kitchen': {
      s += i.box(0.14, 0.14, 0.86, 0.82, 0, 38, '#E9C5A7')
      s += i.wallY(0.82, 0.22, 0.46, 0, 26, '#7A5230') + i.wallY(0.82, 0.54, 0.78, 10, 26, '#FFB65C') + i.wallX(0.86, 0.3, 0.64, 10, 26, '#FFB65C')
      s += gable(i, 0.14, 0.14, 0.86, 0.82, 38, 17, '#8FA6B0', '#E9C5A7', 8) + i.box(0.6, 0.3, 0.74, 0.44, 42, 78, '#C08A5A')
      const [x, y] = i.p(0.67, 0.37, 82)
      s += circle(x, y - 6, 6, '#fff', INK, 1.4) + circle(x + 7, y - 16, 8, '#fff', INK, 1.4) + circle(x + 2, y - 28, 6, '#fff', INK, 1.4)
      break
    }
    case 'garden': {
      s += i.floor(0.06, 0.06, 0.94, 0.94, '#8CC36C', INK) + i.floor(0.42, 0.06, 0.58, 0.94, '#EAD9B5')
      s += tree(...i.p(0.22, 0.2), 0.95, 0) + tree(...i.p(0.82, 0.2), 0.7, 2)
      const [x, y] = i.p(0.24, 0.72)
      s += ellipse(x, y, 19, 9.5, '#7CC4D8') + ellipse(x - 5, y, 4, 2, '#5E9E4E', INK, 1) + ellipse(x + 6, y + 2, 4, 2, '#5E9E4E', INK, 1) + circle(x + 6, y, 2.4, '#F07BB0', INK, 1)
      const [ux, uy] = i.p(0.78, 0.74)
      s += path(`M${ux} ${uy}v-30`, 'none', INK, 3) + path(`M${ux - 22} ${uy - 24}Q${ux} ${uy - 48} ${ux + 22} ${uy - 24}z`, '#F2A922') + path(`M${ux - 7} ${uy - 24}Q${ux} ${uy - 40} ${ux} ${uy - 36}Q${ux} ${uy - 40} ${ux + 7} ${uy - 24}`, '#FFF6E5', INK, 1.4) + rect(ux - 10, uy - 9, 20, 5, 2, '#C98B52', INK, 1.5)
      s += lantern(...(i.p(0.5, 0.1, 26) as Pt), 0.8) + lantern(...(i.p(0.5, 0.95, 20) as Pt), 0.8)
      break
    }
    case 'parking': {
      s += i.floor(0.05, 0.05, 0.95, 0.95, '#B9B0A8', INK)
      for (let k = 0; k < 4; k++) s += path(`M${i.p(0.18 + k * 0.22, 0.12)}L${i.p(0.18 + k * 0.22, 0.48)}`, 'none', '#FFF6E5', 2)
      const cs = ['#D9432F', '#4E8FCB', '#F2A922', '#4C8C4A', '#F1E2C6']
      ;[[0.24, 0.28], [0.62, 0.22], [0.36, 0.62], [0.74, 0.58], [0.6, 0.9]].forEach(([a, b], k) => (s += motorbike(...i.p(a!, b!), cs[k]!, 0.72)))
      const [x, y] = i.p(0.08, 0.94)
      s += path(`M${x} ${y}v-44`, 'none', INK, 3) + rect(x - 11, y - 60, 22, 20, 4, '#2F6FD0') + path(`M${x - 4} ${y - 44}v-12h5q4 3 0 6h-5`, 'none', '#fff', 2.6)
      break
    }
    case 'takeaway': {
      s += i.box(0.2, 0.3, 0.8, 0.72, 6, 32, '#F2A922')
      s += path(`M${i.p(0.24, 0.72, 32)}L${i.p(0.24, 0.72, 60)}M${i.p(0.78, 0.72, 32)}L${i.p(0.78, 0.72, 60)}M${i.p(0.78, 0.34, 32)}L${i.p(0.78, 0.34, 60)}`, 'none', INK, 2.6)
      const [wx, wy] = i.p(0.34, 0.76)
      const [vx, vy] = i.p(0.74, 0.76)
      s += circle(wx, wy, 8, '#3A3336') + circle(wx, wy, 3, '#C9CDD0', null) + circle(vx, vy, 8, '#3A3336') + circle(vx, vy, 3, '#C9CDD0', null)
      s += poly([i.p(0.14, 0.24, 72), i.p(0.88, 0.24, 72), i.p(0.88, 0.5, 78), i.p(0.14, 0.5, 78)], '#C93A2A')
      s += awningY(i, 0.5, 0.14, 0.88, 78, 0.34, 16, '#D9432F', '#FFF6E5', 7)
      const [bx, by] = i.p(0.5, 0.6, 36)
      s += rect(bx - 12, by - 8, 10, 10, 1.5, '#C98B52', INK, 1.4) + rect(bx + 2, by - 6, 9, 9, 1.5, '#FFF6E5', INK, 1.4)
      break
    }
    case 'school':
      s += i.box(0.1, 0.1, 0.9, 0.82, 0, 52, '#F5C76B')
      for (let f = 0; f < 2; f++) for (let k = 0; k < 3; k++) if (f || k !== 1) s += i.wallY(0.82, 0.16 + k * 0.25, 0.32 + k * 0.25, f * 25 + 7, f * 25 + 21, '#9FD0DC', INK, 1.6)
      s += i.wallY(0.82, 0.41, 0.58, 0, 21, '#7A5230') + i.wallX(0.9, 0.2, 0.36, 32, 46, '#8CC0CF') + i.wallX(0.9, 0.5, 0.66, 32, 46, '#8CC0CF') + i.wallX(0.9, 0.2, 0.36, 7, 21, '#8CC0CF') + i.wallX(0.9, 0.5, 0.66, 7, 21, '#8CC0CF')
      s += gable(i, 0.1, 0.1, 0.9, 0.82, 52, 18, '#B5533C', '#F5C76B', 10)
      {
        const [x, y] = i.p(0.98, 0.9)
        s += path(`M${x} ${y}v-66`, 'none', INK, 2.6) + rect(x, y - 66, 24, 15, 1, '#D9432F', INK, 1.6) + path(`M${x + 12} ${y - 64}l1.7 4h4l-3.2 2.6l1.2 4l-3.7 -2.4l-3.7 2.4l1.2 -4l-3.2 -2.6h4z`, '#FFE08A', null)
      }
      break
  }
  return svgDoc(B_W, B_H, s)
}

export function treeSvg(kind: number) {
  return svgDoc(80, 90, ellipse(40, 82, 20, 6, INK, null, 0, 'opacity=".18"') + tree(40, 82, 1.05, kind))
}

export const iconPaths: Record<string, string> = {
  nonla: path('M3 22Q16 27 29 22L17.5 6Q16 4 14.5 6z', '#fff', INK, 1.8) + path('M8 17Q16 20 24 17', 'none', INK, 1.4),
  sen: path('M16 26Q4 24 4 14Q10 14 12 18Q10 10 16 5Q22 10 20 18Q22 14 28 14Q28 24 16 26z', '#fff', INK, 1.8) + path('M16 26Q12 18 16 10Q20 18 16 26', 'none', INK, 1.3),
  trong: circle(16, 16, 11, '#fff', INK, 1.8) + circle(16, 16, 6, 'none', INK, 1.4) + path('M16 11l1.5 3.4l3.6 .4l-2.7 2.4l.8 3.6l-3.2 -1.9l-3.2 1.9l.8 -3.6l-2.7 -2.4l3.6 -.4z', INK, null),
  ca: path('M4 16Q12 6 22 14L29 8Q27 16 29 24L22 18Q12 26 4 16z', '#fff', INK, 1.8) + circle(10, 15, 1.6, INK, null) + path('M15 12Q18 16 15 20', 'none', INK, 1.3),
}
/** Búa đấu giá đánh dấu lô sắp lên sàn */
export const gavelSvg = () => svgDoc(56, 62, path('M28 60l-6 -9Q4 48 4 26Q4 3 28 3Q52 3 52 26Q52 48 34 51z', '#FFE08A', INK, 2.4) + path('M38 40L24 24', 'none', INK, 7) + path('M38 40L24 24', 'none', '#9A5B2F', 3.6) + `<g transform="rotate(-42 22 21)">${rect(11, 14, 23, 13, 3, '#B5673F', INK, 2)}</g>`)
/** Cờ hiệu của người chơi, cắm trên lô đất */
export function flagSvg(color: string, icon: string) {
  return svgDoc(40, 54, ellipse(20, 50, 7, 2.6, INK, null, 0, 'opacity=".25"') + path('M20 34V50', 'none', INK, 3.4) + circle(20, 19, 17, color) + `<g transform="translate(4 3)">${iconPaths[icon]}</g>`)
}
export const iconSvg = (color: string, icon: string, size = 28) => svgDoc(size, size, `<circle cx="16" cy="16" r="15" fill="${color}" stroke="${INK}" stroke-width="1.6"/><g transform="translate(3.2 3.2) scale(.8)">${iconPaths[icon]}</g>`, '0 0 32 32')
