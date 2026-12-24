import type { ShopKind, Zone } from '../../shared/types.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { footprint, groupOf } from '../../shared/rules/layout.ts'
import { ZONE_COLORS } from '../theme.ts'
import { circle, ellipse, INK, Iso, path, poly, rect, seeded, shade, svgDoc, type Pt } from './svg.ts'
import { lantern } from './buildings.ts'

/** Nửa chiều rộng của một ô sàn trong cảnh quán (px) */
export const U = 40
export const WALL_H = 122

export const KIND_COLORS: Record<ShopKind, [string, string]> = {
  chauA: ['#C93A2A', '#FFF6E5'], chauAu: ['#2F5F9E', '#FFF6E5'], chauMy: ['#B5533C', '#F6CE6A'], trungDong: ['#0F7C78', '#F2C14E'],
  che: ['#4C8C4A', '#FFF0C9'], traSua: ['#A8714A', '#FFE9CF'], caPhe: ['#5E3A26', '#F1DDBE'], banhNgot: ['#D0567E', '#FFF0F3'], kem: ['#4E8FCB', '#FFF6E5'],
}

export interface RoomSpec {
  size: number
  floor: string
  wall: string
  kind: ShopKind
}
/** Toạ độ gốc trong ảnh phòng: góc sau (0,0) nằm ở (roomOx, ROOM_OY) */
export const ROOM_OY = 190
const PAD = 40
export const roomOx = (n: number) => n * U + PAD
export const roomBox = (n: number) => [n * 2 * U + PAD * 2, n * U + ROOM_OY + 40] as const

function floorArt(i: Iso, n: number, id: string): string {
  const [a, c] = (ITEM[id]?.look ?? '#D8CDBB,#CFC3AF').split(',') as [string, string]
  let b = i.floor(0, 0, n, n, a)
  const line = (d: string, col: string, w = 1.2) => path(d, 'none', col, w)
  if (id === 'sanGachBong' || id === 'sanCaRo' || id === 'sanXiMang') {
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++) {
        if (id === 'sanGachBong') b += i.floor(x, y, x + 1, y + 1, a, shade(a, -0.14), 0, 1) + poly([i.p(x + 0.5, y + 0.12), i.p(x + 0.88, y + 0.5), i.p(x + 0.5, y + 0.88), i.p(x + 0.12, y + 0.5)], '#E6B98D', null) + ellipse(...i.p(x + 0.5, y + 0.5), 7, 3.5, c, null)
        else if ((x + y) % 2) b += i.floor(x, y, x + 1, y + 1, c)
      }
    return b
  }
  let d = ''
  if (id === 'sanGo') {
    for (let y = 0.5; y < n; y += 0.5) d += `M${i.p(0, y)}L${i.p(n, y)}`
    for (let y = 0; y < n * 2; y++) for (let x = (y % 3) * 0.9 + 0.8; x < n; x += 2.7) d += `M${i.p(x, y / 2)}L${i.p(x, y / 2 + 0.5)}`
    for (let y = 0; y < n * 2; y += 3) b += i.floor(0, y / 2, n, y / 2 + 0.5, c)
    return b + line(d, shade(a, -0.24))
  }
  const step = id === 'sanGachTau' ? 0.5 : 2
  for (let x = step; x < n; x += step) d += `M${i.p(x, 0)}L${i.p(x, n)}M${i.p(0, x)}L${i.p(n, x)}`
  if (id === 'sanCamThach') {
    const r = seeded(n + 5)
    let v = ''
    for (let k = 0; k < n * 3; k++) {
      const [x, y] = [r() * (n - 1.4), r() * (n - 1.4)]
      v += `M${i.p(x, y)}Q${i.p(x + 0.9, y + r() * 0.5)} ${i.p(x + 1.3, y + 1.2)}`
    }
    b += line(v, c, 1.8)
  }
  return b + line(d, shade(id === 'sanGachTau' ? c : a, -0.16))
}

