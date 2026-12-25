/** Đồ đạc trong quán và ngoài phố. Mỗi món nằm giữa khung chiếm chỗ, mặt trước nhìn về +z. */
import * as THREE from 'three'
import type { ShopKind } from '../../shared/types.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { keepsake } from './decor.ts'
import { Kit, canvasTexture } from './kit.ts'

export const C = {
  cap: '#2f8f6b', capD: '#23735a', slab: '#dfc199', walk: '#ebe2d1', walk2: '#dccdaa', curb: '#d6c4a6', road: '#c4beb4',
  wood: '#dbb482', woodL: '#e9cda2', woodD: '#a9703f', bark: '#8a5a38',
  leaf: '#74ab74', leafD: '#508a55', leafL: '#97c08a', pot: '#cf7a4d',
  red: '#d9432f', yellow: '#f2a922', cream: '#fff6e5', dark: '#3b2418',
  steel: '#c9d0cd', steelD: '#8f9a97', mint: '#8fcdbb', teal: '#2f8f7a', blue: '#4f8fc9', pink: '#e87a9a', white: '#fbf8f0',
} as const
/** Màu nhận diện từng loại quán: [chính, phụ] */
export const KIND_COLORS: Record<ShopKind, [string, string]> = {
  chauA: ['#c93a2a', '#fff6e5'], chauAu: ['#2f5f9e', '#fff6e5'], chauMy: ['#b5533c', '#f6ce6a'], trungDong: ['#0f7c78', '#f2c14e'],
  che: ['#4c8c4a', '#fff0c9'], traSua: ['#a8714a', '#ffe9cf'], caPhe: ['#5e3a26', '#f1ddbe'], banhNgot: ['#d0567e', '#fff0f3'], kem: ['#4e8fcb', '#fff6e5'],
}
export const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()
const HALF = Math.PI / 2

export interface Model {
  body: () => Kit
  glow?: () => Kit
}

// ---------- bàn, ghế ----------

function condiments(k: Kit, y: number, z = 0) {
  k.cyl(0.04, 0.045, 0.11, '#c23b22', -0.06, y, z, { seg: 7 }).cyl(0.018, 0.028, 0.05, C.leafD, -0.06, y + 0.11, z, { seg: 6 })
  k.cyl(0.04, 0.045, 0.09, '#5a3521', 0.05, y, z - 0.03, { seg: 7 }).cyl(0.018, 0.028, 0.05, C.yellow, 0.05, y + 0.09, z - 0.03, { seg: 6 })
}
const legs = (k: Kit, w: number, d: number, h: number, color: string, t = 0.08) => {
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.box(t, h, t, color, x * (w / 2 - t), 0, z * (d / 2 - t), { r: 0.02 })
}
export const TABLE_TOP = 0.64
/** Bốn cấp bàn: gỗ mộc, mây đan, khăn trắng, đá viền vàng. Mặt bàn cao bằng nhau nên món ăn đặt vừa mọi cấp. */
function table(id: string): Kit {
  const k = new Kit()
  const it = ITEM[id]!
  const len = it.seats! / 2
  const w = len - 0.14
  /** mỗi chỗ ngồi một nhịp, để trang trí lặp đều theo chiều dài bàn */
  const each = (f: (x: number) => void) => Array.from({ length: len }, (_, i) => f(i + 0.5 - len / 2))
  if (it.tier === 2) {
    k.box(w, 0.06, 0.86, '#d2a45c', 0, 0.56, 0, { r: 0.03 }).box(w - 0.08, 0.03, 0.78, '#f0dcae', 0, 0.612, 0, { r: 0.012 })
    k.box(w * 0.62, 0.5, 0.4, '#d8b06a', 0, 0.05, 0, { r: 0.09 })
    for (const y of [0.12, 0.24, 0.36, 0.48]) k.box(w * 0.62 + 0.02, 0.025, 0.42, '#b98a48', 0, y, 0, { r: 0.012 })
    k.box(w * 0.74, 0.05, 0.5, '#b98a48', 0, 0, 0, { r: 0.02 })
    each((x) => k.cyl(0.17, 0.17, 0.006, '#cfa765', x, 0.641, 0, { seg: 16 }).tor(0.12, 0.008, '#b98a48', x, 0.647, 0, { rx: HALF, seg: 14 }))
    k.cyl(0.05, 0.035, 0.08, C.teal, w / 2 - 0.12, 0.64, -0.26, { seg: 8 })
    for (let i = 0; i < 4; i++) k.sph(0.045, i % 2 ? C.leaf : C.leafL, w / 2 - 0.12 + Math.cos(i * 1.6) * 0.04, 0.76, -0.26 + Math.sin(i * 1.6) * 0.04, { seg: 6, seg2: 5 })
    return k
  }
  if (it.tier === 3) {
    k.box(w, 0.05, 0.88, C.white, 0, 0.59, 0, { r: 0.03 }).box(w - 0.015, 0.3, 0.86, '#f1e9da', 0, 0.3, 0, { r: 0.03 })
    k.box(w, 0.02, 0.875, C.yellow, 0, 0.33, 0, { r: 0.008 })
    legs(k, w - 0.12, 0.72, 0.32, C.woodD, 0.07)
    k.box(w - 0.02, 0.006, 0.24, it.look, 0, 0.639, 0, { r: 0 })
    for (const z of [-0.13, 0.13]) k.box(w - 0.02, 0.007, 0.012, C.yellow, 0, 0.639, z, { r: 0 })
    each((x) => k.box(0.1, 0.02, 0.07, '#fbe3b8', x + 0.27, 0.642, 0.28, { r: 0.008 }).box(0.1, 0.02, 0.07, '#fbe3b8', x - 0.27, 0.642, -0.28, { r: 0.008 }))
    k.cyl(0.045, 0.03, 0.12, '#cfe6e4', w / 2 - 0.13, 0.64, -0.28, { seg: 8 })
    for (let i = 0; i < 5; i++) k.sph(0.045, i % 2 ? C.pink : C.red, w / 2 - 0.13 + Math.cos(i * 1.3) * 0.05, 0.81, -0.28 + Math.sin(i * 1.3) * 0.05, { seg: 6, seg2: 5 })
    return k
  }
  if (it.tier === 4) {
    const gold = '#e0a92e'
    k.box(w + 0.02, 0.04, 0.9, gold, 0, 0.545, 0, { r: 0.018 }).box(w, 0.06, 0.88, '#f2eef0', 0, 0.58, 0, { r: 0.025 })
    each((x) => {
      for (const [dx, z, r] of [[-0.18, 0.26, 0.6], [0.2, -0.27, 0.4], [0.05, 0.3, -0.5]] as const) k.box(0.3, 0.004, 0.014, '#c9bfc9', x + dx, 0.639, z, { r: 0, ry: r })
    })
    k.box(w - 0.02, 0.006, 0.26, it.look, 0, 0.639, 0, { r: 0 })
    for (const z of [-0.14, 0.14]) k.box(w - 0.02, 0.007, 0.018, gold, 0, 0.639, z, { r: 0 })
    for (const x of len > 1 ? [-(w / 2 - 0.35), w / 2 - 0.35] : [0]) k.cyl(0.05, 0.07, 0.44, gold, x, 0.1, 0, { seg: 10 }).sph(0.09, gold, x, 0.34, 0, { seg: 10, seg2: 7 }).cyl(0.18, 0.26, 0.08, '#6b2f78', x, 0.03, 0, { seg: 14 }).cyl(0.27, 0.27, 0.03, gold, x, 0, 0, { seg: 14 })
    // chân nến ba nhánh
    const cx = w / 2 - 0.14
    k.cyl(0.05, 0.07, 0.03, gold, cx, 0.64, -0.28, { seg: 10 }).cyl(0.012, 0.012, 0.16, gold, cx, 0.67, -0.28, { seg: 6 })
    for (const d of [-0.07, 0, 0.07]) k.cyl(0.02, 0.02, d ? 0.07 : 0.1, C.white, cx + d, 0.81, -0.28, { seg: 7 }).sph(0.018, '#ffb52e', cx + d, d ? 0.905 : 0.935, -0.28, { s: [0.8, 1.6, 0.8], seg: 6, seg2: 5 })
    k.box(0.16, 0.014, 0.014, gold, cx, 0.8, -0.28, { r: 0 })
    return k
  }
  const c = it.look
  const top = mix(c, '#f3d9ae', 0.4)
  k.box(w, 0.07, 0.84, top, 0, 0.57, 0)
  const n = Math.round(w / 0.24)
  for (let i = 1; i < n; i++) k.box(0.012, 0.004, 0.8, mix(top, C.bark, 0.3), -w / 2 + (w / n) * i, 0.639, 0, { r: 0 })
  k.box(w - 0.12, 0.07, 0.72, c, 0, 0.5, 0, { r: 0.01 })
  legs(k, w - 0.04, 0.8, 0.52, c)
  if (len > 1) k.box(w - 0.3, 0.05, 0.06, C.woodD, 0, 0.16, 0, { r: 0.01 })
  condiments(k, 0.64, len > 1 ? 0 : -0.02)
  return k
}
/** Kiểu ghế đi kèm từng cấp bàn */
const CHAIR_LOOK: Record<string, string> = { gheGo: '#B9834F', gheNhua: '#D9432F', gheMay: '#D8B06A', gheNem: '#4C8C4A', gheBoc: '#7E3B8C' }
export const chairOf = (tableId: string) => ['gheGo', 'gheMay', 'gheNem', 'gheBoc'][(ITEM[tableId]?.tier ?? 1) - 1]!
/** Cả bộ bàn kèm ghế, dùng cho ảnh trong cửa hàng */
export function setKit(id: string): Kit {
  const k = table(id)
  const len = ITEM[id]!.seats! / 2
  const m = new THREE.Matrix4()
  for (const side of [-1, 1])
    for (let i = 0; i < len; i++) {
      m.makeRotationY(side < 0 ? 0 : Math.PI).setPosition(i + 0.5 - len / 2, 0, side * 0.9)
      for (const g of chair(chairOf(id)).parts) k.parts.push(g.applyMatrix4(m))
    }
  return k
}
/** Ghế quay mặt về +z, mặt ngồi cao chừng 0,42 */
export function chair(id: string): Kit {
  const k = new Kit()
  const c = CHAIR_LOOK[id] ?? '#B9834F'
  if (id === 'gheNhua') {
    k.box(0.38, 0.05, 0.38, c, 0, 0.38, 0, { r: 0.022 })
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.box(0.06, 0.39, 0.06, c, x * 0.155, 0, z * 0.155, { r: 0.02, rx: -z * 0.07, rz: x * 0.07 })
    k.box(0.4, 0.04, 0.4, mix(c, '#ffffff', 0.18), 0, 0.15, 0, { r: 0.015 }).box(0.36, 0.045, 0.36, C.cream, 0, 0.149, 0, { r: 0 })
    return k
  }
  if (id === 'gheMay') {
    k.cyl(0.21, 0.18, 0.1, c, 0, 0.33, 0, { seg: 12 }).cyl(0.18, 0.18, 0.02, '#f2dcae', 0, 0.42, 0, { seg: 12 })
    for (let i = 0; i < 4; i++) k.cyl(0.02, 0.025, 0.34, '#b98a48', Math.cos(0.8 + i * HALF) * 0.15, 0, Math.sin(0.8 + i * HALF) * 0.15, { seg: 6 })
    k.tor(0.2, 0.03, c, 0, 0.6, -0.02, { rx: HALF - 0.12, seg: 12, arc: Math.PI, s: [1.05, 1.05, 1], rz: 0 })
    for (let i = 0; i < 5; i++) k.cyl(0.014, 0.014, 0.2, '#b98a48', Math.cos(Math.PI + 0.35 + i * 0.61) * 0.2, 0.42, Math.sin(Math.PI + 0.35 + i * 0.61) * 0.2, { seg: 5 })
    return k
  }
  if (id === 'gheNem') {
    k.box(0.44, 0.12, 0.44, c, 0, 0.33, 0, { r: 0.05 }).box(0.42, 0.44, 0.1, c, 0, 0.42, -0.19, { r: 0.045 })
    k.sph(0.015, C.yellow, -0.08, 0.68, -0.135, { seg: 5, seg2: 4 }).sph(0.015, C.yellow, 0.08, 0.68, -0.135, { seg: 5, seg2: 4 })
    legs(k, 0.42, 0.42, 0.34, C.woodD, 0.05)
    return k
  }
  if (id === 'gheBoc') {
    k.box(0.48, 0.14, 0.46, c, 0, 0.3, 0, { r: 0.06 }).box(0.48, 0.6, 0.12, c, 0, 0.36, -0.2, { r: 0.055 }).box(0.36, 0.44, 0.03, mix(c, '#ffffff', 0.22), 0, 0.46, -0.135, { r: 0.014 })
    for (const x of [-1, 1]) k.box(0.07, 0.2, 0.36, c, x * 0.22, 0.4, 0, { r: 0.03 }).sph(0.04, '#e0a100', x * 0.2, 0.98, -0.2, { seg: 7, seg2: 5 })
    k.box(0.5, 0.03, 0.03, '#e0a100', 0, 0.95, -0.2, { r: 0.012 })
    legs(k, 0.46, 0.44, 0.3, '#e0a100', 0.05)
    return k
  }
  k.box(0.42, 0.05, 0.42, C.woodL, 0, 0.37, 0)
  for (const x of [-1, 1]) k.box(0.05, 0.37, 0.05, c, x * 0.17, 0, 0.17, { r: 0 }).box(0.05, 0.84, 0.05, c, x * 0.17, 0, -0.18, { r: 0.012 })
  for (const x of [-0.5, 0, 0.5]) k.box(0.035, 0.32, 0.025, C.woodL, x * 0.17, 0.46, -0.18, { r: 0 })
  k.box(0.42, 0.08, 0.05, c, 0, 0.77, -0.18, { r: 0.02 })
  return k
}

