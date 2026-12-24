import type { DishDef } from '../../shared/config.ts'
import type { Zone } from '../../shared/types.ts'
import { ZONE_COLORS } from '../theme.ts'
import { circle, ellipse, INK, Iso, path, poly, rect, seeded, shade, svgDoc, type Pt } from './svg.ts'
import { lantern } from './buildings.ts'

/** Nửa chiều rộng của một ô sàn trong cảnh quán (px) */
export const U = 52

const FLOORS = [
  ['#D9CBB4', '#CFBFA5'],
  ['#EED9B4', '#D98F6B'],
  ['#D9945F', '#CC8550'],
  ['#F6EBD8', '#E8CF9B'],
]
const WALLS = ['#C9B48E', '#BFD9B8', '#F2D9A2', '#8E3B32']

export interface RoomSpec {
  tier: number
  W: number
  D: number
  decor: number
  zone: Zone
}
/** Toạ độ gốc trong ảnh phòng: góc sau (0,0) nằm ở (roomOx, ROOM_OY) */
export const ROOM_OY = 190
const PAD = 60
export const roomOx = (s: RoomSpec) => s.D * U + PAD
export const roomSize = (s: RoomSpec) => [(s.W + s.D) * U + PAD * 2, ((s.W + s.D) * U) / 2 + ROOM_OY + 60] as const