export function roomSvg(s: RoomSpec) {
  const n = s.size
  const [w, h] = roomBox(n)
  const i = new Iso(roomOx(n), ROOM_OY, U)
  const [fa] = (ITEM[s.floor]?.look ?? '#D8CDBB').split(',') as [string]
  const [wa, trim] = (ITEM[s.wall]?.look ?? '#F6E3BC,#C9992E').split(',') as [string, string]
  const H = WALL_H
  let b = i.floor(-0.12, -0.12, n + 0.12, n + 0.12, shade(fa, -0.3))
  b += poly([i.p(-0.12, n + 0.12), i.p(n + 0.12, n + 0.12), i.p(n + 0.12, n + 0.12, -9), i.p(-0.12, n + 0.12, -9)], shade(fa, -0.4)) + poly([i.p(n + 0.12, -0.12), i.p(n + 0.12, n + 0.12), i.p(n + 0.12, n + 0.12, -9), i.p(n + 0.12, -0.12, -9)], shade(fa, -0.5))
  b += floorArt(i, n, s.floor)
  // thảm chùi chân ở cửa
  b += i.floor(n - 0.92, n - 0.62, n - 0.08, n + 0.02, '#B5472E', INK, 0, 1.6) + i.floor(n - 0.8, n - 0.5, n - 0.2, n - 0.1, '#D9694F', null)
  b += i.wallX(0, 0, n, 0, H, wa) + i.wallY(0, 0, n, 0, H, shade(wa, 0.14))
  let d = ''
  if (s.wall === 'tuongTre') for (let k = 0.2; k < n; k += 0.2) d += `M${i.p(0, k, 26)}L${i.p(0, k, H - 9)}M${i.p(k, 0, 26)}L${i.p(k, 0, H - 9)}`
  if (s.wall === 'tuongGach')
    for (let z = 34, r = 0; z < H - 8; z += 9, r++) {
      d += `M${i.p(0, 0, z)}L${i.p(0, n, z)}M${i.p(0, 0, z)}L${i.p(n, 0, z)}`
      for (let k = r % 2 ? 0.3 : 0.6; k < n; k += 0.6) d += `M${i.p(0, k, z)}L${i.p(0, k, z + 9)}M${i.p(k, 0, z)}L${i.p(k, 0, z + 9)}`
    }
  if (d) b += path(d, 'none', shade(wa, -0.18), 1.2)
  if (s.wall === 'tuongHoa')
    for (let k = 0.4, r = 0; k < n; k += 0.7, r++)
      for (let z = 42 + (r % 2) * 14; z < H - 14; z += 28) for (const q of [i.p(0, k, z), i.p(k, 0, z)] as Pt[]) b += path(`M${q[0] - 6} ${q[1]}q6 -10 12 0q-6 6 -12 0zM${q[0]} ${q[1] + 3}v-9`, '#F9E1DE', trim, 1.1)
  b += i.wallX(0, 0, n, 0, 26, trim, INK, 1.6) + i.wallY(0, 0, n, 0, 26, shade(trim, 0.14), INK, 1.6)
  b += i.wallX(0, 0, n, H - 8, H, trim, INK, 1.6) + i.wallY(0, 0, n, H - 8, H, shade(trim, 0.14), INK, 1.6)
  // mái hiên sọc chạy dọc đỉnh tường, màu theo hướng ẩm thực
  const [ca, cb] = KIND_COLORS[s.kind]
  const drop = 12
  for (let k = 0; k < n * 2; k++) {
    const [u, v] = [k / 2, (k + 1) / 2]
    const c = k % 2 ? ca : cb
    b += poly([i.p(0, u, H + 3), i.p(0, v, H + 3), i.p(0.4, v, H - drop), i.p(0.4, u, H - drop)], shade(c, -0.08), null) + poly([i.p(0.4, u, H - drop), i.p(0.4, v, H - drop), i.p(0.4, v, H - drop - 5), i.p(0.4, (u + v) / 2, H - drop - 9), i.p(0.4, u, H - drop - 5)], shade(c, -0.18), INK, 1.2)
    b += poly([i.p(u, 0, H + 3), i.p(v, 0, H + 3), i.p(v, 0.4, H - drop), i.p(u, 0.4, H - drop)], c, null) + poly([i.p(u, 0.4, H - drop), i.p(v, 0.4, H - drop), i.p(v, 0.4, H - drop - 5), i.p((u + v) / 2, 0.4, H - drop - 9), i.p(u, 0.4, H - drop - 5)], shade(c, -0.1), INK, 1.2)
  }
  b += poly([i.p(0, 0, H + 3), i.p(0, n, H + 3), i.p(0.4, n, H - drop), i.p(0.4, 0.4, H - drop)], 'none') + poly([i.p(0, 0, H + 3), i.p(n, 0, H + 3), i.p(n, 0.4, H - drop), i.p(0.4, 0.4, H - drop)], 'none')
  return svgDoc(w, h, b)
}

