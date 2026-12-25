/** Công trình của thành phố thu nhỏ. Một lô rộng 2,4 đơn vị; mặt trước nhìn về +z, giữa lô ở gốc tọa độ. */
import * as THREE from 'three'
import type { BuildingType, ProjectType, ShopKind, Zone } from '../../shared/types.ts'
import { facadeOnHouse, facadeStyle, signStyle } from './decor.ts'
import { Kit } from './kit.ts'
import { C, KIND_COLORS, mix } from './props.ts'

export interface House {
  body: () => Kit
  /** biển hiệu, đèn: sáng đúng màu của mình */
  glow?: () => Kit
  /** cửa sổ: ban ngày xanh kính, tối lên đèn vàng */
  win?: () => Kit
  /** chiều cao để biết khi nào che khuất lô khác */
  h: number
}
const K = () => new Kit()
const FLATBOX = { r: 0 }
const GLASS = '#a9cdd8'
const HALF = Math.PI / 2
const wood = '#a9703f'
const roofs = ['#c8583f', '#b5533c', '#d07a4a', '#8f5f4a']
const walls = ['#f3d9a4', '#f1c9b0', '#cfe0cf', '#cfdcea', '#f6e6c4', '#ecc7c9', '#e8d3ef']

function bush(k: Kit, x: number, z: number, s = 1, c: string = C.leaf) {
  k.cyl(0.03 * s, 0.045 * s, 0.3 * s, C.bark, x, 0, z, { seg: 5 })
  k.ico(0.23 * s, c, x, 0.44 * s, z, { seg: 1, s: [1, 0.95, 1] }).ico(0.15 * s, mix(c, '#ffffff', 0.16), x + 0.1 * s, 0.62 * s, z + 0.05 * s, { seg: 0 })
  return k
}
/** Cây tròn dùng khắp phố */
export const cityTree = (v: number) => {
  const k = K()
  const c = [C.leaf, C.leafD, C.leafL, '#e59bb0'][v % 4]!
  bush(k, 0, 0, 1.35, c)
  return k
}
export const palm = () => {
  const k = K().cyl(0.03, 0.05, 0.8, '#b08a5a', 0, 0, 0, { seg: 5 })
  for (let i = 0; i < 6; i++) k.box(0.42, 0.03, 0.1, i % 2 ? C.leaf : C.leafD, Math.cos(i * 1.05) * 0.19, 0.76, -Math.sin(i * 1.05) * 0.19, { r: 0, ry: i * 1.05, rz: -0.35 })
  return k
}
/** Đai kính chạy quanh nhà */
const band = (g: Kit, w: number, d: number, y: number, h = 0.16, x = 0, z = 0, c = GLASS) => g.box(w + 0.02, h, d + 0.02, c, x, y, z, FLATBOX)
/** Hàng cửa sổ rời ở mặt trước và sau */
function panes(g: Kit, w: number, d: number, y: number, n: number, x = 0, z = 0, pw = 0.13, ph = 0.18) {
  for (let i = 0; i < n; i++) g.box(pw, ph, d + 0.03, GLASS, x - w / 2 + (w / n) * (i + 0.5), y, z, FLATBOX)
  return g
}
const sidePanes = (g: Kit, w: number, d: number, y: number, n: number, x = 0, z = 0) => {
  for (let i = 0; i < n; i++) g.box(w + 0.03, 0.18, 0.14, GLASS, x, y, z - d / 2 + (d / n) * (i + 0.5), FLATBOX)
  return g
}
const flagPole = (k: Kit, x: number, z: number, h: number) => k.cyl(0.018, 0.025, h, C.steel, x, 0, z, { seg: 5 }).box(0.3, 0.19, 0.02, C.red, x + 0.16, h - 0.22, z, FLATBOX).box(0.07, 0.07, 0.026, C.yellow, x + 0.16, h - 0.16, z, FLATBOX)

// ---------- nhà theo khu ----------