// ---------- bếp, tủ lạnh, quầy ----------

function stove(id: string): Kit {
  const k = new Kit()
  const base = { bepDon: C.teal, bepGas: '#5c86b8', bepCongNghiep: '#aab4b8', bepVang: '#8c2f3a' }[id] ?? C.teal
  k.box(0.94, 0.72, 0.84, base, 0, 0.04, 0, { r: 0.05 }).box(0.86, 0.05, 0.78, C.dark, 0, 0, 0, { r: 0 })
  k.box(0.98, 0.07, 0.88, id === 'bepVang' ? '#e0a92e' : C.steel, 0, 0.74, 0)
  k.box(0.6, 0.34, 0.03, mix(base, '#000000', 0.45), 0, 0.2, 0.42, { r: 0.012 }).box(0.6, 0.03, 0.05, C.cream, 0, 0.6, 0.45, { r: 0.012 })
  const knob = id === 'bepVang' ? '#ffd978' : C.cream
  for (const x of [-0.3, -0.1, 0.1, 0.3]) k.cyl(0.035, 0.035, 0.04, knob, x, 0.665, 0.43, { rx: HALF, seg: 7 })
  const pot = (x: number, z: number, r: number, h: number, c: string, soup: string) => {
    k.tor(r * 0.7, 0.018, C.dark, x, 0.82, z, { rx: HALF, seg: 10 })
    k.cyl(r, r * 0.94, h, c, x, 0.83, z, { seg: 16, open: true }).cyl(r * 0.96, r * 0.96, 0.02, soup, x, 0.83 + h * 0.78, z, { seg: 16 }).tor(r, 0.018, mix(c, '#000000', 0.2), x, 0.83 + h, z, { rx: HALF, seg: 16 })
    for (const s of [-1, 1]) k.box(0.07, 0.025, 0.07, mix(c, '#000000', 0.25), x + s * (r + 0.03), 0.83 + h * 0.7, z, { r: 0.01 })
  }
  const pan = (x: number, z: number, r: number, c = '#4a4246') => {
    k.cyl(r, r * 0.8, 0.08, c, x, 0.83, z, { seg: 14 }).cyl(r * 0.86, r * 0.86, 0.012, '#e9b25a', x, 0.905, z, { seg: 14 }).box(0.05, 0.03, 0.26, C.woodD, x, 0.87, z + r + 0.1, { r: 0.012 })
  }
  if (id === 'bepDon') pot(0, -0.02, 0.3, 0.4, C.steel, '#c98a3f')
  else if (id === 'bepGas') {
    pot(-0.24, -0.1, 0.2, 0.3, '#d98a4e', '#e9c27a')
    pan(0.24, -0.06, 0.2)
  } else if (id === 'bepCongNghiep') {
    pot(-0.23, -0.16, 0.21, 0.5, '#d5dbdc', '#c96b3f')
    pan(0.24, -0.1, 0.2)
    // chụp hút khói
    k.box(0.96, 0.06, 0.5, '#8f9a97', 0, 1.95, -0.14).cyl(0.16, 0.42, 0.22, '#c3cbcb', 0, 2.0, -0.14, { seg: 4, ry: Math.PI / 4 }).box(0.24, 0.4, 0.24, '#c3cbcb', 0, 2.2, -0.14)
    for (const x of [-0.44, 0.44]) k.box(0.04, 1.2, 0.04, '#8f9a97', x, 0.8, -0.38, { r: 0 })
  } else {
    pot(-0.22, -0.12, 0.22, 0.34, '#e0a92e', '#c96b3f')
    pan(0.25, -0.08, 0.19, '#7a4a2c')
    k.box(0.96, 0.62, 0.06, '#8c2f3a', 0, 0.8, -0.41, { r: 0.02 }).box(0.7, 0.08, 0.08, '#e0a92e', 0, 1.4, -0.41).cyl(0.13, 0.13, 0.05, '#ffd978', 0, 1.12, -0.38, { rx: HALF, seg: 14 })
    for (const x of [-0.45, 0.45]) k.sph(0.06, '#e0a92e', x, 1.46, -0.41, { seg: 8, seg2: 6 })
    for (const x of [-0.38, 0.38]) k.box(0.06, 0.6, 0.03, '#e0a92e', x, 0.1, 0.425, { r: 0.01 })
  }
  return k
}
const stoveFire = () => new Kit().box(0.44, 0.18, 0.03, '#ffb04a', 0, 0.27, 0.432, { r: 0.012 })
function fridge(): Kit {
  const k = new Kit()
  k.box(0.86, 1.72, 0.8, '#f6f2e6', 0, 0.05, 0, { r: 0.07 }).box(0.76, 0.07, 0.7, C.dark, 0, 0, 0, { r: 0 })
  k.box(0.8, 0.98, 0.04, '#cfe9e0', 0, 0.12, 0.4, { r: 0.016 }).box(0.8, 0.56, 0.04, '#cfe9e0', 0, 1.15, 0.4, { r: 0.016 })
  k.box(0.04, 0.3, 0.05, C.yellow, -0.31, 0.72, 0.44, { r: 0.016 }).box(0.04, 0.2, 0.05, C.yellow, -0.31, 1.22, 0.44, { r: 0.016 })
  k.box(0.13, 0.13, 0.015, C.red, 0.12, 1.4, 0.425, { r: 0, rz: 0.12 }).box(0.12, 0.15, 0.015, C.yellow, 0.05, 0.82, 0.425, { r: 0, rz: -0.1 })
  k.box(0.4, 0.26, 0.4, C.woodL, 0.1, 1.77, -0.05).box(0.42, 0.05, 0.42, C.woodD, 0.1, 1.88, -0.05, { r: 0.01 })
  return k
}
const maneki = (k: Kit, x: number, y: number, z: number) => {
  k.sph(0.1, C.cream, x, y + 0.09, z).sph(0.085, C.cream, x, y + 0.23, z)
  for (const s of [-1, 1]) k.cyl(0, 0.035, 0.07, C.red, x + s * 0.05, y + 0.29, z, { seg: 5 }).sph(0.012, C.dark, x + s * 0.032, y + 0.245, z + 0.08, { seg: 5, seg2: 4 })
  k.box(0.045, 0.16, 0.04, C.cream, x + 0.1, y + 0.13, z + 0.02, { r: 0.016 }).sph(0.028, C.yellow, x, y + 0.15, z + 0.09, { seg: 6, seg2: 5 })
}
/** Quầy: nhà hàng có máy tính tiền và mèo thần tài; quán món phụ bày hàng riêng theo loại */
function counter(kind: ShopKind): Kit {
  const k = new Kit()
  const [a, b] = KIND_COLORS[kind]
  k.box(1.86, 0.74, 0.62, C.wood, 0, 0, -0.06, { r: 0.04 }).box(1.96, 0.07, 0.76, C.woodL, 0, 0.74, -0.04)
  for (let i = 0; i < 5; i++) k.box(0.31, 0.54, 0.03, i % 2 ? b : a, -0.72 + i * 0.36, 0.1, 0.26, { r: 0.012 })
  const Y = 0.81
  k.box(0.32, 0.13, 0.28, C.teal, 0.68, Y, 0).box(0.28, 0.18, 0.05, C.dark, 0.68, Y + 0.12, 0.02, { rx: -0.25, r: 0.015 })
  if (kind === 'che') {
    // hàng ly chè nhiều tầng và nồi chè
    const layers = [['#7fae4c', '#f6e6c8', '#c22f45'], ['#4a2f2a', '#fbf6e6', '#7fae4c'], ['#f4b93a', '#fbf6e6', '#e87a9a'], ['#b79ac8', '#f6e6c8', '#7fae4c']]
    layers.forEach((l, i) => {
      const [x, z] = [-0.82 + (i % 2) * 0.22, i < 2 ? 0.14 : -0.14]
      l.forEach((c, j) => k.cyl(0.075 + j * 0.008, 0.07 + j * 0.008, 0.07, c, x, Y + j * 0.07, z, { seg: 9 }))
      k.sph(0.07, '#eaf6f8', x, Y + 0.23, z, { seg: 7, seg2: 5, s: [1, 0.6, 1] })
    })
    for (const [x, c] of [[-0.26, '#7a4a2c'], [0.12, '#f4d27a']] as const) k.cyl(0.17, 0.15, 0.22, '#d5dbdc', x, Y, -0.02, { seg: 12 }).cyl(0.15, 0.15, 0.02, c, x, Y + 0.21, -0.02, { seg: 12 }).box(0.03, 0.2, 0.03, C.steelD, x + 0.06, Y + 0.18, 0.02, { r: 0, rz: -0.4 })
  } else if (kind === 'traSua') {
    // bình lắc, chồng ly, ly trân châu
    k.box(0.36, 0.5, 0.34, '#f3e3d0', -0.1, Y, -0.1).cyl(0.1, 0.1, 0.16, '#a8714a', -0.1, Y + 0.12, 0.1, { seg: 9 }).box(0.3, 0.08, 0.02, a, -0.1, Y + 0.38, 0.08, { r: 0 })
    for (let i = 0; i < 6; i++) k.cyl(0.085, 0.065, 0.1, i % 2 ? '#ffffff' : '#fbe4c8', 0.34, Y + i * 0.05, -0.12, { seg: 9 })
    ;['#d9a77a', '#c3a6d4', '#9dbe63'].forEach((c, i) => {
      const x = -0.82 + i * 0.21
      k.cyl(0.085, 0.065, 0.2, c, x, Y, 0.1, { seg: 9 }).cyl(0.07, 0.066, 0.05, '#33221e', x, Y + 0.002, 0.1, { seg: 9, s: [1.03, 1, 1.03] }).sph(0.085, '#ffffff', x, Y + 0.2, 0.1, { seg: 8, seg2: 5, cut: HALF }).cyl(0.014, 0.014, 0.2, C.red, x + 0.02, Y + 0.2, 0.1, { seg: 5, rz: -0.15 })
    })
  } else if (kind === 'caPhe') {
    // máy pha, phễu hạt, tách
    k.box(0.62, 0.36, 0.4, '#c94a38', -0.42, Y + 0.06, -0.08, { r: 0.05 }).box(0.66, 0.06, 0.46, C.steel, -0.42, Y, -0.04).box(0.6, 0.05, 0.42, C.steel, -0.42, Y + 0.42, -0.08)
    for (const x of [-0.58, -0.28]) k.cyl(0.05, 0.05, 0.05, C.dark, x, Y + 0.24, 0.15, { seg: 8 }).box(0.03, 0.03, 0.16, C.woodD, x, Y + 0.24, 0.24, { r: 0 }).cyl(0.05, 0.035, 0.06, '#ffffff', x, Y + 0.06, 0.15, { seg: 8 })
    for (let i = 0; i < 3; i++) k.cyl(0.06, 0.045, 0.06, '#ffffff', -0.62 + i * 0.18, Y + 0.47, -0.08, { seg: 8 })
    k.cyl(0.1, 0.1, 0.2, '#efe0c4', 0.1, Y, -0.08, { seg: 9 }).cyl(0.095, 0.095, 0.1, '#4a2c1c', 0.1, Y + 0.01, -0.08, { seg: 9, s: [1.06, 1, 1.06] }).cyl(0.1, 0.1, 0.04, C.woodD, 0.1, Y + 0.2, -0.08, { seg: 9 }).cyl(0.13, 0.05, 0.16, C.steel, 0.36, Y + 0.16, -0.08, { seg: 9 }).box(0.16, 0.18, 0.18, C.dark, 0.36, Y, -0.08)
  } else if (kind === 'banhNgot') {
    // tủ kính ba tầng bánh
    k.box(1.2, 0.04, 0.44, C.woodD, -0.3, Y, -0.04, { r: 0 }).box(1.2, 0.03, 0.4, C.woodL, -0.3, Y + 0.25, -0.06, { r: 0 }).box(1.2, 0.04, 0.42, C.woodD, -0.3, Y + 0.5, -0.06, { r: 0 })
    for (const x of [-0.88, 0.28]) k.box(0.03, 0.52, 0.42, C.woodD, x, Y, -0.05, { r: 0 })
    for (let i = 0; i < 4; i++) {
      const x = -0.72 + i * 0.28
      k.cyl(0.1, 0.1, 0.09, ['#f6c9d4', '#6b3f2a', '#fff3da', '#9dbe63'][i]!, x, Y + 0.04, 0.02, { seg: 10 }).sph(0.03, C.red, x, Y + 0.15, 0.02, { seg: 6, seg2: 5 })
      k.cyl(0.055, 0.045, 0.06, '#d9995a', x, Y + 0.28, 0.02, { seg: 7 }).sph(0.065, ['#ffffff', '#f6a8bc', '#f8d56a', '#c3a6d4'][i]!, x, Y + 0.36, 0.02, { seg: 7, seg2: 5 })
    }
    k.cyl(0.2, 0.2, 0.09, '#ffffff', -0.3, Y + 0.54, -0.06, { seg: 14 }).cyl(0.13, 0.13, 0.09, '#f6a8bc', -0.3, Y + 0.63, -0.06, { seg: 12 }).sph(0.04, C.red, -0.3, Y + 0.75, -0.06, { seg: 6, seg2: 5 })
  } else if (kind === 'kem') {
    // tủ kem nhiều vị và ốc quế khổng lồ
    k.box(1.24, 0.14, 0.52, '#e7f2f8', -0.28, Y, -0.04, { r: 0.03 })
    ;['#f6a8bc', '#fff3da', '#6b3f2a', '#9dd6b0', '#f8d56a', '#c3a6d4', '#ffffff', '#f59a5a'].forEach((c, i) => k.cyl(0.115, 0.115, 0.03, C.steelD, -0.74 + (i % 4) * 0.3, Y + 0.13, i < 4 ? -0.16 : 0.09, { seg: 10 }).sph(0.1, c, -0.74 + (i % 4) * 0.3, Y + 0.16, i < 4 ? -0.16 : 0.09, { seg: 8, seg2: 5, s: [1, 0.7, 1] }))
    k.cyl(0.1, 0.02, 0.3, '#e3a95a', 0.42, Y + 0.08, -0.12, { seg: 9 }).cyl(0.09, 0.11, 0.08, C.steel, 0.42, Y, -0.12, { seg: 9 }).sph(0.12, '#f6a8bc', 0.42, Y + 0.42, -0.12, { seg: 9, seg2: 6 }).sph(0.1, '#fff3da', 0.42, Y + 0.56, -0.12, { seg: 9, seg2: 6 }).sph(0.035, C.red, 0.42, Y + 0.67, -0.12, { seg: 6, seg2: 5 })
  } else {
    maneki(k, 0.3, Y, -0.02)
    for (let i = 0; i < 5; i++) k.cyl(0.13, 0.08, 0.05, i % 2 ? '#dfeef2' : C.cream, -0.78, Y + i * 0.035, -0.18, { seg: 12 })
    k.cyl(0.05, 0.045, 0.12, C.mint, -0.5, Y, -0.2, { seg: 8 })
    for (let i = 0; i < 3; i++) k.cyl(0.007, 0.007, 0.2, C.woodD, -0.515 + i * 0.015, Y + 0.05, -0.2, { seg: 4, rz: (i - 1) * 0.12 })
  }
  return k
}