/** Mặt đất, vỉa hè và lòng đường chạy trước quán */
export function streetSvg(W: number, D: number, zone: Zone, L: number) {
  const x0 = -L
  const x1 = W + L
  const yEnd = D + 8.4
  const ox = (yEnd - x0) * U
  const top = -(x0 - 6) * (U / 2) + 20
  const i = new Iso(ox, top, U)
  const w = (x1 + 6) * U + ox
  const h = i.p(x1, yEnd)[1] + 30
  const z = ZONE_COLORS[zone]
  let b = i.floor(x0, -6, x1, D + 0.3, z.ground)
  const r = seeded(W * 31 + D)
  for (let k = 0; k < 70; k++) {
    const x = x0 + r() * (x1 - x0)
    const y = -5.5 + r() * (D + 5.5)
    if (x > -0.4 && x < W + 0.4 && y > -0.4) continue
    const [a, c] = i.p(x, y)
    b += zone === 'ngoaiO' || zone === 'nhaGiau' ? path(`M${a - 4} ${c}q1 -6 2 -8M${a} ${c}v-9M${a + 4} ${c}q-1 -6 -2 -8`, 'none', '#7BA955', 2) : ellipse(a, c, 16 * r() + 6, 6, z.groundDark, null, 0, 'opacity=".6"')
  }
  // vỉa hè
  const pave = zone === 'ngoaiO' ? '#E3D2AE' : '#E6D6C3'
  b += i.floor(x0, D + 0.12, x1, D + 2.4, pave)
  let d = ''
  for (let x = x0; x < x1; x += 0.6) d += `M${i.p(x, D + 0.12)}L${i.p(x, D + 2.4)}`
  for (let y = D + 0.72; y < D + 2.4; y += 0.6) d += `M${i.p(x0, y)}L${i.p(x1, y)}`
  b += path(d, 'none', shade(pave, -0.12), 1.4)
  b += poly([i.p(x0, D + 2.4), i.p(x1, D + 2.4), i.p(x1, D + 2.4, -7), i.p(x0, D + 2.4, -7)], '#B9A58D', INK, 1.6)
  // đường
  const road = new Iso(ox, top + 7, U)
  const asphalt = zone === 'ngoaiO' ? '#A58E78' : '#7D7680'
  b += road.floor(x0, D + 2.4, x1, D + 7, asphalt)
  for (let x = x0; x < x1; x += 1.6) b += road.floor(x, D + 4.6, x + 0.85, D + 4.78, '#FFF0C9')
  b += road.floor(x0, D + 7, x1, D + 8.4, pave) + path(`M${road.p(x0, D + 7)}L${road.p(x1, D + 7)}`, 'none', INK, 2)
  return { svg: svgDoc(w, h, b), w, h, ox, oy: top }
}


// ---------- đồ đạc: mọi hình dùng chung một khung, gốc là góc sau của ô đầu tiên ----------

const ITEM_OY = 110
const ITEM_PAD = 26
export function itemFrame(t: string, r: 0 | 1) {
  const [w, d] = groupOf(t) === 'tuong' ? [1, 1] : footprint({ t, r })
  return { ox: d * U + ITEM_PAD, oy: ITEM_OY, w: (w + d) * U + ITEM_PAD * 2, h: ITEM_OY + ((w + d) * U) / 2 + 20 }
}