const F = 0.42
/** Dãy nhà ống: hai căn sát vách, cao thấp khác nhau */
function tubeHouse(v: number, rich: number): House {
  const spec = [0, 1].map((i) => ({ x: i ? 0.29 : -0.29, f: Math.min(4, 2 + ((v * 3 + i * 2 + rich) % 3)), c: walls[(v * 2 + i * 3) % walls.length]!, top: (v + i) % 3 }))
  return {
    h: Math.max(...spec.map((s) => s.f)) * F + 0.3,
    body: () => {
      const k = K()
      for (const s of spec) {
        const H = s.f * F
        k.box(0.56, H, 1.8, s.c, s.x, 0, 0, FLATBOX)
        if (s.top === 0) k.roof(1.8, 0.26, 0.64, roofs[(v + 1) % 4]!, s.x, H, 0, { ry: HALF })
        else {
          k.box(0.6, 0.07, 1.84, mix(s.c, '#8a6a50', 0.35), s.x, H, 0, FLATBOX)
          if (s.top === 1) k.cyl(0.1, 0.1, 0.2, C.steel, s.x, H + 0.12, -0.5, { seg: 8 }).box(0.3, 0.03, 0.3, C.leaf, s.x, H + 0.07, 0.4, FLATBOX)
          else k.box(0.4, 0.22, 0.5, mix(s.c, '#ffffff', 0.3), s.x, H + 0.07, -0.4, FLATBOX)
        }
        for (let f = 1; f < s.f; f++) k.box(0.5, 0.045, 0.16, '#efe6d3', s.x, f * F, 0.96, FLATBOX).box(0.5, 0.1, 0.025, mix(s.c, '#5e4030', 0.4), s.x, f * F + 0.03, 1.03, FLATBOX)
        k.box(0.24, 0.28, 0.03, '#7a5238', s.x - 0.1, 0, 0.9, FLATBOX).box(0.52, 0.03, 0.26, ['#d9432f', '#4c8c4a', '#4f8fc9'][(v + (s.x > 0 ? 1 : 0)) % 3]!, s.x, 0.33, 1.0, { r: 0, rx: 0.25 })
      }
      return k
    },
    win: () => {
      const g = K()
      for (const s of spec) for (let f = 1; f < s.f; f++) panes(g, 0.5, 1.8, f * F + 0.13, 2, s.x)
      return g
    },
  }
}
function tower(v: number): House {
  const H = [3.5, 4.3, 3.9, 4.9][v % 4]!
  const c = ['#d9e4ea', '#efe0cc', '#cfd9e8', '#e6d6e2'][v % 4]!
  const neon = ['#ff6f91', '#ffd257', '#6fd6e8', '#b48cff'][v % 4]!
  return {
    h: H + 0.4,
    body: () => {
      const k = K().box(1.24, 0.42, 1.5, mix(c, '#8a7f86', 0.4), 0, 0, 0, FLATBOX)
      if (v % 4 === 1) k.box(1.08, H * 0.5, 1.3, c, 0, 0.42, 0, FLATBOX).box(0.86, H * 0.28, 1.04, c, 0, 0.42 + H * 0.5, 0, FLATBOX).box(0.58, H * 0.16, 0.7, c, 0, 0.42 + H * 0.78, 0, FLATBOX).cyl(0.012, 0.04, 0.5, C.steelD, 0, H * 0.94 + 0.42, 0, { seg: 5 })
      else if (v % 4 === 2) k.cyl(0.56, 0.6, H - 0.42, c, 0, 0.42, 0, { seg: 14 }).cyl(0.3, 0.56, 0.16, mix(c, '#8a7f86', 0.4), 0, H, 0, { seg: 14 })
      else if (v % 4 === 3) k.box(0.52, H - 0.42, 1.2, c, -0.3, 0.42, 0, FLATBOX).box(0.52, H - 1.1, 1.2, mix(c, '#ffffff', 0.35), 0.3, 0.42, 0, FLATBOX).box(0.16, 0.1, 0.4, C.steelD, 0, H * 0.62, 0, FLATBOX)
      else k.box(1.04, H - 0.42, 1.26, c, 0, 0.42, 0, FLATBOX).box(0.5, 0.2, 0.6, mix(c, '#8a7f86', 0.4), 0, H, 0, FLATBOX).cyl(0.012, 0.03, 0.44, C.red, 0.3, H, 0.3, { seg: 5 })
      return k
    },
    win: () => {
      const g = K()
      const n = Math.floor((H - 0.8) / 0.34)
      for (let i = 0; i < n; i++) {
        const y = 0.58 + i * 0.34
        if (v % 4 === 1) y < H * 0.5 + 0.2 ? band(g, 1.08, 1.3, y) : y < H * 0.78 + 0.2 ? band(g, 0.86, 1.04, y) : 0
        else if (v % 4 === 2) g.cyl(0.6, 0.605, 0.16, GLASS, 0, y, 0, { seg: 14 })
        else if (v % 4 === 3) {
          band(g, 0.52, 1.2, y, 0.16, -0.3)
          if (y < H - 1) band(g, 0.52, 1.2, y, 0.16, 0.3)
        } else band(g, 1.04, 1.26, y, 0.2)
      }
      return g.parts.length ? g : g.box(0.1, 0.1, 0.1, GLASS)
    },
    glow: () => K().box(0.2, 0.9, 0.06, neon, 0.44, 0.7, 0.72, FLATBOX).box(1.1, 0.09, 0.04, neon, 0, 0.36, 0.76, FLATBOX),
  }
}
/** Nhà phố thương mại: thấp, biển đèn lớn */
function shopRow(v: number): House {
  const H = 1.15 + (v % 3) * 0.35
  const c = ['#e9ddea', '#dfe7ec', '#f0dfcd'][v % 3]!
  const neon = ['#ff8a5c', '#6fd6e8', '#ffd257'][v % 3]!
  return {
    h: H + 0.3,
    body: () => K().box(1.12, H, 1.9, c, 0, 0, 0, FLATBOX).box(1.18, 0.08, 1.96, mix(c, '#7b6f78', 0.45), 0, H, 0, FLATBOX).box(0.4, 0.16, 0.4, C.steel, 0.2, H + 0.08, -0.4, FLATBOX).box(1.0, 0.3, 0.03, '#6d5a63', 0, 0.02, 0.95, FLATBOX),
    win: () => {
      const g = K()
      for (let y = 0.56; y < H - 0.15; y += 0.36) band(g, 1.12, 1.9, y, 0.18)
      return g
    },
    glow: () => K().box(0.96, 0.13, 0.06, neon, 0, 0.36, 0.97, FLATBOX).box(0.1, 0.62, 0.16, neon, -0.6, 0.5, 0.8, FLATBOX),
  }
}
const mall = (): House => ({
  h: 1.4,
  body: () => K().box(2.2, 0.95, 1.36, '#eadfd2', 0, 0, 0, FLATBOX).box(1.0, 0.3, 1.0, '#d8c6da', -0.3, 0.95, 0, FLATBOX).cyl(0.36, 0.36, 1.2, '#cfe0ea', 0.72, 0, 0.42, { seg: 12 }).box(2.24, 0.06, 1.4, '#c79a86', 0, 0.95, 0, FLATBOX),
  win: () => band(band(K(), 2.2, 1.36, 0.5, 0.26), 1.0, 1.0, 1.05, 0.12, -0.3),
  glow: () => K().box(1.2, 0.18, 0.05, '#ff6f91', -0.35, 0.28, 0.7, FLATBOX).cyl(0.37, 0.37, 0.1, '#ffd257', 0.72, 0.98, 0.42, { seg: 12 }),
})
/** Trụ sở có cột và cờ */
const hall = (v: number): House => ({
  h: 1.5,
  body: () => {
    const k = K().box(2.24, 0.1, 1.44, '#e3ddd0', 0, 0, 0, FLATBOX).box(1.9, 0.86, 0.96, ['#f0e2b8', '#e4e6e2'][v % 2]!, 0, 0.1, -0.1, FLATBOX).roof(0.9, 0.3, 0.6, '#c8583f', 0, 0.96, 0.22, { ry: HALF, s: [0.72, 1, 1.5] }).box(1.96, 0.07, 1.02, '#c8583f', 0, 0.96, -0.1, FLATBOX)
    for (let i = 0; i < 5; i++) k.cyl(0.045, 0.05, 0.78, '#fbf6ea', -0.44 + i * 0.22, 0.12, 0.5, { seg: 7 })
    return flagPole(k, 0.95, 0.6, 1.25)
  },
  win: () => {
    const g = K()
    for (const y of [0.24, 0.62]) {
      panes(g, 0.5, 0.96, y, 2, -0.68, -0.1)
      panes(g, 0.5, 0.96, y, 2, 0.68, -0.1)
    }
    return g
  },
})
const office = (v: number): House => ({
  h: 1.9,
  body: () => K().box(1.1, 1.6, 1.8, ['#dfe6e8', '#ece2cf', '#d6e2dc'][v % 3]!, 0, 0, 0, FLATBOX).box(1.16, 0.08, 1.86, '#a3b0b6', 0, 1.6, 0, FLATBOX).box(0.5, 0.06, 0.3, '#a3b0b6', 0, 0.4, 0.98, FLATBOX).box(0.3, 0.36, 0.03, '#5f7680', 0, 0, 0.91, FLATBOX),
  win: () => {
    const g = K()
    for (const y of [0.52, 0.88, 1.24]) {
      panes(g, 1.0, 1.8, y, 4)
      sidePanes(g, 1.1, 1.7, y, 5)
    }
    return g
  },
})
const plaza = (): House => ({
  h: 1.7,
  body: () => {
    const k = K().box(2.3, 0.05, 1.5, '#e5dccb', 0, 0, 0, FLATBOX).cyl(0.42, 0.46, 0.12, '#cfc4b0', -0.5, 0.05, 0, { seg: 14 }).cyl(0.36, 0.36, 0.03, '#8fcfe0', -0.5, 0.15, 0, { seg: 14 }).cyl(0.05, 0.09, 0.34, '#e9e2d2', -0.5, 0.15, 0, { seg: 7 }).box(0.36, 0.1, 0.36, '#cfc4b0', 0.6, 0.05, 0, FLATBOX)
    for (const [x, z] of [[-1, 0.55], [0.1, 0.55], [1, 0.55], [-1, -0.55], [1, -0.55]] as const) bush(k, x, z, 0.7, C.leafD)
    return flagPole(k, 0.6, 0, 1.7)
  },
})
const villa = (v: number): House => {
  const c = ['#fbf3e2', '#f3dfc8', '#e7ecdf'][v % 3]!
  const r = ['#5f7f9c', '#b5533c', '#6d8a6a'][v % 3]!
  return {
    h: 1.35,
    body: () => {
      const k = K().box(1.26, 0.05, 2.2, '#b9d79d', 0, 0, 0, FLATBOX).box(0.92, 0.5, 1.1, c, 0, 0.05, -0.25, FLATBOX).box(0.62, 0.42, 0.8, c, -0.1, 0.55, -0.3, FLATBOX).hip(0.86, 0.34, 1.04, r, -0.1, 0.96, -0.3).box(0.96, 0.06, 1.14, r, 0, 0.53, -0.25, FLATBOX)
      k.box(0.3, 0.03, 0.8, '#e6dac4', 0.1, 0.05, 0.7, FLATBOX).cyl(0.03, 0.03, 0.46, '#fff', -0.3, 0.05, 0.38, { seg: 6 }).cyl(0.03, 0.03, 0.46, '#fff', 0.3, 0.05, 0.38, { seg: 6 }).box(0.8, 0.05, 0.26, r, 0, 0.5, 0.38, FLATBOX)
      for (const x of [-0.55, 0.55]) k.box(0.1, 0.18, 1.0, C.leafD, x, 0.04, 0.55, { r: 0.03 })
      bush(k, -0.42, 0.85, 0.6, '#e59bb0')
      return k
    },
    win: () => {
      const g = K()
      panes(g, 0.86, 1.1, 0.2, 3, 0, -0.25, 0.17, 0.22)
      panes(g, 0.56, 0.8, 0.66, 2, -0.1, -0.3, 0.17, 0.2)
      sidePanes(g, 0.92, 1.0, 0.2, 3, 0, -0.25)
      return g
    },
  }
}
const pool = (): House => ({
  h: 0.9,
  body: () => {
    const k = K().box(2.3, 0.05, 1.5, '#b9d79d', 0, 0, 0, FLATBOX).box(1.3, 0.05, 0.86, '#f5ead6', -0.1, 0.05, 0, { r: 0.02 }).box(1.08, 0.03, 0.64, '#7fd0e4', -0.1, 0.085, 0, FLATBOX)
    for (const z of [-0.2, 0.2]) k.box(0.34, 0.06, 0.14, C.white, 0.78, 0.05, z, FLATBOX)
    k.cyl(0.015, 0.015, 0.5, wood, 0.95, 0.05, 0, { seg: 5 }).cyl(0.01, 0.28, 0.12, C.red, 0.95, 0.5, 0, { seg: 8 })
    for (const [x, z] of [[-1, -0.55], [-1, 0.55], [0.55, -0.6]] as const) bush(k, x, z, 0.8, C.leafD)
    return k
  },
})
const garden = (): House => ({
  h: 0.8,
  body: () => {
    const k = K().cyl(0.36, 0.4, 0.07, '#e6dac4', 0, 0, 0, { seg: 8 })
    for (let i = 0; i < 6; i++) k.cyl(0.02, 0.02, 0.44, C.white, Math.cos(i * 1.047) * 0.3, 0.05, Math.sin(i * 1.047) * 0.3, { seg: 5 })
    k.cyl(0.02, 0.44, 0.24, '#5f7f9c', 0, 0.48, 0, { seg: 8 })
    for (const [x, z] of [[-0.5, 0.6], [0.5, 0.6], [0.5, -0.6], [-0.5, -0.6]] as const) bush(k, x, z, 0.62, C.leafL)
    return k
  },
})
/** Chùa mái cong hai tầng */
const pagoda = (): House => ({
  h: 1.8,
  body: () => {
    const k = K().box(1.24, 0.1, 1.44, '#d9c9ab', 0, 0, 0, FLATBOX).box(0.78, 0.42, 0.86, '#f1cf8c', 0, 0.1, -0.1, FLATBOX).hip(1.3, 0.34, 1.36, '#b5432f', 0, 0.5, -0.1).box(0.5, 0.3, 0.52, '#f1cf8c', 0, 0.78, -0.1, FLATBOX).hip(0.9, 0.32, 0.94, '#b5432f', 0, 1.06, -0.1).cyl(0.02, 0.06, 0.24, C.yellow, 0, 1.36, -0.1, { seg: 7 })
    for (const x of [-0.3, 0, 0.3]) k.cyl(0.035, 0.035, 0.42, '#a33a2a', x, 0.1, 0.4, { seg: 6 })
    return k.cyl(0.1, 0.08, 0.14, C.steelD, 0, 0.1, 0.62, { seg: 8 })
  },
  glow: () => K().sph(0.05, '#ff8a4c', -0.42, 0.42, 0.5, { seg: 6, seg2: 5 }).sph(0.05, '#ff8a4c', 0.42, 0.42, 0.5, { seg: 6, seg2: 5 }),
})
const market = (v: number): House => ({
  h: 0.7,
  body: () => {
    const k = K().box(2.3, 0.04, 1.5, '#e0cba4', 0, 0, 0, FLATBOX)
    const cs = ['#d9432f', '#f2a922', '#4c8c4a', '#4f8fc9', '#e87a9a']
    for (let i = 0; i < 6; i++) {
      const [x, z] = [-0.76 + (i % 3) * 0.76, i < 3 ? -0.36 : 0.36]
      k.box(0.56, 0.16, 0.36, wood, x, 0.04, z, FLATBOX).box(0.64, 0.035, 0.5, cs[(i + v) % 5]!, x, 0.52, z, { r: 0, rx: 0.12 })
      for (const a of [-0.27, 0.27]) k.box(0.03, 0.5, 0.03, C.bark, x + a, 0.04, z - 0.18, FLATBOX)
      for (const a of [-0.16, 0, 0.16]) k.ico(0.07, cs[(i + v + 2 + (a > 0 ? 1 : 0)) % 5]!, x + a, 0.23, z + 0.04, { seg: 0 })
    }
    return k
  },
})
const tinHouse = (v: number): House => ({
  h: 0.9,
  body: () => {
    const c = ['#d9c7a2', '#cbd8c2', '#e3c6a8'][v % 3]!
    const k = K().box(0.86, 0.42, 1.1, c, 0, 0, -0.3, FLATBOX).roof(1.3, 0.28, 1.06, ['#8fb0bd', '#b9674f', '#9fb7a0'][v % 3]!, 0, 0.42, -0.3, { ry: HALF }).box(0.2, 0.28, 0.03, '#7a5238', 0, 0, 0.26, FLATBOX)
    k.cyl(0.13, 0.13, 0.26, '#b26a45', 0.5, 0, 0.1, { seg: 8 }).box(0.5, 0.04, 0.4, '#a58a5c', -0.05, 0, 0.72, FLATBOX)
    for (let i = 0; i < 6; i++) k.ico(0.07, i % 2 ? C.leaf : C.leafL, -0.24 + (i % 3) * 0.2, 0.08, 0.62 + Math.floor(i / 3) * 0.2, { seg: 0 })
    return k
  },
  win: () => K().box(0.88, 0.14, 0.2, GLASS, 0, 0.16, -0.3, FLATBOX),
})
const field = (v: number): House => ({
  h: 0.3,
  body: () => {
    const k = K().box(2.3, 0.04, 1.5, v % 2 ? '#c9c56a' : '#9cc7a4', 0, 0, 0, FLATBOX).box(2.34, 0.07, 0.07, '#b08d5e', 0, 0, 0, FLATBOX).box(0.07, 0.07, 1.54, '#b08d5e', 0.3, 0, 0, FLATBOX)
    for (let i = 0; i < 11; i++) for (let j = 0; j < 7; j++) if (j !== 3) k.cyl(0, 0.05, 0.13, (i + j) % 3 ? (v % 2 ? '#d8b945' : '#86b552') : '#b7cf62', -1.05 + i * 0.21, 0.03, -0.63 + j * 0.21, { seg: 3 })
    return k
  },
})
const pond = (): House => ({
  h: 0.4,
  body: () => {
    const k = K().cyl(0.74, 0.8, 0.06, '#c5b183', 0, 0, 0, { seg: 12, s: [1.35, 1, 0.85] }).cyl(0.66, 0.66, 0.03, '#7dbccb', 0, 0.045, 0, { seg: 12, s: [1.35, 1, 0.85] })
    for (const [x, z] of [[-0.3, 0.1], [0.2, -0.2], [0.42, 0.18], [-0.05, 0.3]] as const) k.cyl(0.09, 0.09, 0.015, C.leaf, x, 0.075, z, { seg: 7 })
    return k.ico(0.05, '#f0a5bd', 0.22, 0.12, -0.18, { seg: 0 }).box(0.3, 0.05, 0.1, wood, 0.95, 0.04, 0, FLATBOX)
  },
})
const hay = (): House => ({ h: 0.8, body: () => {
  const k = K().cyl(0.05, 0.36, 0.66, '#dcb867', -0.2, 0, 0, { seg: 9 }).cyl(0.03, 0.26, 0.46, '#e4c67c', 0.32, 0, 0.3, { seg: 9 })
  bush(k, 0.25, -0.5, 0.9, C.leafL)
  return k
} })
const dorm = (v: number): House => ({
  h: 1.9,
  body: () => {
    const c = ['#efd9b0', '#cfe0dc', '#f0cdb6'][v % 3]!
    const k = K().box(1.1, 1.6, 1.2, c, 0, 0, 0, FLATBOX).box(1.16, 0.07, 1.26, '#a98467', 0, 1.6, 0, FLATBOX).cyl(0.12, 0.12, 0.2, C.steel, 0.3, 1.67, -0.2, { seg: 8 })
    for (const y of [0.4, 0.8, 1.2]) k.box(1.06, 0.04, 0.16, '#f7efdf', 0, y, 0.68, FLATBOX).box(1.06, 0.09, 0.02, '#9a7a62', 0, y + 0.03, 0.75, FLATBOX)
    return k
  },
  win: () => {
    const g = K()
    for (const y of [0.12, 0.5, 0.9, 1.3]) panes(g, 1.0, 1.2, y, 4, 0, 0, 0.13, 0.2)
    return g
  },
})
const rental = (v: number): House => ({
  h: 1.1,
  body: () => {
    const c = ['#f0d8a8', '#d7e2c8', '#efc8b4'][v % 3]!
    const k = K().box(0.8, 0.74, 1.9, c, -0.15, 0, 0, FLATBOX).box(0.86, 0.05, 1.96, '#8fb0bd', -0.15, 0.76, 0, { r: 0, rz: 0.08 }).box(0.2, 0.04, 1.9, '#efe6d3', 0.34, 0.37, 0, FLATBOX)
    for (let i = 0; i < 4; i++) k.box(0.03, 0.26, 0.16, '#7a5238', 0.26, 0.02, -0.7 + i * 0.46, FLATBOX).box(0.03, 0.26, 0.16, '#7a5238', 0.26, 0.41, -0.7 + i * 0.46, FLATBOX)
    return k
  },
  win: () => sidePanes(K(), 0.8, 1.7, 0.46, 4, -0.15),
})
const school = (): House => ({
  h: 1.4,
  body: () => {
    const k = K().box(2.26, 0.05, 1.46, '#e3d2a8', 0, 0, 0, FLATBOX).box(2.0, 0.78, 0.62, '#f6d98a', 0, 0.05, -0.36, FLATBOX).roof(2.1, 0.26, 0.76, '#c8583f', 0, 0.83, -0.36).box(0.44, 0.98, 0.7, '#fbe7b4', 0, 0.05, -0.34, FLATBOX)
    bush(k, -0.95, 0.5, 0.75)
    bush(k, 0.95, 0.5, 0.75)
    return flagPole(k, 0, 0.4, 1.1)
  },
  win: () => {
    const g = K()
    for (const y of [0.16, 0.52]) for (const x of [-0.6, 0.6]) panes(g, 0.72, 0.62, y, 4, x, -0.36, 0.11, 0.18)
    return g.cyl(0.11, 0.11, 0.03, '#fff6e5', 0, 0.8, 0.02, { seg: 12, rx: HALF })
  },
})
const factory = (v: number): House => ({
  h: 1.6,
  body: () => {
    const k = K().box(1.8, 0.6, 1.3, '#c9b7a4', -0.2, 0, 0, FLATBOX)
    for (let i = 0; i < 4; i++) k.box(0.46, 0.05, 1.32, '#a5644c', -0.85 + i * 0.45, 0.66, 0, { r: 0, rz: 0.42 })
    k.cyl(0.09, 0.13, 1.35, '#b5533c', 0.92, 0, -0.3, { seg: 9 }).cyl(0.1, 0.1, 0.12, C.white, 0.92, 1.1, -0.3, { seg: 9 }).box(0.4, 0.36, 0.03, '#7d8f96', -0.5, 0, 0.65, FLATBOX)
    return v % 2 ? k.cyl(0.18, 0.18, 0.5, C.steel, 0.92, 0, 0.35, { seg: 10 }) : k.box(0.3, 0.26, 0.5, '#d08a4c', 0.92, 0, 0.35, FLATBOX)
  },
  win: () => panes(K(), 1.6, 1.3, 0.34, 6, -0.2),
})
const pitch = (): House => ({
  h: 0.4,
  body: () => {
    const k = K().box(2.2, 0.05, 1.36, '#86b870', 0, 0, 0, FLATBOX).box(0.03, 0.01, 1.3, C.white, 0, 0.05, 0, FLATBOX).tor(0.2, 0.012, C.white, 0, 0.055, 0, { rx: HALF, seg: 14 })
    for (const x of [-1, 1]) k.box(0.03, 0.24, 0.03, C.white, x, 0.05, -0.2, FLATBOX).box(0.03, 0.24, 0.03, C.white, x, 0.05, 0.2, FLATBOX).box(0.03, 0.03, 0.43, C.white, x, 0.28, 0, FLATBOX)
    return k
  },
})
const grove = (v: number): House => ({ h: 0.9, body: () => {
  const k = K()
  const cs = [C.leaf, C.leafD, C.leafL]
  ;([[0, 0, 1.15], [-0.36, 0.42, 0.85], [0.34, -0.4, 0.95]] as const).forEach(([x, z, s], i) => bush(k, x, z, s, cs[(i + v) % 3]!))
  return k
} })
export const park = (): House => ({
  h: 1,
  body: () => {
    const k = K().box(2.34, 0.05, 1.54, '#a9cf8a', 0, 0, 0, FLATBOX).box(2.34, 0.02, 0.26, '#e8dcc2', 0, 0.045, 0, FLATBOX).box(0.26, 0.02, 1.54, '#e8dcc2', 0, 0.045, 0, FLATBOX).cyl(0.3, 0.34, 0.1, '#d5c8ae', 0, 0.05, 0, { seg: 12 }).cyl(0.25, 0.25, 0.02, '#8fcfe0', 0, 0.14, 0, { seg: 12 })
    for (const [x, z, s, c] of [[-0.85, -0.45, 1.1, C.leaf], [-0.5, 0.5, 0.8, '#e59bb0'], [0.8, 0.45, 1.1, C.leafD], [0.55, -0.48, 0.9, C.leafL], [1.0, -0.4, 0.7, '#e59bb0']] as const) bush(k, x, z, s, c)
    for (const x of [-0.6, 0.6]) k.box(0.3, 0.05, 0.1, wood, x, 0.12, 0.2, FLATBOX).box(0.26, 0.08, 0.06, C.steelD, x, 0.05, 0.2, FLATBOX)
    return k
  },
})