export function roomSvg(s: RoomSpec) {
  const [w, h] = roomSize(s)
  const i = new Iso(roomOx(s), ROOM_OY, U)
  const { tier, W, D, decor } = s
  const [f1, f2] = FLOORS[tier - 1]!
  let b = ''
  // nền
  b += poly([i.p(-0.12, -0.12), i.p(W + 0.12, -0.12), i.p(W + 0.12, D + 0.12), i.p(-0.12, D + 0.12)], shade(f2!, -0.25))
  b += poly([i.p(-0.12, D + 0.12), i.p(W + 0.12, D + 0.12), i.p(W + 0.12, D + 0.12, -9), i.p(-0.12, D + 0.12, -9)], shade(f2!, -0.35)) + poly([i.p(W + 0.12, -0.12), i.p(W + 0.12, D + 0.12), i.p(W + 0.12, D + 0.12, -9), i.p(W + 0.12, -0.12, -9)], shade(f2!, -0.45))
  b += i.floor(0, 0, W, D, f1!)
  const step = tier === 3 ? 0.5 : 1
  if (tier === 3) {
    // gạch tàu lát so le
    let d = ''
    for (let x = step; x < W; x += step) d += `M${i.p(x, 0)}L${i.p(x, D)}`
    for (let y = step; y < D; y += step) d += `M${i.p(0, y)}L${i.p(W, y)}`
    b += path(d, 'none', shade(f1!, -0.18), 1.4)
  } else
    for (let x = 0; x < W; x++)
      for (let y = 0; y < D; y++) {
        const x1 = Math.min(x + 1, W)
        const y1 = Math.min(y + 1, D)
        if (tier === 2) {
          // gạch bông
          const c = i.p(x + 0.5, y + 0.5)
          b += i.floor(x, y, x1, y1, f1!, shade(f1!, -0.14), 0, 1)
          if (x + 1 <= W && y + 1 <= D) b += poly([i.p(x + 0.5, y + 0.12), i.p(x + 0.88, y + 0.5), i.p(x + 0.5, y + 0.88), i.p(x + 0.12, y + 0.5)], '#E6B98D', null) + ellipse(c[0], c[1], 9, 4.5, '#7FAE9B', null)
        } else if ((x + y) % 2) b += i.floor(x, y, x1, y1, f2!)
      }
  // khu bếp lát gạch riêng
  const kd = 2.3
  b += i.floor(0, 0, W, kd, tier === 1 ? '#C4B59C' : '#DCE6E4')
  for (let x = 0; x < W * 2; x++) for (let y = 0; y < kd * 2 - 1; y++) if ((x + y) % 2) b += i.floor(x / 2, y / 2, Math.min(W, (x + 1) / 2), Math.min(kd, (y + 1) / 2), tier === 1 ? '#B9A98F' : '#C3D4D2')

  const wall = WALLS[tier - 1]!
  const wh = tier === 1 ? 62 : 118
  // hai bức tường sau
  b += i.wallX(0, 0, D, 0, wh, wall) + i.wallY(0, 0, W, 0, wh, shade(wall, 0.12))
  if (tier === 1) {
    // vách tôn
    let d = ''
    for (let y = 0.25; y < D; y += 0.25) d += `M${i.p(0, y, 0)}L${i.p(0, y, wh)}`
    for (let x = 0.25; x < W; x += 0.25) d += `M${i.p(x, 0, 0)}L${i.p(x, 0, wh)}`
    b += path(d, 'none', shade(wall, -0.18), 1.5)
  } else {
    const trim = tier === 4 ? '#D9A93A' : tier === 3 ? '#8A5530' : '#5F9A82'
    b += i.wallX(0, 0, D, 0, tier === 2 ? 40 : 30, tier === 2 ? '#7DB39B' : trim, INK, 1.6) + i.wallY(0, 0, W, 0, tier === 2 ? 40 : 30, shade(tier === 2 ? '#7DB39B' : trim, 0.12), INK, 1.6)
    b += i.wallX(0, 0, D, wh - 8, wh, trim, INK, 1.6) + i.wallY(0, 0, W, wh - 8, wh, shade(trim, 0.12), INK, 1.6)
    // gạch men sau bếp
    b += i.wallY(0, 0.05, W - 0.05, 40, 84, '#F7F3EA', INK, 1.4)
    let d = ''
    for (let x = 0.4; x < W; x += 0.4) d += `M${i.p(x, 0, 40)}L${i.p(x, 0, 84)}`
    for (let z = 51; z < 84; z += 11) d += `M${i.p(0.05, 0, z)}L${i.p(W - 0.05, 0, z)}`
    b += path(d, 'none', '#CFD8D3', 1.2)
    // cửa sổ, tranh trên tường trái
    for (let y = 3, k = 0; y + 1.1 < D; y += 1.9, k++) {
      if (k % 2 === 0) {
        b += i.wallX(0, y, y + 1.1, 50, 96, '#A9DCEB') + i.wallX(0, y + 0.52, y + 0.58, 50, 96, '#FFF6E5', INK, 1.2) + i.wallX(0, y - 0.05, y + 1.15, 45, 50, '#FFF6E5', INK, 1.4)
        b += ellipse(...i.p(0, y + 0.3, 58), 9, 6, '#6BA653', null)
      } else {
        const pics = ['#F2A922', '#4E8FCB', '#E8694F']
        b += i.wallX(0, y + 0.1, y + 0.95, 56, 92, '#8A5530') + i.wallX(0, y + 0.17, y + 0.88, 60, 88, pics[k % 3]!, null) + poly([i.p(0, y + 0.88, 60), i.p(0, y + 0.5, 78), i.p(0, y + 0.17, 60)], '#4C8C4A', null) + circle(...i.p(0, y + 0.3, 81), 3.4, '#FFF6E5', null)
      }
    }
  }
  // mái hiên sọc chạy dọc đỉnh tường
  const [ca, cb] = tier === 1 ? ['#4E8FCB', '#FFF6E5'] : tier === 2 ? ['#D9432F', '#FFF6E5'] : tier === 3 ? ['#4C8C4A', '#FFF0C9'] : ['#8E2F28', '#F2C14E']
  const seg = 0.42
  const drop = 13
  for (let y = 0, k = 0; y < D - 0.01; y += seg, k++) {
    const y1 = Math.min(D, y + seg)
    const c = k % 2 ? ca! : cb!
    b += poly([i.p(0, y, wh + 3), i.p(0, y1, wh + 3), i.p(0.36, y1, wh - drop), i.p(0.36, y, wh - drop)], shade(c, -0.08), null) + poly([i.p(0.36, y, wh - drop), i.p(0.36, y1, wh - drop), i.p(0.36, y1, wh - drop - 6), i.p(0.36, (y + y1) / 2, wh - drop - 11), i.p(0.36, y, wh - drop - 6)], shade(c, -0.18), INK, 1.3)
  }
  for (let x = 0, k = 0; x < W - 0.01; x += seg, k++) {
    const x1 = Math.min(W, x + seg)
    const c = k % 2 ? ca! : cb!
    b += poly([i.p(x, 0, wh + 3), i.p(x1, 0, wh + 3), i.p(x1, 0.36, wh - drop), i.p(x, 0.36, wh - drop)], c, null) + poly([i.p(x, 0.36, wh - drop), i.p(x1, 0.36, wh - drop), i.p(x1, 0.36, wh - drop - 6), i.p((x + x1) / 2, 0.36, wh - drop - 11), i.p(x, 0.36, wh - drop - 6)], shade(c, -0.1), INK, 1.3)
  }
  b += poly([i.p(0, 0, wh + 3), i.p(0, D, wh + 3), i.p(0.36, D, wh - drop), i.p(0.36, 0.36, wh - drop)], 'none') + poly([i.p(0, 0, wh + 3), i.p(W, 0, wh + 3), i.p(W, 0.36, wh - drop), i.p(0.36, 0.36, wh - drop)], 'none')
  // bảng treo cạnh bếp
  if (decor >= 2) {
    b += i.wallX(0, 0.5, 1.7, wh * 0.45, wh * 0.86, '#4A332A') + path(`M${i.p(0, 1.55, wh * 0.76)}L${i.p(0, 0.75, wh * 0.76)}M${i.p(0, 1.55, wh * 0.65)}L${i.p(0, 0.9, wh * 0.65)}M${i.p(0, 1.55, wh * 0.54)}L${i.p(0, 0.65, wh * 0.54)}`, 'none', '#FFE08A', 2.6)
  }
  // dây đèn lồng dọc hai tường
  const nl = decor + 1
  for (let k = 0; k < nl; k++) {
    const y = 0.8 + ((D - 1.2) * k) / Math.max(1, nl - 1)
    const [lx, ly] = i.p(0.42, y, wh - 24)
    b += lantern(lx, ly, 1.25, k % 2 ? '#F2A922' : '#E0442E')
  }
  for (let k = 0; k < nl; k++) {
    const x = 0.8 + ((W - 1.3) * k) / Math.max(1, nl - 1)
    const [lx, ly] = i.p(x, 0.42, wh - 24)
    b += lantern(lx, ly, 1.25, k % 2 ? '#E0442E' : '#F2A922')
  }
  return svgDoc(w, h, b)
}