/** Tâm và nửa cạnh ô vuông vừa khít món đồ, dùng cho ảnh trong cửa hàng */
export function itemFocus(t: string): [number, number, number] {
  const { ox } = itemFrame(t, 0)
  const g = groupOf(t)
  if (g === 'ban') {
    const [w] = footprint({ t, r: 0 })
    return [ox + (w / 2 - 1.5) * U, ITEM_OY + (w / 2 + 1.5) * (U / 2) - 12, 24 + w * 17]
  }
  return [ox, ITEM_OY - (g === 'tuong' ? 20 : 12), g === 'tuong' ? 50 : 52]
}

export function itemSvg(t: string, r: 0 | 1, on = false, wall = 0): string {
  const f = itemFrame(t, r)
  const i = new Iso(f.ox, f.oy, U)
  const it = ITEM[t]
  const g = groupOf(t)
  const [w, d] = g === 'tuong' ? [1, 1] : footprint({ t, r })
  let b = ''
  if (g === 'ban') b = tableArt(i, t, r, it!.seats! / 2, it!.look)
  else if (g === 'bep') b = stoveArt(i, t, it!.look, on)
  else if (g === 'san') b = floorDecor(i, it!.look)
  else if (g === 'tuong') b = wallDecor(i, it!.look, wall)
  else if (t === 'tuLanh') {
    b = i.shadow(0.5, 0.5, 0.6) + i.box(0.1, 0.1, 0.9, 0.9, 0, 78, '#D3E3EA')
    b += r ? i.wallX(0.9, 0.16, 0.84, 4, 48, '#E6F0F4', INK, 1.5) + i.wallX(0.9, 0.16, 0.84, 51, 74, '#E6F0F4', INK, 1.5) + path(`M${i.p(0.9, 0.7, 34)}L${i.p(0.9, 0.7, 44)}M${i.p(0.9, 0.7, 55)}L${i.p(0.9, 0.7, 63)}`, 'none', INK, 3) : i.wallY(0.9, 0.16, 0.84, 4, 48, '#F3F8FA', INK, 1.5) + i.wallY(0.9, 0.16, 0.84, 51, 74, '#F3F8FA', INK, 1.5) + path(`M${i.p(0.28, 0.9, 34)}L${i.p(0.28, 0.9, 44)}M${i.p(0.28, 0.9, 55)}L${i.p(0.28, 0.9, 63)}`, 'none', INK, 3)
    b += circle(...i.p(r ? 0.9 : 0.6, r ? 0.35 : 0.9, 64), 3.4, '#D9432F', INK, 1.2)
  } else if (t === 'quay') {
    b = i.shadow(w / 2, d / 2, 0.8) + i.box(0.1, 0.14, w - 0.1, d - 0.14, 0, 32, '#8A5530', '#E4C08C')
    b += i.wallY(d - 0.14, 0.24, w - 0.24, 6, 26, '#A66A3A', INK, 1.4) + i.wallX(w - 0.1, 0.28, d - 0.28, 6, 26, '#96602F', INK, 1.4)
    const [x, y] = i.p(w * (r ? 0.5 : 0.3), d * (r ? 0.28 : 0.5), 32)
    b += path(`M${x - 11} ${y + 2}l3 -13h17l3 13q-11 5 -23 0z`, '#E8D8BC') + rect(x - 5, y - 17, 12, 7, 1.5, '#9FD6A0', INK, 1.4) + path(`M${x - 6} ${y - 4}h11M${x - 5} ${y - 8}h9`, 'none', INK, 1.3)
  }
  return svgDoc(f.w, f.h, b)
}