/** Ba kiểu chỗ trống quanh lô: `hem` khe dọc giữa hai lô, `sau` dải sau lưng lô, `tam` ngã tư khe */
export type Gap = 'hem' | 'sau' | 'tam'
const pick = <T>(a: T[], r: number) => a[Math.floor(r * a.length) % a.length]!
const LIB: Record<string, (v: number) => House> = {
  nhaOng: (v) => tubeHouse(v, 0), nhaOngCao: (v) => tubeHouse(v, 1), thap: tower, dayPho: shopRow, tttm: mall, truSo: hall, vanPhong: office, quangTruong: plaza, bietThu: villa, hoBoi: pool, vuonNghi: garden,
  chua: pagoda, cho: market, nhaTon: tinHouse, ruong: field, ao: pond, rom: hay, kyTuc: dorm, nhaTro: rental, truong: school, xuong: factory, sanBong: pitch, lumCay: grove, congVien: park,
}
/** Mỗi khu xây gì vào từng kiểu chỗ trống; tên lặp lại thì gặp nhiều hơn */
const PLAN: Record<Zone, Record<Gap, string[]>> = {
  ngoaiO: { hem: ['nhaTon', 'nhaTon', 'lumCay', 'rom'], sau: ['ruong', 'ruong', 'ruong', 'ao', 'lumCay'], tam: ['lumCay', 'rom', 'lumCay'] },
  sinhVien: { hem: ['nhaTro', 'nhaTro', 'nhaTon', 'lumCay'], sau: ['truong', 'xuong', 'xuong', 'sanBong'], tam: ['kyTuc', 'kyTuc', 'lumCay'] },
  khuPho: { hem: ['nhaOng', 'nhaOng', 'nhaOngCao'], sau: ['cho', 'congVien', 'cho', 'lumCay'], tam: ['chua', 'lumCay', 'lumCay'] },
  hanhChinh: { hem: ['vanPhong', 'vanPhong', 'lumCay'], sau: ['truSo', 'quangTruong', 'truSo', 'congVien'], tam: ['lumCay'] },
  trungTam: { hem: ['dayPho', 'dayPho', 'dayPho'], sau: ['tttm', 'quangTruong', 'tttm'], tam: ['thap', 'thap', 'thap'] },
  nhaGiau: { hem: ['bietThu', 'bietThu', 'bietThu'], sau: ['hoBoi', 'hoBoi', 'congVien'], tam: ['vuonNghi', 'lumCay'] },
}
const VARIANTS: Record<string, number> = { nhaOng: 6, nhaOngCao: 4, thap: 4, dayPho: 3, truSo: 2, vanPhong: 3, bietThu: 3, cho: 2, nhaTon: 3, ruong: 2, kyTuc: 3, nhaTro: 3, xuong: 2, lumCay: 3 }
export function houseFor(zone: Zone, gap: Gap, r: number, r2: number): string {
  const name = pick(PLAN[zone][gap], r)
  return `${name}:${Math.floor(r2 * (VARIANTS[name] ?? 1))}`
}
const made = new Map<string, House>()
export function house(key: string): House {
  let h = made.get(key)
  if (!h) {
    const [n, v] = key.split(':') as [string, string]
    made.set(key, (h = LIB[n]!(Number(v))))
  }
  return h
}
export const allHouses = () => Object.keys(LIB).flatMap((n) => Array.from({ length: VARIANTS[n] ?? 1 }, (_, v) => `${n}:${v}`))
/** Chiều rộng mỗi mô hình `hem` phải lọt khe; `sau` nằm ngang */