/** Mặt đất, vỉa hè và lòng đường chạy trước quán */
export function streetSvg(W: number, D: number, zone: Zone, L: number) {
  const x0 = -L
  const x1 = W + L
  const yEnd = D + 6.5
  const ox = (yEnd - x0) * U
  const top = -(x0 - 4.5) * (U / 2) + 20
  const i = new Iso(ox, top, U)
  const w = (x1 + 4.5) * U + ox
  const h = i.p(x1, yEnd)[1] + 30
  const z = ZONE_COLORS[zone]
  let b = i.floor(x0, -4.5, x1, D + 0.3, z.ground)
  const r = seeded(W * 31 + D)
  for (let k = 0; k < 70; k++) {
    const x = x0 + r() * (x1 - x0)
    const y = -4 + r() * (D + 4)
    if (x > -0.4 && x < W + 0.4 && y > -0.4) continue
    const [a, c] = i.p(x, y)
    b += zone === 'ngoaiO' ? path(`M${a - 4} ${c}q1 -6 2 -8M${a} ${c}v-9M${a + 4} ${c}q-1 -6 -2 -8`, 'none', '#7BA955', 2) : ellipse(a, c, 16 * r() + 6, 6, z.groundDark, null, 0, 'opacity=".6"')
  }
  // vỉa hè
  const pave = zone === 'ngoaiO' ? '#E3D2AE' : '#E6D6C3'
  b += i.floor(x0, D + 0.12, x1, D + 1.9, pave)
  let d = ''
  for (let x = x0; x < x1; x += 0.6) d += `M${i.p(x, D + 0.12)}L${i.p(x, D + 1.9)}`
  for (let y = D + 0.72; y < D + 1.9; y += 0.6) d += `M${i.p(x0, y)}L${i.p(x1, y)}`
  b += path(d, 'none', shade(pave, -0.12), 1.4)
  b += poly([i.p(x0, D + 1.9), i.p(x1, D + 1.9), i.p(x1, D + 1.9, -7), i.p(x0, D + 1.9, -7)], '#B9A58D', INK, 1.6)
  // đường
  const road = new Iso(ox, top + 7, U)
  const asphalt = zone === 'ngoaiO' ? '#A58E78' : '#7D7680'
  b += road.floor(x0, D + 1.9, x1, D + 5.4, asphalt)
  for (let x = x0; x < x1; x += 1.6) b += road.floor(x, D + 3.58, x + 0.85, D + 3.72, '#FFF0C9')
  b += road.floor(x0, D + 5.4, x1, D + 6.5, pave) + path(`M${road.p(x0, D + 5.4)}L${road.p(x1, D + 5.4)}`, 'none', INK, 2)
  return { svg: svgDoc(w, h, b), w, h, ox, oy: top }
}