function tableArt(i: Iso, t: string, r: 0 | 1, len: number, c: string) {
  const H = 25
  const at = (u: number, v: number, z = 0) => (r ? i.p(1 + v, u, z) : i.p(u, 1 + v, z))
  const [mx, my] = at(len / 2, 0.5)
  let b = ellipse(mx, my + 2, len * U * 0.62, len * U * 0.3 + 5, INK, null, 0, 'opacity=".16"')
  if (t === 'banTron') {
    const [rx, ry] = [len * U * 0.52, len * U * 0.27]
    b += rect(mx - 5, my - H + 4, 10, H, 2, '#7A4A24') + path(`M${mx - rx} ${my - H}q-1 11 6 14q${rx / 2} ${ry + 3} ${rx - 6} ${ry + 2}q${rx / 2} 0 ${rx - 6} ${-ry - 2}q7 -3 6 -14z`, shade(c, -0.06)) + ellipse(mx, my - H, rx, ry, c) + ellipse(mx, my - H, rx * 0.78, ry * 0.76, 'none', '#D9432F', 1.6)
  } else {
    const legs = [[0.16, 0.2], [len - 0.16, 0.2], [0.16, 0.8], [len - 0.16, 0.8]].map(([u, v]) => `M${at(u!, v!)}L${at(u!, v!, H)}`).join('')
    b += path(legs, 'none', INK, 6.4) + path(legs, 'none', shade(c, -0.3), 3.2)
    b += r ? i.box(1.08, 0.08, 1.92, len - 0.08, H - 5, H, c, shade(c, 0.24)) : i.box(0.08, 1.08, len - 0.08, 1.92, H - 5, H, c, shade(c, 0.24))
    if (t === 'banDa') b += path(`M${at(0.5, 0.3, H)}Q${at(len / 2, 0.7, H)} ${at(len - 0.4, 0.4, H)}`, 'none', shade(c, 0.6), 1.6)
    else if (t !== 'banGo') b += path(`M${at(0.2, 0.5, H)}L${at(len - 0.2, 0.5, H)}`, 'none', shade(c, -0.12), 1.3)
  }
  // ống đũa
  return b + rect(mx - 3.500, my - H - 9, 7, 9, 1.500, '#D9432F', INK, 1.300) + path(`M${mx - 1.5} ${my - H - 9}l-2 -6M${mx + 1} ${my - H - 9}l2 -6`, 'none', '#C98B52', 1.700)
}

export const CHAIR_FRAME = { ox: 45, oy: 50, w: 90, h: 100 }
export function chairSvg(id: string, dir: 0 | 1 | 2 | 3) {
  const i = new Iso(CHAIR_FRAME.ox, CHAIR_FRAME.oy, U)
  const c = ITEM[id]?.look ?? '#B9834F'
  const soft = (ITEM[id]?.comfort ?? 0) >= 0.08
  const [a, z] = [0.24, 0.76]
  let b = i.shadow(0.5, 0.5, 0.36)
  const legs = [[a + 0.05, z - 0.05], [z - 0.05, z - 0.05], [z - 0.05, a + 0.05]].map(([x, y]) => `M${i.p(x!, y!)}L${i.p(x!, y!, 12)}`).join('')
  const seat = path(legs, 'none', INK, 5) + path(legs, 'none', shade(c, -0.25), 2.400) + i.box(a, a, z, z, 10, soft ? 18 : 14, c, shade(c, 0.22), 1.800)
  if (id === 'gheNhua') return svgDoc(90, 100, b + seat)
  const top = soft ? 42 : 36
  const back = dir === 0 ? i.box(a, a, z, a + 0.1, 12, top, c, undefined, 1.800) : dir === 1 ? i.box(a, z - 0.1, z, z, 12, top, c, undefined, 1.800) : dir === 2 ? i.box(a, a, a + 0.1, z, 12, top, c, undefined, 1.800) : i.box(z - 0.1, a, z, z, 12, top, c, undefined, 1.800)
  b += dir === 0 || dir === 2 ? back + seat : seat + back
  if (id === 'gheMay') {
    const plane = (u: number, h: number) => (dir === 0 ? i.p(u, a + 0.1, h) : dir === 1 ? i.p(u, z, h) : dir === 2 ? i.p(a + 0.1, u, h) : i.p(z, u, h))
    b += path(`M${plane(0.34, 18)}L${plane(0.66, 34)}M${plane(0.66, 18)}L${plane(0.34, 34)}`, 'none', shade(c, -0.35), 1.300)
  }
  if (id === 'gheBoc') b += circle(...(dir === 0 ? i.p(0.5, a, top + 3) : dir === 1 ? i.p(0.5, z, top + 3) : dir === 2 ? i.p(a, 0.5, top + 3) : i.p(z, 0.5, top + 3)), 3, '#E0A100', INK, 1.200)
  return svgDoc(90, 100, b)
}