// ---------- trang trí sàn ----------

function floorDecor(id: string): Kit {
  const k = new Kit()
  const pot = (c: string = C.pot, s = 1) => k.cyl(0.19 * s, 0.13 * s, 0.28 * s, c, 0, 0, 0, { seg: 12 }).cyl(0.21 * s, 0.21 * s, 0.05, mix(c, '#000000', 0.12), 0, 0.26 * s, 0, { seg: 12 }).cyl(0.17 * s, 0.17 * s, 0.02, '#6b4a31', 0, 0.3 * s, 0, { seg: 10 })
  switch (id) {
    case 'chauCau':
      pot()
      for (let i = 0; i < 4; i++) k.cyl(0.022, 0.03, 0.6, '#9fb86a', Math.cos(i * 1.7) * 0.05, 0.28, Math.sin(i * 1.7) * 0.05, { seg: 5, rz: Math.cos(i * 1.7) * -0.12, rx: Math.sin(i * 1.7) * 0.12 })
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4
        k.sph(0.2, i % 2 ? C.leaf : C.leafD, Math.cos(a) * 0.22, 0.86 + (i % 3) * 0.16, Math.sin(a) * 0.22, { s: [0.36, 1.25, 0.14], ry: -a + HALF, rx: 0.75 - (i % 3) * 0.2, seg: 7, seg2: 5 })
      }
      return k
    case 'chauQuat':
      pot('#3d78b8')
      k.cyl(0.025, 0.035, 0.24, C.bark, 0, 0.3, 0, { seg: 6 }).ico(0.3, C.leafD, 0, 0.72, 0).ico(0.22, C.leaf, 0.03, 0.95, 0.03)
      for (let i = 0; i < 18; i++) {
        const [a, y] = [i * 2.4, 0.5 + (i / 18) * 0.58]
        const r = 0.31 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.74) / 0.4) ** 2))
        k.sph(0.042, '#f39a2b', Math.cos(a) * r, y, Math.sin(a) * r, { seg: 6, seg2: 4 })
      }
      k.box(0.07, 0.14, 0.02, C.red, 0.2, 0.72, 0.24, { r: 0 })
      return k
    case 'binhGom':
      k.cyl(0.3, 0.32, 0.1, C.woodD, 0, 0, 0, { seg: 12 }).sph(0.27, '#f4f6f2', 0, 0.38, 0, { s: [1, 1.1, 1], seg: 14, seg2: 9 }).cyl(0.11, 0.15, 0.2, '#f4f6f2', 0, 0.62, 0, { seg: 12 }).cyl(0.15, 0.11, 0.06, '#f4f6f2', 0, 0.82, 0, { seg: 12 })
      for (const [r, y] of [[0.25, 0.22], [0.278, 0.4], [0.155, 0.64], [0.15, 0.86]] as const) k.tor(r, 0.014, '#2f5fa8', 0, y, 0, { rx: HALF, seg: 16 })
      for (let i = 0; i < 6; i++) k.sph(0.05, '#2f5fa8', Math.cos(i * 1.047) * 0.262, 0.33, Math.sin(i * 1.047) * 0.262, { s: [1, 1.3, 1], seg: 6, seg2: 5 })
      for (let i = 0; i < 5; i++) k.cyl(0.01, 0.014, 0.6, C.bark, Math.cos(i * 1.3) * 0.05, 0.84, Math.sin(i * 1.3) * 0.05, { seg: 4, rz: -Math.cos(i * 1.3) * 0.28, rx: Math.sin(i * 1.3) * 0.28 }).sph(0.06, C.pink, Math.cos(i * 1.3) * 0.22, 1.4, Math.sin(i * 1.3) * 0.22, { seg: 6, seg2: 5 }).sph(0.045, '#f6bccb', Math.cos(i * 1.3) * 0.14, 1.2, Math.sin(i * 1.3) * 0.16, { seg: 6, seg2: 5 })
      return k
    case 'denDung':
      k.cyl(0.2, 0.24, 0.07, C.woodD, 0, 0, 0, { seg: 12 }).cyl(0.03, 0.035, 1.05, '#c9a25a', 0, 0.06, 0, { seg: 7 })
      for (const y of [0.35, 0.65, 0.95]) k.tor(0.035, 0.01, '#8a6a34', 0, y, 0, { rx: HALF, seg: 8 })
      for (const y of [1.08, 1.62]) k.cyl(0.24, 0.24, 0.035, C.woodD, 0, y, 0, { seg: 12 })
      for (let i = 0; i < 6; i++) k.box(0.02, 0.54, 0.02, C.woodD, Math.cos(i * 1.047) * 0.235, 1.09, Math.sin(i * 1.047) * 0.235, { r: 0 })
      return k
    case 'binhPhong':
      // ba cánh gấp nhẹ, khung gỗ, tranh hoa sen
      for (const [x, z, ry] of [[-0.3, 0.02, 0.32], [0, -0.03, 0], [0.3, 0.02, -0.32]] as const) {
        k.box(0.3, 1.36, 0.05, '#7a3d22', x, 0.06, z, { ry, r: 0.012 }).box(0.24, 0.84, 0.062, '#f3e4bd', x, 0.44, z, { ry, r: 0 }).box(0.24, 0.24, 0.062, '#a9542c', x, 0.13, z, { ry, r: 0 }).box(0.06, 0.06, 0.07, C.yellow, x, 0.22, z, { ry, r: 0, rz: Math.PI / 4 })
        for (const f of [1, -1]) k.box(0.014, 0.4, 0.008, C.leafD, x, 0.52, z + f * 0.036, { r: 0 }).sph(0.07, C.pink, x, 0.98, z + f * 0.036, { s: [1, 1.1, 0.25], seg: 7, seg2: 5 }).sph(0.08, C.leaf, x + 0.04, 0.66, z + f * 0.036, { s: [1.1, 0.4, 0.2], seg: 7, seg2: 4 })
        for (const s of [-0.12, 0.12]) k.box(0.035, 0.08, 0.08, '#5d2d18', x + s, 0, z, { r: 0 })
      }
      return k.hip(0.32, 0.09, 0.09, C.yellow, 0, 1.42, -0.03)
    case 'daiPhun':
      k.cyl(0.46, 0.42, 0.2, '#b9bfc2', 0, 0, 0, { seg: 16 }).tor(0.44, 0.035, '#dfe3e2', 0, 0.21, 0, { rx: HALF, seg: 18 }).cyl(0.41, 0.41, 0.02, '#7cc8dc', 0, 0.185, 0, { seg: 16 })
      k.cyl(0.06, 0.1, 0.42, '#cfd4d4', 0, 0.18, 0, { seg: 9 }).cyl(0.27, 0.12, 0.1, '#b9bfc2', 0, 0.56, 0, { seg: 14 }).cyl(0.24, 0.24, 0.02, '#8fd6e6', 0, 0.65, 0, { seg: 14 })
      k.cyl(0.04, 0.06, 0.24, '#cfd4d4', 0, 0.64, 0, { seg: 8 }).cyl(0.14, 0.07, 0.07, '#b9bfc2', 0, 0.86, 0, { seg: 12 }).sph(0.08, C.yellow, 0, 0.99, 0, { seg: 8, seg2: 6 })
      for (let i = 0; i < 8; i++) k.cyl(0.014, 0.022, 0.42, '#d8f3f8', Math.cos(i * 0.785) * 0.3, 0.22, Math.sin(i * 0.785) * 0.3, { seg: 5, rz: Math.cos(i * 0.785) * 0.16, rx: -Math.sin(i * 0.785) * 0.16 })
      for (let i = 0; i < 3; i++) k.sph(0.06, C.leaf, Math.cos(i * 2.1 + 0.5) * 0.34, 0.21, Math.sin(i * 2.1 + 0.5) * 0.34, { s: [1, 0.2, 1], seg: 7, seg2: 4 }).sph(0.035, C.pink, Math.cos(i * 2.1 + 0.5) * 0.34, 0.24, Math.sin(i * 2.1 + 0.5) * 0.34, { seg: 6, seg2: 4 })
      return k
    case 'beCa':
      k.box(0.86, 0.42, 0.62, C.woodD, 0, 0, 0).box(0.76, 0.3, 0.02, C.wood, 0, 0.06, 0.31, { r: 0 })
      k.box(0.8, 0.5, 0.54, '#8fd0de', 0, 0.44, 0, { r: 0.02 }).box(0.82, 0.05, 0.56, '#e9d9b0', 0, 0.42, 0, { r: 0 }).box(0.86, 0.06, 0.6, C.dark, 0, 0.93, 0, { r: 0.015 })
      for (const [x, y, c] of [[-0.2, 0.62, '#f08a2e'], [0.14, 0.74, C.red], [0.22, 0.56, '#ffffff'], [-0.05, 0.82, '#f08a2e']] as const)
        for (const z of [-0.28, 0.28]) k.sph(0.065, c, x, y, z, { s: [1.3, 0.8, 0.35], seg: 7, seg2: 5 }).box(0.06, 0.08, 0.015, c, x - 0.1, y - 0.04, z, { r: 0, rz: 0.4 })
      for (const x of [-0.3, 0.32]) for (const z of [-0.275, 0.275]) k.box(0.035, 0.24, 0.012, C.leafD, x, 0.47, z, { r: 0 }).box(0.03, 0.17, 0.012, C.leaf, x + 0.05, 0.47, z, { r: 0 })
      return k
    case 'honNonBo':
      k.cyl(0.42, 0.36, 0.2, '#8c949b', 0, 0, 0, { seg: 14 }).cyl(0.37, 0.37, 0.02, '#7cc4d4', 0, 0.19, 0, { seg: 14 })
      k.ico(0.24, '#8a8f86', -0.06, 0.34, -0.03, { s: [0.9, 1.5, 0.8], seg: 0 }).ico(0.18, '#a1a698', 0.14, 0.28, 0.05, { s: [0.8, 1.5, 0.8], seg: 0 }).ico(0.13, '#747a70', -0.22, 0.24, 0.1, { seg: 0 })
      k.box(0.06, 0.38, 0.03, '#d8f1f6', 0.05, 0.2, 0.15, { r: 0.01, rx: -0.12 })
      k.ico(0.09, C.leafD, -0.08, 0.7, -0.03).ico(0.07, C.leaf, 0.17, 0.53, 0.05).ico(0.06, C.leafD, -0.22, 0.38, 0.1)
      k.box(0.07, 0.07, 0.07, C.red, -0.17, 0.52, 0.12, { r: 0 }).hip(0.14, 0.05, 0.14, C.yellow, -0.17, 0.59, 0.12)
      return k
    case 'suTuDa':
      for (const x of [-0.24, 0.24]) {
        const c = '#b3b5ac'
        k.box(0.36, 0.26, 0.44, '#8f938a', x, 0, 0, { r: 0.02 }).box(0.4, 0.05, 0.48, '#c9cbc0', x, 0.24, 0, { r: 0.01 })
        k.sph(0.15, c, x, 0.44, -0.04, { s: [0.9, 1.1, 1.2] }).sph(0.14, c, x, 0.68, 0.08).tor(0.12, 0.05, '#9da096', x, 0.68, 0.04, { seg: 9 })
        for (const s of [-1, 1]) k.box(0.06, 0.2, 0.07, c, x + s * 0.07, 0.28, 0.12, { r: 0.02 }).sph(0.018, C.dark, x + s * 0.05, 0.72, 0.205, { seg: 5, seg2: 4 }).sph(0.035, c, x + s * 0.1, 0.8, 0.05, { seg: 6, seg2: 4 })
        k.box(0.1, 0.05, 0.05, '#cfd1c6', x, 0.62, 0.2, { r: 0.015 }).sph(0.05, C.red, x, 0.34, 0.2, { seg: 7, seg2: 5 })
      }
      return k
  }
  return pot()
}
const lampShade = () => new Kit().cyl(0.21, 0.21, 0.5, '#ffd98e', 0, 1.115, 0, { seg: 12 })