/** Bàn: gốc ảnh (45,40) là tâm chân bàn */
export function tableSvg(large: boolean, level: number) {
  const [cx, cy] = [60, 58]
  const r = large ? 34 : 25
  const h = level <= 1 ? 22 : 27
  const top = ['#5AA0D8', '#C98B52', '#A9683C', '#FFFFFF', '#FFF9EE'][level - 1]!
  let b = ellipse(cx, cy + 3, r * 0.95, r * 0.46, INK, null, 0, 'opacity=".18"')
  if (level <= 1) b += path(`M${cx - r * 0.6} ${cy - h}L${cx - r * 0.7} ${cy}M${cx + r * 0.6} ${cy - h}L${cx + r * 0.7} ${cy}M${cx} ${cy - h}V${cy + 6}`, 'none', INK, 6) + path(`M${cx - r * 0.6} ${cy - h}L${cx - r * 0.7} ${cy}M${cx + r * 0.6} ${cy - h}L${cx + r * 0.7} ${cy}M${cx} ${cy - h}V${cy + 6}`, 'none', shade(top, -0.2), 3)
  else b += rect(cx - 5, cy - h, 10, h, 2, '#7A4A24') + ellipse(cx, cy, 14, 6, '#7A4A24')
  if (level >= 4) {
    const c = level === 5 ? '#B5302A' : '#FFFFFF'
    b += path(`M${cx - r} ${cy - h}Q${cx - r - 2} ${cy - h + 13} ${cx - r + 5} ${cy - h + 15}Q${cx - r / 2} ${cy - h + 28} ${cx} ${cy - h + 27}Q${cx + r / 2} ${cy - h + 28} ${cx + r - 5} ${cy - h + 15}Q${cx + r + 2} ${cy - h + 13} ${cx + r} ${cy - h}z`, c)
  } else b += path(`M${cx - r} ${cy - h}v5a${r} ${r * 0.5} 0 0 0 ${r * 2} 0v-5z`, shade(top, -0.2))
  b += ellipse(cx, cy - h, r, r * 0.5, top)
  if (level === 5) b += ellipse(cx, cy - h, r * 0.72, r * 0.34, 'none', '#E0A100', 1.8)
  // ống đũa
  b += rect(cx - 4, cy - h - 12, 7, 10, 1.5, '#D9432F', INK, 1.4) + path(`M${cx - 2} ${cy - h - 12}l-2 -6M${cx + 1} ${cy - h - 12}l2 -6`, 'none', '#C98B52', 1.8)
  return svgDoc(120, 82, b)
}
export const TABLE_ANCHOR = { x: 60 / 120, y: 58 / 82 }

export function stoolSvg(level: number) {
  if (level <= 1)
    return svgDoc(40, 36, ellipse(20, 30, 12, 4, INK, null, 0, 'opacity=".18"') + path('M11 13L8 29H14L15 18H25L26 29H32L29 13z', '#D9432F', INK, 2) + ellipse(20, 12, 10, 5, '#EE6A55', INK, 2) + ellipse(20, 12, 2.5, 1.2, INK, null))
  const c = ['#C98B52', '#8A5530', '#6E3B22', '#B5302A'][level - 2]!
  return svgDoc(40, 36, ellipse(20, 30, 12, 4, INK, null, 0, 'opacity=".18"') + path('M12 13L10 30M28 13L30 30M20 16V32', 'none', INK, 4.6) + path('M12 13L10 30M28 13L30 30M20 16V32', 'none', shade(c, -0.1), 2) + path('M9 11v4a11 5.5 0 0 0 22 0v-4z', shade(c, -0.2), INK, 2) + ellipse(20, 11, 11, 5.5, level >= 5 ? '#E05A4A' : c, INK, 2))
}