function stoveArt(i: Iso, t: string, c: string, on: boolean) {
  let b = i.shadow(0.5, 0.5, 0.6) + i.box(0.06, 0.08, 0.94, 0.92, 0, 28, c)
  b += i.wallY(0.92, 0.2, 0.8, 5, 18, on ? '#FF9A3C' : shade(c, -0.35), INK, 1.500) + i.wallX(0.94, 0.24, 0.76, 5, 18, on ? '#F08A2E' : shade(c, -0.42), INK, 1.500)
  if (t !== 'bepDon') for (let k = 0; k < 3; k++) b += circle(...i.p(0.3 + k * 0.2, 0.92, 23), 1.900, '#D9432F', INK, 0.900)
  if (t === 'bepVang') b += path(`M${i.p(0.06, 0.92, 28)}L${i.p(0.94, 0.92, 28)}L${i.p(0.94, 0.08, 28)}`, 'none', '#FFF0C9', 2.200)
  const pot = (u: number, v: number, s: number) => {
    const [x, y] = i.p(u, v, 31)
    let p = path(`M${x - 13 * s} ${y - 9 * s}v9a13 6.500 0 0 0 26 0v-9z`.replace(/a13 6.500 0 0 0 26 0/, `a${13 * s} ${6.500 * s} 0 0 0 ${26 * s} 0`), '#8E9AA3', INK, 1.900) + ellipse(x, y - 9 * s, 13 * s, 5.800 * s, on ? '#F0B25A' : '#5B4A42', INK, 1.900) + path(`M${x - 13 * s} ${y - 5}h-4M${x + 13 * s} ${y - 5}h4`, 'none', INK, 2.600)
    if (on) p += circle(x - 4, y - 10 * s, 2, '#FFF6E5', null) + circle(x + 4, y - 8 * s, 1.700, '#4C8C4A', null) + path(`M${x - 3} ${y - 18}q-3 -4 0 -8M${x + 5} ${y - 18}q-3 -4 0 -8`, 'none', '#FFFFFF', 2, 'opacity=".9"')
    return p
  }
  b += t === 'bepDon' ? pot(0.5, 0.5, 1) : pot(0.32, 0.34, 0.76) + pot(0.68, 0.66, 0.76)
  if (t === 'bepCongNghiep' || t === 'bepVang') b = i.wallY(0.1, 0.08, 0.92, 28, 52, shade(c, 0.15), INK, 1.700) + b
  return b
}