// ---------- đồ treo tường: gốc ở chân tường, giữa ô, mặt trước về +z ----------

function wallDecor(id: string): Kit {
  const k = new Kit()
  const Y = 1.65
  const frame = (w: number, h: number, c: string) => k.box(w, h, 0.06, c, 0, Y - h / 2, 0.03, { r: 0.015 })
  switch (id) {
    case 'tranhLang':
      frame(0.84, 0.62, C.woodD)
      k.box(0.74, 0.52, 0.02, '#cfe6ea', 0, Y - 0.26, 0.055, { r: 0 }).box(0.74, 0.22, 0.02, '#9cc275', 0, Y - 0.26, 0.06, { r: 0 }).box(0.74, 0.07, 0.02, '#e8cf6a', 0, Y - 0.26, 0.065, { r: 0 })
      k.box(0.16, 0.1, 0.02, '#f3e2bd', -0.16, Y - 0.07, 0.068, { r: 0 }).box(0.22, 0.05, 0.025, '#b5673f', -0.16, Y + 0.03, 0.068, { r: 0 }).cyl(0.045, 0.045, 0.015, '#f2a14a', 0.22, Y + 0.14, 0.065, { rx: HALF, seg: 10 }).sph(0.06, C.leafD, 0.14, Y + 0.02, 0.06, { s: [1, 1.2, 0.3], seg: 7, seg2: 5 }).box(0.02, 0.1, 0.015, C.bark, 0.14, Y - 0.1, 0.068, { r: 0 })
      return k
    case 'lichTreo':
      k.box(0.44, 0.6, 0.03, '#ffffff', 0, Y - 0.3, 0.02, { r: 0 }).box(0.46, 0.14, 0.05, C.red, 0, Y + 0.18, 0.025, { r: 0.01 })
      k.box(0.2, 0.2, 0.012, C.red, 0, Y - 0.08, 0.04, { r: 0 }).box(0.1, 0.11, 0.014, '#ffffff', 0, Y - 0.035, 0.042, { r: 0 })
      for (let i = 0; i < 8; i++) k.box(0.05, 0.035, 0.01, i === 3 ? C.red : '#cdbfa6', -0.135 + (i % 4) * 0.09, Y - 0.17 - Math.floor(i / 4) * 0.06, 0.038, { r: 0 })
      return k
    case 'dongHo':
      k.box(0.4, 0.86, 0.14, '#7a4526', 0, Y - 0.44, 0.07).roof(0.5, 0.14, 0.2, '#7a4526', 0, Y + 0.42, 0.07).cyl(0.15, 0.15, 0.02, C.cream, 0, Y + 0.2, 0.145, { rx: HALF, seg: 14 }).tor(0.15, 0.015, C.yellow, 0, Y + 0.21, 0.155, { seg: 14 })
      k.box(0.014, 0.1, 0.01, C.dark, 0, Y + 0.21, 0.165, { r: 0 }).box(0.08, 0.014, 0.01, C.dark, 0.035, Y + 0.2, 0.165, { r: 0 })
      k.box(0.26, 0.4, 0.01, '#3a2216', 0, Y - 0.36, 0.142, { r: 0 }).box(0.02, 0.24, 0.01, C.yellow, 0.02, Y - 0.22, 0.15, { r: 0, rz: 0.12 }).cyl(0.055, 0.055, 0.015, '#ffd978', 0.045, Y - 0.24, 0.155, { rx: HALF, seg: 10 })
      return k
    case 'nonLa':
      for (const [x, y, s] of [[-0.18, 0.16, 1], [0.2, 0.02, 0.9], [-0.1, -0.26, 0.8]] as const) k.add(new THREE.ConeGeometry(0.24 * s, 0.16 * s, 14), '#ecd49c', x, Y + y, 0.09 * s, { rx: HALF }).tor(0.236 * s, 0.01, '#c9a662', x, Y + y, 0.02, { seg: 14 }).tor(0.14 * s, 0.007, '#c9a662', x, Y + y, 0.075 * s, { seg: 12 })
      return k
    case 'denLong':
      k.box(0.92, 0.03, 0.03, C.woodD, 0, Y + 0.56, 0.16, { r: 0 })
      for (const x of [-0.42, 0.42]) k.box(0.03, 0.03, 0.18, C.woodD, x, Y + 0.56, 0.08, { r: 0 })
      for (const [x, y] of [[-0.3, 0.12], [0, -0.06], [0.3, 0.12]] as const) k.box(0.008, 0.4 - y, 0.008, C.dark, x, Y + 0.17 + y, 0.16, { r: 0 }).cyl(0.045, 0.045, 0.025, C.dark, x, Y + 0.17 + y, 0.16, { seg: 7 }).cyl(0.045, 0.045, 0.025, C.dark, x, Y - 0.09 + y, 0.16, { seg: 7 }).cyl(0.01, 0.018, 0.12, C.yellow, x, Y - 0.21 + y, 0.16, { seg: 5 })
      return k
    case 'tranhTheu':
      // bốn bức nhỏ: mai, lan, cúc, trúc
      ;([['#f2c53d', '#7a4526'], ['#b06fc0', C.leafD], ['#e8862e', C.leafD], ['#6fa84a', '#4f7d33']] as const).forEach(([flower, stem], i) => {
        const x = -0.345 + i * 0.23
        k.box(0.21, 0.86, 0.05, '#8a4a28', x, Y - 0.43, 0.025, { r: 0.01 }).box(0.17, 0.76, 0.02, '#fbf3dc', x, Y - 0.38, 0.045, { r: 0 }).box(0.17, 0.08, 0.022, '#c23b2e', x, Y - 0.38, 0.046, { r: 0 }).box(0.016, 0.48, 0.012, stem, x + 0.01, Y - 0.27, 0.056, { r: 0, rz: i % 2 ? 0.12 : -0.12 })
        for (let j = 0; j < 4; j++) k.sph(0.036, flower, x + (j % 2 ? 0.035 : -0.03), Y - 0.14 + j * 0.11, 0.06, { s: [1, i === 3 ? 0.5 : 1, 0.3], seg: 6, seg2: 4 })
      })
      return k
    case 'phuDieu':
      k.cyl(0.46, 0.46, 0.05, '#8c5a22', 0, Y - 0.025, 0.03, { rx: HALF, seg: 26 })
      for (const [r, t, c] of [[0.44, 0.022, '#d9a441'], [0.34, 0.014, '#d9a441'], [0.24, 0.014, '#e6bb5e'], [0.14, 0.012, '#e6bb5e']] as const) k.tor(r, t, c, 0, Y, 0.06, { seg: 24 })
      for (let i = 0; i < 14; i++) k.box(0.028, 0.12, 0.014, '#ffd978', Math.sin(i * 0.449) * 0.075, Y + Math.cos(i * 0.449) * 0.075 - 0.06, 0.062, { r: 0, rz: -i * 0.449 })
      for (let i = 0; i < 12; i++) k.box(0.075, 0.03, 0.014, '#f0c766', Math.sin(i * 0.5236) * 0.29, Y + Math.cos(i * 0.5236) * 0.29 - 0.015, 0.062, { r: 0, rz: -i * 0.5236 + 0.3 }).sph(0.018, '#ffd978', Math.sin(i * 0.5236 + 0.26) * 0.39, Y + Math.cos(i * 0.5236 + 0.26) * 0.39, 0.062, { seg: 5, seg2: 4 })
      return k.sph(0.05, '#ffe7a3', 0, Y, 0.07, { s: [1, 1, 0.5], seg: 8, seg2: 5 })
    case 'quatGiay': {
      for (let i = 0; i < 9; i++) {
        const a = -1.12 + i * 0.28
        k.box(0.135, 0.44, 0.02, i % 2 ? '#d9432f' : '#e4604a', Math.sin(a) * 0.32, Y - 0.32 + Math.cos(a) * 0.32 - 0.22, 0.03 + (i % 2) * 0.008, { r: 0, rz: -a })
        k.box(0.02, 0.5, 0.015, '#f2c14e', Math.sin(a) * 0.26, Y - 0.32 + Math.cos(a) * 0.26 - 0.25, 0.05, { r: 0, rz: -a })
      }
      k.sph(0.05, '#f2c14e', 0, Y - 0.32, 0.05, { seg: 7, seg2: 5 }).box(0.03, 0.2, 0.02, C.red, 0, Y - 0.54, 0.04, { r: 0 })
      return k
    }
    case 'khungHoa':
      for (const x of [-0.4, 0, 0.4]) k.box(0.03, 0.9, 0.03, C.woodL, x, Y - 0.45, 0.03, { r: 0 })
      for (const y of [-0.4, 0, 0.4]) k.box(0.86, 0.03, 0.03, C.woodL, 0, Y + y, 0.045, { r: 0 })
      for (let i = 0; i < 24; i++) k.sph(0.075, i % 3 === 0 ? C.leafD : i % 3 === 1 ? '#e8508a' : '#f58ab0', -0.38 + ((i * 0.618) % 1) * 0.76, Y + 0.42 - ((i * 0.37) % 1) * 0.7 * ((i * 0.618) % 1 > 0.5 ? 1 : 0.6), 0.08 + (i % 3) * 0.02, { seg: 6, seg2: 4 })
      return k
    case 'tranhSonMai':
      frame(0.94, 0.68, '#e0a92e')
      k.box(0.84, 0.58, 0.02, '#1f1412', 0, Y - 0.29, 0.055, { r: 0 })
      for (const [x, y, s] of [[-0.2, 0.02, 1], [0.12, 0.1, 0.8]] as const) {
        for (let i = 0; i < 5; i++) k.sph(0.07 * s, i % 2 ? '#c93a2a' : '#e0a92e', x + Math.sin((i - 2) * 0.5) * 0.09 * s, Y + y + Math.cos((i - 2) * 0.5) * 0.05 * s, 0.065, { s: [0.6, 1.3, 0.2], rz: -(i - 2) * 0.45, seg: 6, seg2: 4 })
        k.box(0.012, 0.24, 0.01, '#e0a92e', x, Y + y - 0.24, 0.068, { r: 0 })
      }
      k.sph(0.12, '#b98a2a', 0.26, Y - 0.17, 0.063, { s: [1.3, 0.5, 0.15], seg: 8, seg2: 4 }).cyl(0.05, 0.05, 0.01, '#f2d27a', 0.32, Y + 0.18, 0.066, { rx: HALF, seg: 12 })
      return k
  }
  return k
}
const wallLanterns = () => {
  const k = new Kit()
  ;([[-0.3, 0.12, C.red], [0, -0.06, C.yellow], [0.3, 0.12, C.red]] as const).forEach(([x, y, c]) => k.sph(0.125, c, x, 1.7 + y, 0.16, { s: [1, 0.92, 1], seg: 10, seg2: 7 }))
  return k
}