/** Bếp nấu, gốc ảnh ở chân giữa mặt trước */
export function stoveSvg(level: number, on: boolean) {
  const i = new Iso(60, 44, 46)
  const c = ['#B5673F', '#9AA7B0', '#B8C4CC', '#CFD8DE', '#E3E8EB'][level - 1]!
  let b = i.box(0.1, 0.12, 0.98, 0.86, 0, 30, c)
  b += i.wallY(0.86, 0.22, 0.86, 6, 20, on ? '#FF9A3C' : shade(c, -0.3), INK, 1.6)
  if (on) b += path(`M${i.p(0.35, 0.86, 6)}q2 -10 5 0M${i.p(0.55, 0.86, 6)}q3 -13 6 0`, '#FFE08A', null)
  if (level >= 3) for (let k = 0; k < 3; k++) b += circle(...(i.p(0.3 + k * 0.2, 0.87, 25) as Pt), 2, '#D9432F', INK, 1)
  const [x, y] = i.p(0.52, 0.48, 34)
  b += path(`M${x - 17} ${y - 11}v11a17 8 0 0 0 34 0v-11z`, level >= 2 ? '#8E9AA3' : '#6E5A4E') + ellipse(x, y - 11, 17, 7.6, on ? '#F0B25A' : '#5B4A42') + path(`M${x - 17} ${y - 5}h-5M${x + 17} ${y - 5}h5`, 'none', INK, 3)
  if (on) b += circle(x - 5, y - 12, 2.4, '#FFF6E5', null) + circle(x + 6, y - 10, 2, '#4C8C4A', null) + circle(x + 1, y - 13, 1.8, '#D9432F', null)
  return svgDoc(120, 100, b)
}
export const STOVE_ORIGIN = { x: 60 / 120, y: 44 / 100 }

export function counterSvg(len: number, tier: number) {
  const i = new Iso(24, 40, U)
  const c = ['#C08A5A', '#B5673F', '#8A5530', '#7A2F22'][tier - 1]!
  let b = i.box(0, 0, len, 0.42, 0, 30, c, tier === 4 ? '#F6EBD8' : shade(c, 0.35))
  for (let x = 0.5; x < len - 0.2; x += 0.75) b += i.wallY(0.42, x - 0.28, x + 0.28, 6, 24, shade(c, 0.14), INK, 1.3)
  return { svg: svgDoc(len * U + 60, 40 + ((len + 0.42) * U) / 2 + 14, b), ax: 24, ay: 40 }
}

export function cashierSvg(tier: number) {
  const i = new Iso(62, 60, U)
  const c = ['#4C8C4A', '#4C8C4A', '#8A5530', '#B5302A'][tier - 1]!
  let b = i.shadow(0.5, 0.5, 0.6) + i.box(0, 0, 0.7, 1.05, 0, 34, c)
  b += i.wallX(0.7, 0.12, 0.93, 7, 27, shade(c, 0.2), INK, 1.5)
  const [x, y] = i.p(0.35, 0.4, 34)
  b += path(`M${x - 13} ${y}l3 -15h20l3 15q-13 6 -26 0z`, '#E8D8BC') + rect(x - 6, y - 21, 14, 8, 1.5, '#9FD6A0', INK, 1.5) + path(`M${x - 7} ${y - 6}h13M${x - 6} ${y - 10}h11`, 'none', INK, 1.4)
  // thần tài nhỏ và chậu quất
  const [q, k] = i.p(0.35, 0.86, 34)
  b += path(`M${q - 7} ${k - 7}h14l-3 9h-8z`, '#B5673F', INK, 1.6) + circle(q, k - 15, 9, '#5E9E4E', INK, 1.7) + circle(q - 4, k - 14, 2.2, '#F29A2E', null) + circle(q + 4, k - 17, 2.2, '#F29A2E', null) + circle(q + 1, k - 11, 2.2, '#F29A2E', null)
  return svgDoc(130, 130, b)
}
export const CASHIER_ORIGIN = { x: 62 / 130, y: 60 / 130 }