function floorDecor(i: Iso, look: string) {
  const [x, y] = i.p(0.5, 0.5)
  let b = i.shadow(0.5, 0.5, 0.42)
  const pot = (c: string) => path(`M${x - 13} ${y - 21}h26l-4 21q-9 5 -18 0z`, c) + rect(x - 15, y - 25, 30, 7, 2.500, shade(c, 0.2))
  switch (look) {
    case 'cay':
      b += pot('#B5673F')
      for (const [dx, dy] of [[-17, -14], [-10, -32], [2, -40], [13, -30], [19, -12]] as Pt[]) b += path(`M${x} ${y - 24}Q${x + dx * 1.1} ${y - 24 + dy * 0.6} ${x + dx} ${y - 24 + dy}Q${x + dx * 0.4} ${y - 24 + dy * 0.8} ${x} ${y - 24}z`, '#6BAA4E', INK, 1.800)
      break
    case 'quat':
      b += pot('#4E8FCB') + path(`M${x} ${y - 24}Q${x - 4} ${y - 40} ${x + 2} ${y - 50}`, 'none', '#7A5230', 5) + circle(x - 7, y - 45, 12, '#5E9E4E') + circle(x + 8, y - 50, 12, '#6BAA4E') + circle(x, y - 60, 10, '#7DBB55')
      for (const [a, c] of [[-10, -46], [0, -40], [10, -52], [0, -62], [6, -43], [-5, -55]] as Pt[]) b += circle(x + a, y + c, 2.500, '#F29A2E', INK, 0.800)
      break
    case 'gom':
      b += path(`M${x - 7} ${y - 50}h14q-2 9 7 17q9 13 -4 32q-10 5 -20 0q-13 -19 -4 -32q9 -8 7 -17z`, '#E9EEF2') + path(`M${x - 13} ${y - 26}q6 -7 13 0t13 0M${x - 11} ${y - 9}q11 6 22 0`, 'none', '#2F6FD0', 2.200) + ellipse(x, y - 50, 8, 3, '#C9D6DE')
      break
    case 'den':
      b += path(`M${x - 9} ${y}L${x} ${y - 10}L${x + 9} ${y}M${x} ${y - 8}V${y - 48}`, 'none', INK, 4.500) + path(`M${x - 13} ${y - 48}h26l-4 -27h-18z`, '#FFE3A0') + path(`M${x - 11} ${y - 57}h22M${x - 10} ${y - 66}h20M${x} ${y - 48}v-27`, 'none', '#B0813A', 1.500)
      break
    case 'beca':
      b += i.box(0.12, 0.2, 0.88, 0.8, 0, 22, '#7A4A24') + i.box(0.12, 0.2, 0.88, 0.8, 22, 52, '#8FD0E4', '#C8EAF3') + path(`M${x - 14} ${y - 26}q5 -5 10 0q-5 5 -10 0l-4 -3v6zM${x + 16} ${y - 34}q-5 -5 -10 0q5 5 10 0l4 -3v6z`, '#F08A2E', INK, 1.200) + path(`M${x + 1} ${y - 18}q-4 -7 0 -13`, 'none', '#3F8F55', 2.600)
      break
    case 'nonbo':
      b += ellipse(x, y - 4, 30, 14, '#8C949B') + ellipse(x, y - 7, 25, 10, '#7CC4D8', INK, 1.500) + path(`M${x - 17} ${y - 7}L${x - 9} ${y - 38}L${x - 3} ${y - 26}L${x + 5} ${y - 56}L${x + 13} ${y - 24}L${x + 18} ${y - 6}Q${x} ${y + 2} ${x - 17} ${y - 7}z`, '#A9A39A') + path(`M${x + 5} ${y - 54}L${x + 3} ${y - 24}L${x + 8} ${y - 8}`, 'none', '#DDF1F7', 3) + circle(x - 10, y - 36, 5, '#5E9E4E', INK, 1.300) + circle(x + 13, y - 22, 5, '#5E9E4E', INK, 1.300)
      break
    case 'sutu':
      for (const [k, s] of [[-11, 0.8], [12, 1]] as Pt[]) {
        const [q, z] = [x + k, y + (k > 0 ? 4 : -5)]
        b += rect(q - 11 * s, z - 9, 22 * s, 10, 2, '#8C949B') + path(`M${q - 9 * s} ${z - 9}q-3 -20 5 -25h8q8 6 5 25z`, '#C3C8CB') + circle(q, z - 37 * s, 10 * s, '#D5D9DB') + circle(q - 3.5, z - 38 * s, 1.300, INK, null) + circle(q + 3.5, z - 38 * s, 1.300, INK, null) + path(`M${q - 4} ${z - 32 * s}q4 3 8 0`, 'none', INK, 1.400)
      }
      break
  }
  return b
}

