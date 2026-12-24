import { COLORS } from '../theme.ts'

export const INK = COLORS.ink
export const SW = 2.2

export const svgDoc = (w: number, h: number, body: string, viewBox = `0 0 ${w} ${h}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${viewBox}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`

const n = (v: number) => Math.round(v * 100) / 100

export type Pt = [number, number]

export const poly = (pts: Pt[], fill: string, stroke: string | null = INK, sw = SW, extra = '') =>
  `<polygon points="${pts.map((p) => `${n(p[0])},${n(p[1])}`).join(' ')}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''} ${extra}/>`

export const path = (d: string, fill = 'none', stroke: string | null = INK, sw = SW, extra = '') =>
  `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''} ${extra}/>`

export const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, stroke: string | null = INK, sw = SW, extra = '') =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''} ${extra}/>`

export const circle = (cx: number, cy: number, r: number, fill: string, stroke: string | null = INK, sw = SW) => ellipse(cx, cy, r, r, fill, stroke, sw)

export const rect = (x: number, y: number, w: number, h: number, r: number, fill: string, stroke: string | null = INK, sw = SW, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''} ${extra}/>`

/** Pha màu: t > 0 sáng lên, t < 0 tối đi */
export function shade(c: string, t: number): string {
  const v = parseInt(c.slice(1), 16)
  const to = t > 0 ? 255 : 0
  const k = Math.abs(t)
  const f = (x: number) => Math.round(x + (to - x) * k)
  return '#' + [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => f(x).toString(16).padStart(2, '0')).join('')
}

/** Phép chiếu isometric: x đi xuống bên phải, y đi xuống bên trái, z đi lên */
export class Iso {
  ox: number
  oy: number
  hw: number
  hh: number
  constructor(ox: number, oy: number, hw: number, hh = hw / 2) {
    this.ox = ox
    this.oy = oy
    this.hw = hw
    this.hh = hh
  }
  p(x: number, y: number, z = 0): Pt {
    return [this.ox + (x - y) * this.hw, this.oy + (x + y) * this.hh - z]
  }
  floor(x0: number, y0: number, x1: number, y1: number, fill: string, stroke: string | null = null, z = 0, sw = SW) {
    return poly([this.p(x0, y0, z), this.p(x1, y0, z), this.p(x1, y1, z), this.p(x0, y1, z)], fill, stroke, sw)
  }
  /** Mặt phẳng y = const (chạy theo x) */
  wallY(y: number, x0: number, x1: number, z0: number, z1: number, fill: string, stroke: string | null = INK, sw = SW) {
    return poly([this.p(x0, y, z0), this.p(x1, y, z0), this.p(x1, y, z1), this.p(x0, y, z1)], fill, stroke, sw)
  }
  /** Mặt phẳng x = const (chạy theo y) */
  wallX(x: number, y0: number, y1: number, z0: number, z1: number, fill: string, stroke: string | null = INK, sw = SW) {
    return poly([this.p(x, y0, z0), this.p(x, y1, z0), this.p(x, y1, z1), this.p(x, y0, z1)], fill, stroke, sw)
  }
  box(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, color: string, top = shade(color, 0.22), sw = SW) {
    return (
      this.wallY(y1, x0, x1, z0, z1, color, INK, sw) +
      this.wallX(x1, y0, y1, z0, z1, shade(color, -0.16), INK, sw) +
      poly([this.p(x0, y0, z1), this.p(x1, y0, z1), this.p(x1, y1, z1), this.p(x0, y1, z1)], top, INK, sw)
    )
  }
  shadow(x: number, y: number, r: number, op = 0.18) {
    const [a, b] = this.p(x, y)
    return ellipse(a, b, r * this.hw, r * this.hh, INK, null, 0, `opacity="${op}"`)
  }
}

export function seeded(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}
export const pick = <T>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length]