export function plantSvg(kind: number) {
  const pot = kind % 2 ? '#4E8FCB' : '#B5673F'
  let b = ellipse(30, 80, 15, 5, INK, null, 0, 'opacity=".18"') + path('M17 58h26l-4 22q-9 4 -18 0z', pot) + rect(15, 54, 30, 7, 2.5, shade(pot, 0.2))
  if (kind % 3 === 0) for (const [dx, dy] of [[-17, -14], [-10, -32], [2, -40], [13, -30], [19, -12]] as Pt[]) b += path(`M30 55Q${30 + dx * 1.1} ${55 + dy * 0.6} ${30 + dx} ${55 + dy}Q${30 + dx * 0.4} ${55 + dy * 0.8} 30 55z`, '#6BAA4E', INK, 1.8)
  else if (kind % 3 === 1) {
    b += path('M30 55Q26 40 32 28', 'none', '#7A5230', 5) + circle(24, 32, 12, '#5E9E4E') + circle(38, 26, 12, '#6BAA4E') + circle(30, 17, 10, '#7DBB55')
    for (const [x, y] of [[20, 30], [30, 36], [40, 24], [30, 15], [36, 33], [26, 22]] as Pt[]) b += circle(x, y, 2.4, '#F29A2E', INK, 0.8)
  } else for (let k = 0; k < 5; k++) b += path(`M${22 + k * 4} 55Q${20 + k * 5} 36 ${16 + k * 7} ${22 + Math.abs(2 - k) * 5}`, 'none', '#4C8C4A', 4) + circle(16 + k * 7, 21 + Math.abs(2 - k) * 5, 4.6, k % 2 ? '#F07BB0' : '#E3508F', INK, 1.3)
  return svgDoc(60, 88, b)
}

const FOOD: Record<DishDef['kind'], [string, string]> = {
  nuoc: ['#E9A04A', '#4C8C4A'],
  kho: ['#D9884A', '#F2D06B'],
  cuon: ['#F6EFD9', '#7DBB55'],
  nuong: ['#B5673F', '#4C8C4A'],
  uong: ['#7A4A2C', '#FFF6E5'],
}
export function foodSvg(kind: DishDef['kind']) {
  const [a, g] = FOOD[kind]
  let b = ''
  if (kind === 'nuoc') b = path('M4 13q14 20 28 0z', '#fff', INK, 2) + ellipse(18, 13, 14, 5, a, INK, 2) + circle(13, 12, 1.8, g, null) + circle(21, 14, 1.8, '#D9432F', null) + circle(18, 11, 1.6, '#fff', null)
  else if (kind === 'uong') b = path('M11 5h14l-2 18q-5 2 -10 0z', 'rgba(255,255,255,.7)', INK, 2) + path('M12 12h12l-1 10q-5 2 -10 0z', a, null) + path('M20 8l4 -8', 'none', '#D9432F', 2.4)
  else {
    b = ellipse(18, 17, 16, 6.5, '#fff', INK, 2)
    if (kind === 'cuon') b += [10, 17, 24].map((x) => rect(x - 3, 9, 6.5, 9, 3, a, INK, 1.5) + ellipse(x, 11, 1.7, 1.5, g, null)).join('')
    else b += path('M8 16q3 -11 11 -9q9 -1 9 9q-10 4 -20 0z', a, INK, 1.8) + ellipse(24, 16, 4, 2.4, g, null) + circle(15, 11, 1.7, '#FFE8B8', null)
  }
  return svgDoc(36, 28, b)
}
export const dirtySvg = () => svgDoc(44, 28, ellipse(14, 17, 11, 5, '#F3EDE2', INK, 1.8) + ellipse(14, 16, 6, 2.4, '#C9A27A', null) + path('M24 9q8 14 16 0z', '#F3EDE2', INK, 1.8) + ellipse(32, 9, 8, 3, '#B98C5E', INK, 1.6) + path('M4 24l12 -3M20 24l9 -1', 'none', '#C98B52', 2))