function wallDecor(i: Iso, look: string, wall: number) {
  // u chạy dọc tường, z là độ cao
  const P = (u: number, z: number): Pt => (wall ? i.p(0, u, z) : i.p(u, 0, z))
  const F = (u0: number, u1: number, z0: number, z1: number, c: string, s: string | null = INK, sw = 1.700) => poly([P(u0, z0), P(u1, z0), P(u1, z1), P(u0, z1)], c, s, sw)
  const [x, y] = P(0.5, 68)
  switch (look) {
    case 'tranh':
      return F(0.06, 0.94, 48, 90, '#8A5530') + F(0.14, 0.86, 53, 85, '#BFE3EE', null) + poly([P(0.14, 53), P(0.86, 53), P(0.86, 63), P(0.5, 72), P(0.14, 62)], '#6BA653', null) + F(0.55, 0.76, 58, 67, '#D9A55E', INK, 1) + circle(...P(0.3, 79), 3.400, '#F2A922', null)
    case 'lich':
      return F(0.26, 0.74, 48, 88, '#FFFBF1') + F(0.26, 0.74, 74, 88, '#D9432F') + path(`M${P(0.36, 66)}L${P(0.64, 66)}M${P(0.36, 60)}L${P(0.64, 60)}M${P(0.36, 54)}L${P(0.54, 54)}`, 'none', INK, 1.500)
    case 'dongho':
      return F(0.3, 0.7, 42, 90, '#8A5530') + ellipse(...P(0.5, 77), 9, 10, '#FFF6E5', INK, 1.600) + path(`M${P(0.5, 77)}v-6M${P(0.5, 77)}l4 2`, 'none', INK, 1.600) + F(0.37, 0.63, 45, 63, '#5E3318', INK, 1.200) + circle(...P(0.5, 51), 3.400, '#F2A922', INK, 1.100)
    case 'non':
      return [[0.25, 78], [0.72, 82], [0.5, 58]].map(([u, z]) => { const [a, b] = P(u!, z!); return path(`M${a - 13} ${b + 5}L${a} ${b - 9}L${a + 13} ${b + 5}Q${a} ${b + 10} ${a - 13} ${b + 5}z`, '#F3DDA6', INK, 1.700) + path(`M${a - 7} ${b}q7 3 14 0`, 'none', '#C9A65F', 1.300) }).join('')
    case 'denlong':
      return path(`M${P(0, 94)}Q${P(0.5, 80)} ${P(1, 94)}`, 'none', INK, 1.700) + [0.16, 0.5, 0.84].map((u, k) => lantern(...P(u, k === 1 ? 72 : 78), 1.050, k === 1 ? '#F2A922' : '#E0442E')).join('')
    case 'quat':
      return path(`M${x} ${y + 16}L${x - 25} ${y - 6}Q${x} ${y - 32} ${x + 25} ${y - 6}z`, '#F6D7C8') + [-14, 0, 14].map((k) => path(`M${x} ${y + 16}L${x + k} ${y - 16 + Math.abs(k) * 0.3}`, 'none', '#B5472E', 1.300)).join('') + circle(x, y - 6, 4.500, '#D9432F', INK, 1.200) + circle(x, y + 15, 2.600, '#8A5530', INK, 1.200)
    case 'hoa':
      return F(0.05, 0.95, 46, 92, '#C98B52') + F(0.12, 0.88, 50, 88, '#FFFBF1', null) + [[0.28, 76, '#E3508F'], [0.5, 62, '#F2A922'], [0.72, 78, '#8445B8'], [0.34, 58, '#D9432F'], [0.68, 60, '#4E8FCB']].map(([u, z, c]) => { const [a, b] = P(u as number, z as number); return [0, 1, 2, 3, 4].map((k) => circle(a + Math.cos(k * 1.257) * 4, b + Math.sin(k * 1.257) * 4, 3, c as string, INK, 0.800)).join('') + circle(a, b, 2, '#FFF0C9', null) }).join('')
    default:
      return F(0, 1, 42, 94, '#D9A93A') + F(0.07, 0.93, 46, 90, '#5E1914') + path(`M${P(0.12, 56)}Q${P(0.35, 78)} ${P(0.52, 60)}Q${P(0.7, 78)} ${P(0.88, 58)}`, 'none', '#F2C14E', 2.600) + circle(...P(0.7, 82), 4.500, '#F2C14E', null) + path(`M${P(0.18, 50)}L${P(0.82, 50)}`, 'none', '#E8694F', 2)
  }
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