// ---------- quán trên bản đồ ----------

/** Mỗi tầng lầu cao thêm chừng này */
const FLOOR = 0.6
/** Nhà hàng: bề ngang và đồ trang trí lớn dần theo cấp (1 quán cóc, 2 và 3 cao cấp hơn, 4 được công nhận), chiều cao đúng số tầng đã xây */
export function restaurant(kind: ShopKind, tier: number, storeys = 1, facade = '', sign = ''): House {
  const [main, sub] = KIND_COLORS[kind]
  const face = facadeStyle(facade)
  const board = signStyle(sign)
  const wall = face?.wall ?? mix(sub, '#ffffff', 0.25)
  const H = [0.56, 0.66, 0.7, 0.74][tier - 1]! + FLOOR * (storeys - 1)
  const floors = Array.from({ length: storeys - 1 }, (_, i) => i + 1)
  const [W, D] = [[1.3, 1.0], [1.6, 1.2], [1.7, 1.3], [1.9, 1.4]][tier - 1] as [number, number]
  const z = -0.24
  return {
    h: H + 0.7,
    body: () => {
      const k = K().box(W + 0.12, 0.07, D + 0.12, '#dcc8a6', 0, 0, z, FLATBOX).box(W, H, D, wall, 0, 0.07, z, { r: 0.02 }).box(W + 0.02, 0.12, D + 0.02, mix(main, '#ffffff', 0.25), 0, 0.07, z, FLATBOX)
      const top = 0.07 + H
      const f = z + D / 2
      // gờ ngăn giữa hai tầng
      for (const i of floors) k.box(W + (kind === 'chauA' ? 0.24 : 0.08), 0.07, D + (kind === 'chauA' ? 0.24 : 0.08), kind === 'chauA' ? main : mix(sub, '#ffffff', 0.45), 0, 0.07 + FLOOR * i, z, FLATBOX)
      if (kind === 'chauA') {
        k.hip(W + 0.34, 0.36, D + 0.34, main, 0, top, z)
      } else if (kind === 'chauAu') {
        k.roof(W + 0.16, 0.5, D + 0.16, main, 0, top, z).box(0.14, 0.4, 0.14, '#b5533c', W * 0.3, top + 0.12, z - 0.2, FLATBOX)
        if (tier > 2) for (const x of [-0.4, 0.4]) k.box(0.26, 0.24, 0.2, wall, x, top + 0.08, f - 0.18, FLATBOX).roof(0.24, 0.14, 0.3, main, x, top + 0.32, f - 0.18, { ry: HALF })
      } else if (kind === 'chauMy') {
        k.box(W + 0.1, 0.16, D + 0.1, main, 0, top, z, FLATBOX).box(W * 0.6, 0.3, 0.08, main, 0, top + 0.12, f + 0.02, FLATBOX).box(0.3, 0.14, 0.3, C.steel, -0.4, top + 0.16, z - 0.2, FLATBOX)
      } else {
        k.box(W + 0.08, 0.1, D + 0.08, main, 0, top, z, FLATBOX).sph(0.34, main, 0, top + 0.08, z, { cut: HALF, seg: 12, s: [1, 1.15, 1] }).cyl(0.01, 0.03, 0.18, C.yellow, 0, top + 0.44, z, { seg: 6 })
        for (const x of [-1, 1]) k.cyl(0.07, 0.07, 0.24, wall, x * (W / 2 - 0.08), top + 0.1, f - 0.08, { seg: 8 }).cyl(0.01, 0.1, 0.12, main, x * (W / 2 - 0.08), top + 0.34, f - 0.08, { seg: 8 })
      }
      k.box(0.28, 0.38, 0.03, '#7a4a2c', 0, 0.07, f + 0.005, FLATBOX)
      for (let i = 0; i < 6; i++) k.box(W / 6 - 0.005, 0.035, 0.3, i % 2 ? C.white : (face?.trim ?? main), -W / 2 + (W / 6) * (i + 0.5), 0.5, f + 0.14, { r: 0, rx: 0.3 })
      // bàn ghế vỉa hè
      for (const x of tier > 1 ? [-0.6, 0.6] : [-0.55]) k.cyl(0.13, 0.13, 0.03, C.red, x, 0.17, f + 0.42, { seg: 8 }).cyl(0.02, 0.02, 0.16, C.steelD, x, 0, f + 0.42, { seg: 5 }).box(0.09, 0.1, 0.09, C.blue, x - 0.2, 0, f + 0.42, FLATBOX).box(0.09, 0.1, 0.09, C.blue, x + 0.2, 0, f + 0.42, FLATBOX)
      if (face) facadeOnHouse(k, face, W, H, f)
      if (tier > 3) for (const x of [-1, 1]) bush(k, x * (W / 2 + 0.05), f + 0.25, 0.62, C.leafD)
      return k
    },
    win: () => {
      const f = z + D / 2
      const g = K()
      for (const x of [-1, 1]) g.box(W * 0.24, 0.24, 0.03, GLASS, x * W * 0.32, 0.2, f + 0.005, FLATBOX)
      sidePanes(g, W, D, 0.22, 2, 0, z)
      for (const i of floors) {
        panes(g, W * 0.9, D, 0.22 + FLOOR * i, 4, 0, z, 0.2, 0.24)
        sidePanes(g, W, D, 0.24 + FLOOR * i, 3, 0, z)
      }
      return g
    },
    glow: () => {
      const f = z + D / 2
      const g = K().box(W * 0.62, 0.17, 0.05, board?.bg ?? main, 0, 0.56 + (storeys > 1 ? 0.12 : 0), f + 0.06, FLATBOX).box(W * 0.5, 0.05, 0.06, board?.fg ?? sub, 0, 0.62 + (storeys > 1 ? 0.12 : 0), f + 0.06, FLATBOX)
      if (tier > 1) for (const x of [-1, 1]) g.sph(0.07, kind === 'chauA' ? '#ff6a3c' : '#ffd98a', x * (W / 2 - 0.05), 0.42, f + 0.28, { seg: 7, seg2: 5 })
      if (tier > 3) for (let i = 0; i < 5; i++) g.sph(0.035, '#ffe2a0', -W / 2 + (W / 4) * i, 0.07 + H + 0.03, f + 0.18, { seg: 5, seg2: 4 })
      return g
    },
  }
}
/** Quán món phụ: quầy nhỏ với món khổng lồ trên nóc */
export function snackShop(kind: ShopKind, facade = '', sign = ''): House {
  const [main, sub] = KIND_COLORS[kind]
  const face = facadeStyle(facade)
  const board = signStyle(sign)
  return {
    h: 1.5,
    body: () => {
      const k = K().box(1.3, 0.06, 1.1, '#dcc8a6', 0, 0, -0.1, FLATBOX).box(1.1, 0.56, 0.9, face?.wall ?? mix(sub, '#ffffff', 0.2), 0, 0.06, -0.12, { r: 0.03 }).box(1.12, 0.22, 0.92, main, 0, 0.06, -0.12, FLATBOX).box(1.2, 0.07, 1.0, main, 0, 0.62, -0.12, FLATBOX).box(0.9, 0.05, 0.14, wood, 0, 0.27, 0.38, FLATBOX)
      for (let i = 0; i < 6; i++) k.box(0.2, 0.035, 0.32, i % 2 ? C.white : (face?.trim ?? main), -0.5 + i * 0.2, 0.55, 0.46, { r: 0, rx: 0.3 })
      if (face) facadeOnHouse(k, face, 1.1, 0.56, 0.33)
      const y = 0.69
      const Z = -0.12
      if (kind === 'che') k.cyl(0.3, 0.16, 0.24, C.white, 0, y, Z, { seg: 12 }).cyl(0.28, 0.28, 0.05, '#f0b6c0', 0, y + 0.22, Z, { seg: 12 }).ico(0.09, '#7fb85e', -0.1, y + 0.3, Z, { seg: 0 }).ico(0.09, '#8a4a3a', 0.1, y + 0.3, Z + 0.05, { seg: 0 }).ico(0.08, '#fff', 0, y + 0.31, Z - 0.1, { seg: 0 })
      else if (kind === 'traSua') k.cyl(0.24, 0.17, 0.46, '#dcae82', 0, y, Z, { seg: 12 }).cyl(0.26, 0.26, 0.05, C.white, 0, y + 0.46, Z, { seg: 12 }).cyl(0.03, 0.03, 0.3, main, 0.06, y + 0.5, Z, { seg: 6, rz: -0.15 }).cyl(0.19, 0.175, 0.1, '#4a2f22', 0, y + 0.01, Z, { seg: 12 })
      else if (kind === 'caPhe') k.cyl(0.22, 0.16, 0.3, C.white, 0, y, Z, { seg: 12 }).cyl(0.2, 0.2, 0.02, '#5a3521', 0, y + 0.295, Z, { seg: 12 }).tor(0.1, 0.03, C.white, 0.25, y + 0.16, Z, { seg: 10 }).cyl(0.32, 0.32, 0.03, sub, 0, y, Z, { seg: 12 })
      else if (kind === 'banhNgot') k.cyl(0.24, 0.17, 0.22, '#d99a5b', 0, y, Z, { seg: 10 }).ico(0.25, '#f7b4c6', 0, y + 0.28, Z, { s: [1, 0.7, 1] }).ico(0.16, '#fbd0dc', 0, y + 0.44, Z, { s: [1, 0.8, 1] }).sph(0.06, C.red, 0, y + 0.6, Z, { seg: 7, seg2: 5 })
      else k.cyl(0.2, 0.02, 0.42, '#dba465', 0, y, Z, { seg: 9 }).ico(0.2, '#fff1d6', 0, y + 0.48, Z).ico(0.16, '#f7b4c6', 0, y + 0.68, Z).sph(0.05, C.red, 0, y + 0.86, Z, { seg: 7, seg2: 5 })
      return k
    },
    glow: () => K().box(0.8, 0.12, 0.05, board?.bg ?? sub, 0, 0.6, 0.41, FLATBOX).box(0.8, 0.12, 0.03, '#ffe6ae', 0, 0.34, 0.335, FLATBOX),
  }
}
/** Công trình phụ trợ của chuỗi quán */
export function utility(kind: Exclude<BuildingType, 'branch' | 'snack'>): House {
  const D: Record<typeof kind, House> = {
    kitchen: { h: 1.4, body: () => K().box(1.7, 0.7, 1.2, '#dfe2d8', 0, 0, -0.2, FLATBOX).box(1.76, 0.08, 1.26, '#7d8f96', 0, 0.7, -0.2, FLATBOX).cyl(0.12, 0.14, 0.6, C.steel, 0.5, 0.74, -0.4, { seg: 9 }).cyl(0.18, 0.18, 0.05, C.steelD, 0.5, 1.34, -0.4, { seg: 9 }).box(0.5, 0.46, 0.03, '#9aa9ad', -0.4, 0, 0.41, FLATBOX).box(0.36, 0.3, 0.36, '#d8a469', 0.5, 0, 0.6, FLATBOX).box(0.28, 0.24, 0.28, '#e3b981', 0.14, 0, 0.64, FLATBOX), win: () => panes(K(), 0.7, 1.2, 0.34, 3, 0.4, -0.2) },
    garden: { h: 0.8, body: () => {
      const k = K().box(1.0, 0.44, 0.9, '#d3ecdf', -0.5, 0, -0.45, FLATBOX).roof(1.04, 0.24, 0.94, '#bfe2d4', -0.5, 0.44, -0.45)
      for (let r = 0; r < 4; r++) {
        k.box(1.9, 0.07, 0.22, '#8a6040', 0.05, 0, 0.18 + r * 0.27, FLATBOX)
        for (let i = 0; i < 7; i++) k.ico(0.085, ['#74ab74', '#e0694f', '#97c08a', '#f2a922'][(r + (i % 2) * 2) % 4]!, -0.75 + i * 0.27, 0.13, 0.18 + r * 0.27, { seg: 0 })
      }
      return k.box(0.5, 0.36, 0.5, wood, 0.65, 0, -0.55, FLATBOX).roof(0.6, 0.2, 0.62, '#c8583f', 0.65, 0.36, -0.55)
    } },
    parking: { h: 0.9, body: () => {
      const k = K().box(2.0, 0.05, 2.0, '#a9a49c', 0, 0, 0, FLATBOX)
      for (let i = 0; i < 5; i++) k.box(0.03, 0.01, 0.7, C.white, -0.8 + i * 0.4, 0.05, -0.5, FLATBOX)
      ;[['#d9432f', -0.6], ['#4f8fc9', -0.2], ['#fbf8f0', 0.6]].forEach(([c, x]) => k.box(0.26, 0.13, 0.54, c as string, x as number, 0.09, -0.5, { r: 0.03 }).box(0.22, 0.1, 0.28, '#cfe3ea', x as number, 0.21, -0.52, { r: 0.02 }))
      for (let i = 0; i < 5; i++) k.box(0.07, 0.16, 0.34, ['#d9432f', '#f2a922', '#4c8c4a', '#8f6fc0', '#4f8fc9'][i]!, -0.7 + i * 0.2, 0.06, 0.55, { r: 0.02 })
      return k.cyl(0.025, 0.025, 0.8, C.steelD, 0.8, 0, 0.75, { seg: 6 })
    }, glow: () => K().box(0.34, 0.34, 0.05, '#2f6fd0', 0.8, 0.72, 0.75, { r: 0.02 }).box(0.06, 0.2, 0.06, C.white, 0.74, 0.79, 0.75, FLATBOX).box(0.12, 0.05, 0.06, C.white, 0.79, 0.94, 0.75, FLATBOX).box(0.12, 0.05, 0.06, C.white, 0.79, 0.86, 0.75, FLATBOX).box(0.05, 0.11, 0.06, C.white, 0.85, 0.87, 0.75, FLATBOX) },
    takeaway: { h: 0.9, body: () => K().box(0.9, 0.6, 0.7, '#fbe0b8', -0.2, 0, -0.2, FLATBOX).box(0.98, 0.08, 0.78, '#e2822f', -0.2, 0.6, -0.2, FLATBOX).box(0.7, 0.05, 0.16, wood, -0.2, 0.28, 0.2, FLATBOX).box(0.8, 0.035, 0.3, '#e2822f', -0.2, 0.52, 0.28, { r: 0, rx: 0.3 }).box(0.12, 0.2, 0.42, '#4c8c4a', 0.6, 0.08, 0.3, { r: 0.03 }).cyl(0.08, 0.08, 0.05, C.dark, 0.57, 0.03, 0.48, { seg: 8, rz: HALF }).cyl(0.08, 0.08, 0.05, C.dark, 0.57, 0.03, 0.12, { seg: 8, rz: HALF }).box(0.2, 0.2, 0.2, C.red, 0.6, 0.28, 0.14, { r: 0.02 }), glow: () => K().box(0.66, 0.2, 0.03, '#ffe6ae', -0.2, 0.33, 0.155, FLATBOX).box(0.5, 0.2, 0.06, C.red, -0.2, 0.68, -0.1, { r: 0.02 }) },
    school: { h: 1.5, body: () => K().box(1.8, 0.8, 1.0, '#f3e3bd', 0, 0, -0.25, FLATBOX).roof(1.9, 0.34, 1.14, '#3f7f6c', 0, 0.8, -0.25).box(0.46, 1.0, 1.1, '#fbf0d4', 0, 0, -0.22, FLATBOX).cyl(0.17, 0.15, 0.18, C.white, 0, 1.14, 0.1, { seg: 10 }).ico(0.2, C.white, 0, 1.38, 0.1, { s: [1, 0.7, 1] }).box(0.22, 0.4, 0.03, '#7a4a2c', 0, 0, 0.34, FLATBOX), win: () => {
      const g = K()
      for (const y of [0.14, 0.48]) for (const x of [-0.56, 0.56]) panes(g, 0.6, 1.0, y, 3, x, -0.25)
      return g
    } },
  }
  return D[kind]
}
/** Lô đã mua nhưng chưa xây: hàng rào thấp và cọc mốc */
export const fenced = () => {
  const k = K()
  for (const s of [-1, 1]) {
    k.box(1.9, 0.03, 0.03, '#d9a86c', 0, 0.16, s * 0.95, FLATBOX).box(0.03, 0.03, 1.9, '#d9a86c', s * 0.95, 0.16, 0, FLATBOX)
    for (let i = 0; i < 5; i++) k.box(0.04, 0.24, 0.04, '#b98a55', -0.95 + i * 0.475, 0, s * 0.95, FLATBOX).box(0.04, 0.24, 0.04, '#b98a55', s * 0.95, 0, -0.95 + i * 0.475, FLATBOX)
  }
  return k
}
/** Lô trống chưa ai mua: biển gỗ cắm ở góc */
export const forSale = () => K().box(0.04, 0.34, 0.04, '#b98a55', -0.12, 0, 0, FLATBOX).box(0.04, 0.34, 0.04, '#b98a55', 0.12, 0, 0, FLATBOX).box(0.44, 0.24, 0.04, '#fff6e5', 0, 0.24, 0.01, FLATBOX).box(0.32, 0.045, 0.05, C.red, 0, 0.37, 0.01, FLATBOX).box(0.22, 0.035, 0.05, C.woodD, 0, 0.3, 0.01, FLATBOX)
export const ownerFlag = (color: string) => K().cyl(0.022, 0.03, 1.1, '#e9e0cf', 0, 0, 0, { seg: 6 }).box(0.42, 0.26, 0.03, color, 0.22, 0.82, 0, FLATBOX).box(0.42, 0.05, 0.035, '#fff6e5', 0.22, 0.925, 0, FLATBOX)
export const roofStar = () => {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const [r, a] = [i % 2 ? 0.082 : 0.165, (i * Math.PI) / 5]
    i ? s.lineTo(Math.sin(a) * r, Math.cos(a) * r) : s.moveTo(0, r)
  }
  return K().add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 1 }), '#f6b92e', 0, 0, -0.015)
}