export function vendorCartSvg() {
  // gánh hàng rong
  let b = ellipse(24, 66, 16, 5, INK, null, 0, 'opacity=".18"') + ellipse(108, 66, 16, 5, INK, null, 0, 'opacity=".18"')
  b += path('M24 20Q66 6 108 20', 'none', INK, 6) + path('M24 20Q66 6 108 20', 'none', '#C98B52', 3)
  for (const x of [24, 108]) {
    b += path(`M${x} 19L${x - 14} 48M${x} 19L${x + 14} 48`, 'none', INK, 1.7)
    b += path(`M${x - 17} 48h34l-6 17q-11 4 -22 0z`, '#D9A55E') + path(`M${x - 15} 55q15 5 30 0`, 'none', '#A9743A', 1.8)
    b += ellipse(x, 48, 17, 5.5, '#EBC27E')
    const c = x === 24 ? ['#F2A922', '#F29A2E'] : ['#D9432F', '#7DBB55']
    b += [-9, 0, 9].map((d, k) => circle(x + d, 44 - (k === 1 ? 3 : 0), 5, c[k % 2]!, INK, 1.4)).join('')
  }
  return svgDoc(132, 74, b)
}
export function poleSvg() {
  return svgDoc(70, 250, ellipse(35, 242, 10, 4, INK, null, 0, 'opacity=".2"') + path('M31 242L33 14H38L40 242z', '#B9AFA3') + rect(8, 26, 54, 5, 2, '#8A7565') + rect(13, 42, 44, 5, 2, '#8A7565') + rect(40, 62, 13, 20, 3, '#9AA7B0') + [12, 24, 46, 58].map((x) => rect(x - 2, 19, 4, 7, 1, '#F1E2C6', INK, 1.3)).join('') + path('M33 60q-16 10 -4 20q14 6 6 -14', 'none', INK, 2.2))
}
export function glowSvg() {
  return svgDoc(128, 128, '<defs><radialGradient id="g"><stop offset="0" stop-color="#FFC66B" stop-opacity=".95"/><stop offset=".4" stop-color="#FF9E45" stop-opacity=".4"/><stop offset="1" stop-color="#FF8A30" stop-opacity="0"/></radialGradient></defs><circle cx="64" cy="64" r="64" fill="url(#g)"/>')
}
export const coinSvg = () => svgDoc(28, 28, circle(14, 14, 11, '#F2A922', INK, 2) + circle(14, 14, 7, '#FFD870', '#B87A10', 1.4) + rect(11.2, 11.2, 5.6, 5.6, 0.6, '#B87A10', null))
export function bubbleSvg(kind: 'vui' | 'gian' | 'cho' | 'tien' | 'yeu') {
  const inner = {
    yeu: path('M20 26Q8 18 11 11.5Q15 7 20 12Q25 7 29 11.5Q32 18 20 26z', '#E3506A', INK, 1.7),
    vui: circle(20, 16.5, 9, '#FFD35E', INK, 1.6) + path('M16 15v-1M24 15v-1M15.5 18.5q4.5 5 9 0', 'none', INK, 2),
    gian: circle(20, 16.5, 9, '#E8694F', INK, 1.6) + path('M14.5 12l4 2M25.5 12l-4 2M16 21.5q4 -4 8 0', 'none', INK, 2) + circle(17, 16, 1, INK, null) + circle(23, 16, 1, INK, null),
    cho: circle(20, 16.5, 9, '#fff', INK, 1.6) + path('M20 11v6l4 2', 'none', INK, 2.2),
    tien: circle(20, 16.5, 9, '#F2A922', INK, 1.6) + rect(17.4, 14, 5, 5, 0.6, '#FFF0C9', INK, 1.2),
  }[kind]
  return svgDoc(40, 42, path('M20 40l-5 -9Q4 30 4 17Q4 3 20 3Q36 3 36 17Q36 30 25 31z', '#fff', INK, 2) + inner)
}