/** Mọi món trong cửa hàng và hai món cố định; `kind` chỉ ảnh hưởng tới quầy */
export function itemModel(id: string, kind: ShopKind = 'chauA'): Model {
  if (id === 'tuLanh') return { body: fridge }
  if (id === 'quay') return { body: () => counter(kind) }
  const g = ITEM[id]?.group
  if (g === 'ban') return { body: () => table(id) }
  if (g === 'bep') return { body: () => stove(id), glow: stoveFire }
  if (g === 'san') return { body: () => floorDecor(id), glow: id === 'denDung' ? lampShade : undefined }
  if (ITEM[id]?.gift) return { body: () => keepsake(ITEM[id]!.look) }
  if (g === 'tuong') return { body: () => wallDecor(id), glow: id === 'denLong' ? wallLanterns : undefined }
  return { body: () => swatch(id) }
}

// ---------- sàn và tường ----------

/** Hai màu nền của một ô gạch, cộng hoa văn riêng từng kiểu */
export function floorTile(k: Kit, style: string, x: number, z: number, i: number, j: number) {
  const [a, b] = (ITEM[style]?.look ?? '#D8CDBB,#CFC3AF').split(',') as [string, string]
  const odd = (i + j) % 2
  const top = (w: number, d: number, c: string, dx = 0, dz = 0, y = 0, ry = 0) => k.add(new THREE.PlaneGeometry(w, d).rotateX(-HALF), c, x + dx, y, z + dz, { ry })
  if (style === 'sanGo') {
    for (let n = 0; n < 4; n++) top(1, 0.242, mix(n % 2 ? a : b, '#f0d2a0', 0.25 + ((i * 7 + n * 3 + j * 5) % 4) * 0.06), 0, -0.375 + n * 0.25)
    top(0.012, 0.25, mix(b, C.dark, 0.35), ((i * 3 + j) % 4) * 0.2 - 0.3, -0.375 + (j % 4) * 0.25, 0.002)
  } else if (style === 'sanGachBong') {
    top(0.985, 0.985, a)
    top(0.5, 0.5, b, 0, 0, 0.002, Math.PI / 4)
    top(0.26, 0.26, a, 0, 0, 0.004)
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) top(0.17, 0.17, b, u * 0.4, v * 0.4, 0.002)
  } else if (style === 'sanGachTau') for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) top(0.48, 0.48, mix((u + v) / 2 + odd === 0 ? a : b, '#ffffff', 0.12 + ((i * 5 + j * 3 + u) & 3) * 0.02), u * 0.25, v * 0.25)
  else if (style === 'sanCamThach') {
    top(0.99, 0.99, odd ? a : b)
    top(0.7, 0.02, '#c4b9a8', 0.05, ((i * 5 + j * 3) % 5) * 0.12 - 0.24, 0.002, ((i * 3 + j) % 5) * 0.4)
    top(0.3, 0.012, '#d0a64a', -0.1, ((i + j * 2) % 5) * 0.1 - 0.2, 0.002, ((i + j * 3) % 4) * 0.5)
  } else if (style === 'sanCaRo') top(0.99, 0.99, odd ? a : mix(b, '#ffffff', 0.12))
  else top(0.985, 0.985, mix(odd ? a : b, '#ffffff', 0.12))
}
export const WALL_H = 2.7
/** Phủ mặt tường theo kiểu: đoạn từ a tới b dọc trục x, mặt nhìn về +z */
export function wallFace(k: Kit, style: string, a: number, b: number, y: number, h: number) {
  const [base, trim] = (ITEM[style]?.look ?? '#F6E3BC,#C9992E').split(',') as [string, string]
  const [w, x] = [b - a, (a + b) / 2]
  k.box(w, h, 0.2, mix(base, '#ffffff', 0.12), x, y, -0.1, { r: 0 })
  if (style === 'tuongTre') {
    const n = Math.max(1, Math.round(w / 0.2))
    for (let i = 0; i < n; i++) k.box((w / n) * 0.86, h, 0.05, i % 3 ? base : mix(base, trim, 0.25), a + (w / n) * (i + 0.5), y, 0.02, { r: 0 })
    if (h > 1) for (const t of [0.5, 1.9]) k.box(w, 0.06, 0.03, trim, x, y + t, 0.055, { r: 0 })
  } else if (style === 'tuongGach') {
    for (let r = 0; r * 0.16 < h - 0.1; r++) for (let c = 0; c * 0.42 < w - 0.3; c++) if ((r * 7 + c * 5 + Math.round(a * 3)) % 3 !== 0) k.box(0.36, 0.12, 0.02, (r + c) % 2 ? mix(base, trim, 0.3) : mix(base, '#ffffff', 0.18), a + 0.2 + c * 0.42 + (r % 2 ? 0.1 : 0), y + 0.03 + r * 0.16, 0.005, { r: 0 })
  } else if (style === 'tuongHoa') {
    for (let r = 0; r < Math.floor(h / 0.5); r++) for (let c = 0; c < Math.floor(w / 0.6); c++) {
      const [px, py] = [a + 0.3 + c * 0.6 + (r % 2 ? 0.15 : -0.1), y + 0.35 + r * 0.5]
      for (const s of [-1, 0, 1]) k.sph(0.06, s ? '#e58fa6' : '#d0567e', px + s * 0.05, py, 0.005, { s: [0.55, 1.2, 0.12], rz: -s * 0.55, seg: 5, seg2: 3 })
    }
  }
  if (y === 0 && style !== 'tuongTre' && style !== 'tuongGach') k.box(w, 0.86, 0.02, mix(base, trim, 0.32), x, 0.12, 0.005, { r: 0 }).box(w, 0.05, 0.04, trim, x, 0.98, 0.012, { r: 0 })
  if (y === 0) k.box(w, 0.13, 0.05, mix(trim, C.dark, 0.2), x, 0, 0.02, { r: 0 })
}
export const windowKit = (k: Kit, x: number, stripe: string) => {
  for (const s of [-1, 1]) k.box(0.09, 1.0, 0.32, C.woodD, x + s * 0.575, 1.18, -0.1, { r: 0 }).box(1.24, 0.09, 0.32, C.woodD, x, s < 0 ? 1.17 : 2.09, -0.1, { r: 0 })
  k.box(1.4, 0.07, 0.44, C.wood, x, 1.12, -0.06, { r: 0.02 })
  k.box(0.05, 0.84, 0.33, C.woodD, x, 1.26, -0.1, { r: 0 }).box(1.08, 0.05, 0.33, C.woodD, x, 1.66, -0.1, { r: 0 })
  for (let i = 0; i < 6; i++) k.box(0.225, 0.035, 0.42, i % 2 ? C.cream : stripe, x - 0.5625 + i * 0.225, 2.28, 0.18, { r: 0, rx: 0.55 }).box(0.225, 0.09, 0.025, i % 2 ? C.cream : stripe, x - 0.5625 + i * 0.225, 2.1, 0.36, { r: 0 })
}
/** Miếng mẫu lát sàn hoặc kiểu tường, dùng trong ảnh cửa hàng */
function swatch(id: string): Kit {
  const k = new Kit()
  if (ITEM[id]?.group === 'latSan') {
    k.box(2.1, 0.14, 2.1, C.slab, 0, -0.145, 0)
    for (const i of [0, 1]) for (const j of [0, 1]) floorTile(k, id, i - 0.5, j - 0.5, i, j)
  } else {
    wallFace(k, id, -0.9, 0.9, 0, 1.7)
    k.box(1.9, 0.12, 0.3, C.cap, 0, 1.7, -0.1)
  }
  return k
}