// ---------- dự án quy hoạch ----------

export const crane = () => K().box(0.4, 0.12, 0.4, '#a9a49c', 0, 0, 0, FLATBOX).box(0.09, 2.5, 0.09, '#f2a922', 0, 0.1, 0, FLATBOX).box(1.9, 0.07, 0.07, '#f2a922', 0.42, 2.4, 0, FLATBOX).box(0.22, 0.18, 0.16, C.steelD, -0.42, 2.26, 0, FLATBOX).box(0.16, 0.18, 0.16, '#cfe3ea', 0, 2.2, 0.08, FLATBOX).box(0.012, 1.1, 0.012, C.dark, 1.0, 1.3, 0, FLATBOX).box(0.24, 0.1, 0.24, '#b5533c', 1.0, 1.2, 0, FLATBOX)
export const worksite = () => {
  const k = K().box(2.2, 0.04, 1.44, '#c8a877', 0, 0, 0, FLATBOX).box(0.8, 0.5, 0.7, '#cfc7b8', -0.5, 0.04, -0.1, FLATBOX).box(0.8, 0.05, 0.7, '#b5533c', -0.5, 0.54, -0.1, FLATBOX).cyl(0.02, 0.24, 0.24, '#e0c48a', 0.6, 0.04, 0.4, { seg: 8 })
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.22, 0.24, 0.03, i % 2 ? C.white : '#e2582f', -0.98 + i * 0.245, 0.04, s * 0.72, FLATBOX)
  for (const [x, z] of [[-0.85, 0.2], [-0.15, 0.2], [-0.85, -0.4], [-0.15, -0.4]] as const) k.box(0.05, 0.5, 0.05, '#8f9a97', x, 0.58, z, FLATBOX)
  return k
}
export const newsBoard = () => K().box(0.05, 0.7, 0.05, C.steelD, -0.3, 0, 0, FLATBOX).box(0.05, 0.7, 0.05, C.steelD, 0.3, 0, 0, FLATBOX).box(0.86, 0.46, 0.05, '#2f6fd0', 0, 0.5, 0, { r: 0.02 }).box(0.5, 0.05, 0.06, C.white, 0, 0.78, 0, FLATBOX).box(0.62, 0.04, 0.06, C.white, 0, 0.68, 0, FLATBOX).box(0.4, 0.04, 0.06, C.yellow, 0, 0.59, 0, FLATBOX)
export const rubble = () => {
  const k = K().box(2.2, 0.03, 1.4, '#cbb596', 0, 0, 0, FLATBOX)
  for (let i = 0; i < 16; i++) k.box(0.1 + (i % 4) * 0.05, 0.07 + (i % 3) * 0.05, 0.12, ['#b5533c', '#cfc7b8', '#a98467'][i % 3]!, Math.sin(i * 2.3) * 0.9, 0.02, Math.cos(i * 3.7) * 0.52, { r: 0, ry: i })
  return k
}
export const PROJECT_HOUSE: Partial<Record<ProjectType, string>> = { daiHoc: 'truong:0', khuCongNghiep: 'xuong:1', thuongMai: 'tttm:0', congVien: 'congVien:0' }