/** Cầu thang ở góc trong bên phải, chiếm hai ô: còn tầng trên thì bậc đi lên, tầng trên cùng thì là lỗ thang có lan can */
export function stairs(k: Kit, x: number, z: number, more: boolean, rail: string) {
  if (more) {
    for (let i = 0; i < 8; i++) k.box(0.9, 0.22 * (i + 1), 0.25, i % 2 ? '#b98452' : '#a8754a', x, 0, z + 0.87 - i * 0.25, { r: 0 })
    for (let i = 0; i < 3; i++) k.box(0.05, 0.6, 0.05, rail, x - 0.42, 0.3 + i * 0.66, z + 0.8 - i * 0.75, { r: 0 })
    k.box(0.06, 0.06, 2.3, rail, x - 0.42, 1.55, z + 0.05, { rx: 0.72, r: 0 })
  } else {
    k.box(0.92, 0.015, 1.9, '#3d2c22', x, 0, z, { r: 0 })
    for (let i = 0; i < 4; i++) k.box(0.84, 0.02, 0.2, mix('#a8754a', '#3d2c22', i * 0.22), x, 0.012, z + 0.8 - i * 0.3, { r: 0 })
    k.box(0.05, 0.05, 1.95, rail, x - 0.47, 0.72, z, { r: 0 }).box(0.94, 0.05, 0.05, rail, x, 0.72, z - 0.95, { r: 0 })
    for (let i = 0; i < 5; i++) k.box(0.04, 0.72, 0.04, rail, x - 0.47, 0, z - 0.93 + i * 0.465, { r: 0 })
  }
}