// ---------- xe cộ, đồ phố ----------

export const car = (c: string) => K().box(0.3, 0.13, 0.62, c, 0, 0.06, 0, { r: 0.04 }).box(0.25, 0.12, 0.32, '#cfe3ea', 0, 0.18, -0.03, { r: 0.03 }).box(0.26, 0.03, 0.28, c, 0, 0.29, -0.03, FLATBOX).cyl(0.055, 0.055, 0.32, C.dark, -0.16, 0.055, 0.19, { seg: 8, rz: -HALF }).cyl(0.055, 0.055, 0.32, C.dark, -0.16, 0.055, -0.19, { seg: 8, rz: -HALF })
export const bus = () => K().box(0.38, 0.38, 1.25, '#4c9a6a', 0, 0.08, 0, { r: 0.04 }).box(0.39, 0.15, 1.1, '#cfe3ea', 0, 0.24, 0, FLATBOX).box(0.36, 0.03, 1.2, C.white, 0, 0.45, 0, FLATBOX).cyl(0.07, 0.07, 0.4, C.dark, -0.2, 0.07, 0.38, { seg: 8, rz: -HALF }).cyl(0.07, 0.07, 0.4, C.dark, -0.2, 0.07, -0.38, { seg: 8, rz: -HALF })
export const scooter = (c: string) => K().box(0.07, 0.12, 0.34, c, 0, 0.06, 0, { r: 0.02 }).box(0.06, 0.18, 0.05, c, 0, 0.12, 0.14, FLATBOX).box(0.16, 0.02, 0.02, C.dark, 0, 0.29, 0.13, FLATBOX).cyl(0.055, 0.055, 0.03, C.dark, -0.015, 0.055, 0.15, { seg: 8, rz: -HALF }).cyl(0.055, 0.055, 0.03, C.dark, -0.015, 0.055, -0.15, { seg: 8, rz: -HALF }).box(0.12, 0.17, 0.09, mix(c, '#fff6e5', 0.5), 0, 0.2, -0.05, { r: 0.02 }).sph(0.065, C.yellow, 0, 0.43, -0.04, { seg: 7, seg2: 5 })
export const boat = () => K().box(0.34, 0.1, 1.1, wood, 0, 0, 0, { r: 0.04 }).box(0.3, 0.05, 0.9, '#c98b52', 0, 0.08, 0, FLATBOX).cyl(0.2, 0.2, 0.5, '#d9b27a', 0, 0.12, -0.1, { seg: 9, rx: HALF, cut: 1 }).ico(0.08, C.yellow, 0.05, 0.17, 0.36, { seg: 0 }).ico(0.08, C.leaf, -0.07, 0.17, 0.32, { seg: 0 })
export const miniLamp = () => K().cyl(0.015, 0.025, 0.72, '#4f6a62', 0, 0, 0, { seg: 5 }).box(0.18, 0.02, 0.02, '#4f6a62', 0.08, 0.71, 0, FLATBOX)
export const miniLampGlow = () => K().sph(0.045, '#ffe2a0', 0.16, 0.69, 0, { seg: 6, seg2: 5 })
export const miniPole = () => K().cyl(0.02, 0.03, 1.2, '#b9b0a0', 0, 0, 0, { seg: 5 }).box(0.34, 0.025, 0.025, C.bark, 0, 1.1, 0, FLATBOX).box(0.34, 0.025, 0.025, C.bark, 0, 1.0, 0, FLATBOX)
export const miniCart = () => K().box(0.34, 0.16, 0.2, C.blue, 0, 0.08, 0, { r: 0.02 }).cyl(0.01, 0.01, 0.42, C.woodD, 0.08, 0.22, 0, { seg: 5 }).cyl(0.01, 0.28, 0.12, C.red, 0.08, 0.6, 0, { seg: 8 }).box(0.26, 0.05, 0.14, '#e0a458', 0, 0.24, 0, FLATBOX)
export const busStop = () => K().box(0.9, 0.03, 0.34, '#cfc4b0', 0, 0, 0, FLATBOX).box(0.03, 0.5, 0.03, C.steelD, -0.4, 0, -0.12, FLATBOX).box(0.03, 0.5, 0.03, C.steelD, 0.4, 0, -0.12, FLATBOX).box(0.9, 0.04, 0.34, '#4c9a6a', 0, 0.5, 0, FLATBOX).box(0.6, 0.04, 0.1, wood, 0, 0.14, -0.06, FLATBOX).box(0.8, 0.28, 0.02, '#cfe3ea', 0, 0.16, -0.13, FLATBOX)
export const bikeRack = () => {
  const k = K()
  for (let i = 0; i < 4; i++) for (const z of [-0.08, 0.08]) k.tor(0.055, 0.01, C.dark, -0.3 + i * 0.2, 0.06, z, { ry: HALF, seg: 8 }).box(0.015, 0.09, 0.16, ['#d9432f', '#4f8fc9', '#4c8c4a', '#f2a922'][i]!, -0.3 + i * 0.2, 0.08, 0, FLATBOX)
  return k
}