// ---------- ngoài phố ----------

export function tree(seed = 0): Kit {
  const k = new Kit()
  k.cyl(0.09, 0.14, 1.0, C.bark, 0, 0, 0, { seg: 7 })
  const cols = [C.leaf, C.leafL, C.leafD, C.leaf, C.leafL]
  ;([[0, 1.45, 0, 0.56], [0.34, 1.25, 0.12, 0.38], [-0.32, 1.28, -0.12, 0.4], [0.05, 1.82, 0.08, 0.4], [-0.1, 1.3, 0.36, 0.35]] as const).forEach(([x, y, z, r], i) => k.ico(r, cols[(i + seed) % 5]!, x, y, z))
  for (let i = 0; i < 9; i++) k.sph(0.045, seed % 2 ? C.pink : '#f1a07a', Math.cos(i * 2.4) * 0.5, 1.2 + (i % 4) * 0.2, Math.sin(i * 2.4) * 0.5, { seg: 5, seg2: 4 })
  return k
}
export function motorbike(color: string): Kit {
  const k = new Kit()
  for (const z of [-0.44, 0.44]) k.tor(0.17, 0.05, '#3a3634', 0, 0.21, z, { ry: HALF, seg: 12 }).cyl(0.09, 0.09, 0.06, C.steel, 0, 0.18, z, { rz: HALF, seg: 8 })
  k.box(0.2, 0.2, 0.5, color, 0, 0.34, -0.26, { r: 0.08 }).box(0.17, 0.09, 0.4, color, 0, 0.26, 0.08).box(0.2, 0.09, 0.5, '#4a3a33', 0, 0.53, -0.24)
  k.box(0.26, 0.44, 0.07, color, 0, 0.28, 0.3, { rx: -0.22 }).box(0.1, 0.24, 0.1, color, 0, 0.66, 0.26, { rx: -0.2 })
  k.box(0.46, 0.04, 0.04, '#3a3634', 0, 0.86, 0.22, { r: 0 }).sph(0.075, '#fff1b8', 0, 0.76, 0.34, { seg: 7, seg2: 5 }).box(0.12, 0.05, 0.05, C.red, 0, 0.46, -0.53, { r: 0 })
  return k
}
export function bicycle(color: string): Kit {
  const k = new Kit()
  for (const z of [-0.42, 0.42]) k.tor(0.22, 0.022, '#3a3634', 0, 0.24, z, { ry: HALF, seg: 14 })
  k.box(0.035, 0.035, 0.5, color, 0, 0.5, 0.04, { r: 0, rx: 0.12 }).box(0.035, 0.4, 0.035, color, 0, 0.24, -0.12, { r: 0, rx: -0.3 }).box(0.035, 0.42, 0.035, color, 0, 0.24, 0.34, { r: 0, rx: 0.3 }).box(0.035, 0.035, 0.46, color, 0, 0.3, 0.1, { r: 0, rx: -0.4 }).box(0.035, 0.035, 0.34, color, 0, 0.24, -0.26, { r: 0 })
  k.box(0.1, 0.05, 0.2, '#4a3a33', 0, 0.62, -0.18, { r: 0.02 }).box(0.36, 0.03, 0.03, '#3a3634', 0, 0.7, 0.28, { r: 0 }).box(0.2, 0.16, 0.16, C.woodL, 0, 0.5, 0.42, { r: 0.02 })
  return k
}
export function pole(): Kit {
  const k = new Kit()
  k.cyl(0.07, 0.1, 4.2, '#b9b0a0', 0, 0, 0, { seg: 8 })
  for (const y of [3.6, 3.95]) k.box(1.0, 0.07, 0.07, C.bark, 0, y, 0, { r: 0 })
  for (const y of [3.67, 4.02]) for (const x of [-0.42, -0.2, 0.2, 0.42]) k.cyl(0.03, 0.04, 0.09, C.mint, x, y, 0, { seg: 5 })
  k.cyl(0.16, 0.16, 0.42, C.steelD, 0.2, 3.0, 0, { seg: 9 })
  return k
}
/** Dây điện võng giữa hai điểm */
export function wire(k: Kit, a: [number, number, number], b: [number, number, number], sag: number) {
  const n = 10
  const p = (t: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t)
  for (let i = 0; i < n; i++) {
    const [u, v] = [p(i / n), p((i + 1) / n)]
    const len = u.distanceTo(v)
    const g = new THREE.CylinderGeometry(0.014, 0.014, len, 4, 1, true)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().sub(u).normalize()))
    k.add(g, '#5a4b41', (u.x + v.x) / 2, (u.y + v.y) / 2, (u.z + v.z) / 2)
  }
}
/** Xe đẩy hàng rong có ô che */
export function cart(): Kit {
  const k = new Kit()
  k.box(1.1, 0.5, 0.6, '#5fa5cf', 0, 0.28, 0, { r: 0.04 }).box(1.2, 0.05, 0.7, C.woodL, 0, 0.78, 0).box(0.9, 0.24, 0.02, C.cream, 0, 0.42, 0.305, { r: 0 })
  for (const x of [-0.36, 0.36]) for (const z of [-0.3, 0.3]) k.tor(0.13, 0.035, '#3a3634', x, 0.16, z, { seg: 10 })
  k.cyl(0.025, 0.025, 1.3, C.woodD, 0.3, 0.8, -0.1, { seg: 6 })
  for (let i = 0; i < 8; i++) k.add(new THREE.ConeGeometry(0.85, 0.34, 1, 1, false, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? C.cream : C.red, 0.3, 2.2, -0.1)
  for (let i = 0; i < 6; i++) k.box(0.2, 0.08, 0.1, '#e0a458', -0.4 + (i % 3) * 0.2, 0.83 + Math.floor(i / 3) * 0.07, 0.12, { r: 0.03 })
  k.cyl(0.13, 0.11, 0.18, C.steel, 0.32, 0.83, 0.12, { seg: 10 }).cyl(0.11, 0.11, 0.02, '#c96b3f', 0.32, 1.0, 0.12, { seg: 10 })
  return k
}
export function streetLamp(): Kit {
  const k = new Kit()
  k.cyl(0.05, 0.08, 2.5, '#4f6a62', 0, 0, 0, { seg: 7 }).cyl(0.14, 0.16, 0.12, '#4f6a62', 0, 0, 0, { seg: 9 }).box(0.6, 0.05, 0.05, '#4f6a62', 0.25, 2.46, 0, { r: 0 }).cyl(0.06, 0.15, 0.1, '#4f6a62', 0.5, 2.36, 0, { seg: 8 })
  return k
}
export const streetLampGlow = () => new Kit().sph(0.11, '#ffe2a0', 0.5, 2.34, 0, { seg: 8, seg2: 6 })
export function hedge(w: number): Kit {
  const k = new Kit()
  k.box(w, 0.18, 0.4, C.curb, 0, 0, 0, { r: 0.02 })
  const n = Math.round(w / 0.36)
  for (let i = 0; i < n; i++) k.ico(0.23, i % 2 ? C.leaf : C.leafD, -w / 2 + (w / n) * (i + 0.5), 0.32, 0, { s: [1, 0.9, 0.85] })
  return k
}
export function rice(w: number, d: number): Kit {
  const k = new Kit()
  k.box(w, 0.06, d, '#a5c5b0', 0, 0, 0, { r: 0 }).box(w + 0.16, 0.08, 0.1, '#b08d5e', 0, 0, d / 2, { r: 0 }).box(w + 0.16, 0.08, 0.1, '#b08d5e', 0, 0, -d / 2, { r: 0 })
  for (let i = 0; i < Math.round(w / 0.3); i++) for (let j = 0; j < Math.round(d / 0.3); j++) k.cyl(0, 0.06, 0.2, (i + j) % 3 ? '#9dc25c' : '#c5c95e', -w / 2 + 0.15 + i * 0.3, 0.05, -d / 2 + 0.15 + j * 0.3, { seg: 4 })
  return k
}
export const lanternCap = () => new Kit().cyl(0.005, 0.005, 0.2, C.dark, 0, -0.2, 0, { seg: 4 }).cyl(0.06, 0.06, 0.03, C.dark, 0, -0.2, 0, { seg: 7 }).cyl(0.06, 0.06, 0.03, C.dark, 0, -0.5, 0, { seg: 7 }).cyl(0.012, 0.02, 0.16, C.yellow, 0, -0.66, 0, { seg: 5 })
export const lanternBall = (c: string) => new Kit().sph(0.17, c, 0, -0.34, 0, { s: [1, 0.86, 1], seg: 10, seg2: 7 })
export const coin = () => new Kit().cyl(0.13, 0.13, 0.04, '#f6b92e', 0, -0.02, 0, { seg: 14 }).cyl(0.085, 0.085, 0.05, '#ffd96b', 0, -0.025, 0, { seg: 12 })

// ---------- bảng chữ ----------

const TITLE = "'Baloo 2', sans-serif"
/** Huy hiệu Sao Bếp Vàng: đồng vàng có mũ đầu bếp */
export function medal(g: CanvasRenderingContext2D, x: number, y: number, r: number, on: boolean) {
  g.lineWidth = r * 0.16
  g.strokeStyle = on ? '#fff0c9' : '#8a6a50'
  g.fillStyle = on ? '#e0a100' : '#5e4336'
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fill()
  g.stroke()
  if (!on) return
  g.fillStyle = '#ffffff'
  g.beginPath()
  for (const [a, b, c] of [[-0.33, -0.17, 0.3], [0.33, -0.17, 0.3], [0, -0.33, 0.33]] as const) {
    g.moveTo(x + (a + c) * r, y + b * r)
    g.arc(x + a * r, y + b * r, c * r, 0, 7)
  }
  g.rect(x - 0.4 * r, y - 0.1 * r, 0.8 * r, 0.57 * r)
  g.fill()
}
export const boardTexture = (welcome: string, stars: number, recognized: boolean, reputation: number) =>
  canvasTexture(672, 448, (c, w) => {
    c.fillStyle = '#2f5146'
    c.fillRect(0, 0, w, 448)
    c.strokeStyle = '#e9c98a'
    c.lineWidth = 6
    c.strokeRect(16, 16, w - 32, 416)
    c.fillStyle = '#fff6e5'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `700 62px ${TITLE}`
    const lines = ['']
    for (const word of welcome.split(' ')) {
      const t = `${lines[lines.length - 1]} ${word}`.trim()
      if (c.measureText(t).width > w - 80 && lines[0]) lines.push(word)
      else lines[lines.length - 1] = t
    }
    lines.slice(0, 2).forEach((t, i) => c.fillText(t, w / 2, (lines.length > 1 ? 82 : 112) + i * 70, w - 60))
    c.font = `600 44px ${TITLE}`
    if (stars || recognized) {
      c.fillStyle = '#ffe08a'
      c.fillText(stars ? `${stars} Sao Bếp Vàng` : 'Đã được công nhận', w / 2, 244)
      for (let i = 0; i < 10; i++) medal(c, 132 + (i % 5) * 102, 312 + Math.floor(i / 5) * 76, 32, i < stars)
    } else {
      c.fillStyle = '#e9d9b8'
      c.fillText(`Danh tiếng ${reputation.toFixed(1).replace('.', ',')} trên 5`, w / 2, 300)
    }
  })
