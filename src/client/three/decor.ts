/** Đồ làm đẹp mua bằng kim cương: biển hiệu, mặt tiền, quà khách quen, hạt đập thẻ. Chỉ đổi hình, không đụng tới luật. */
import * as THREE from 'three'
import { ITEM } from '../../shared/data/shop.ts'
import type { KeepsakeLook } from '../../shared/data/regulars.ts'
import { canvasTexture, KEEP, Kit } from './kit.ts'
import { C, mix } from './props.ts'

const HALF = Math.PI / 2
const FLATBOX = { r: 0 }
const TITLE = "'Baloo 2', sans-serif"
const lookOf = (id: string) => ITEM[id]?.look.split(',') as string[] | undefined

// ---------- biển hiệu ----------

export interface SignStyle { bg: string; fg: string; kind: string }
export const signStyle = (id: string): SignStyle | null => {
  const l = lookOf(id)
  return l ? { bg: l[0]!, fg: l[1]!, kind: l[2]! } : null
}
export const signTexture = (name: string, bg: string, trim: string, dot: string, st: SignStyle | null) =>
  canvasTexture(1024, 224, (c, w, h) => {
    const base = st?.bg ?? bg
    const ink = st?.fg ?? '#fff6e5'
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    if (st?.kind === 'go') {
      // thớ gỗ ngang
      for (let i = 0; i < 26; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,240,214,.08)' : 'rgba(30,14,6,.12)'
        c.fillRect(0, i * 9 + ((i * 7) % 5), w, 3 + (i % 3))
      }
    } else if (st?.kind === 'men') {
      c.fillStyle = 'rgba(255,255,255,.12)'
      for (let i = 0; i < 17; i++) for (let j = 0; j < 4; j++) {
        c.beginPath()
        c.arc(i * 64 + (j % 2) * 32, j * 64 + 16, 24, Math.PI, 0)
        c.fill()
      }
    }
    c.strokeStyle = st?.fg ?? trim
    c.lineWidth = 9
    c.strokeRect(18, 18, w - 36, h - 36)
    if (st?.kind === 'longDen' || st?.kind === 'men') c.strokeRect(34, 34, w - 68, h - 68)
    c.fillStyle = dot
    c.beginPath()
    c.arc(104, h / 2, 48, 0, 7)
    c.fill()
    c.strokeStyle = '#fff6e5'
    c.stroke()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    let size = 136
    do c.font = `800 ${size--}px ${TITLE}`
    while (c.measureText(name).width > w - 260 && size > 40)
    c.fillStyle = 'rgba(40,16,8,.45)'
    c.fillText(name, w / 2 + 51, h / 2 + 18)
    c.fillStyle = ink
    c.fillText(name, w / 2 + 46, h / 2 + 12)
  })
/** Đồ gắn quanh biển, gốc ở giữa cạnh dưới của biển */
export function signTrim(body: Kit, glow: Kit, st: SignStyle, len: number, tall: number) {
  const [a, b] = [len / 2 + 0.07, tall + 0.14]
  if (st.kind === 'go') for (const x of [-a, a]) body.cyl(0.07, 0.08, b + 0.3, C.woodD, x, -0.1, 0.02, { seg: 8 }).sph(0.09, C.wood, x, b + 0.22, 0.02, { seg: 8, seg2: 5 })
  if (st.kind === 'men') for (const x of [-a, a]) body.box(0.16, b + 0.1, 0.16, mix(st.bg, '#ffffff', 0.25), x, -0.05, 0, { r: 0.03 }).cyl(0.13, 0.07, 0.18, st.fg, x, b + 0.04, 0, { seg: 10 })
  if (st.kind === 'longDen')
    for (const x of [-a - 0.18, a + 0.18]) {
      body.box(0.4, 0.05, 0.06, C.woodD, x * 0.97, b - 0.05, 0.06, FLATBOX).cyl(0.07, 0.07, 0.05, C.dark, x, b * 0.78, 0.1, { seg: 8 }).cyl(0.02, 0.03, 0.2, C.yellow, x, b * 0.78 - 0.62, 0.1, { seg: 6 })
      glow.sph(0.23, C.red, x, b * 0.78 - 0.2, 0.1, { s: [1, 0.9, 1], seg: 12, seg2: 8 })
    }
  if (st.kind === 'denMau') {
    const cols = ['#ffd23c', '#ff8fb8', '#7fe0d0', '#ffffff']
    const n = Math.round(len / 0.32)
    for (let i = 0; i <= n; i++) for (const y of [0, b]) glow.sph(0.055, cols[(i + (y ? 1 : 0)) % 4]!, -a + (2 * a * i) / n, y, 0.08, { seg: 7, seg2: 5 })
    for (let i = 1; i < 4; i++) for (const x of [-a, a]) glow.sph(0.055, cols[i]!, x, (b * i) / 4, 0.08, { seg: 7, seg2: 5 })
  }
}

// ---------- mặt tiền ----------

export interface FacadeStyle { wall: string; trim: string; kind: string }
export const facadeStyle = (id: string): FacadeStyle | null => {
  const l = lookOf(id)
  return l ? { wall: l[0]!, trim: l[1]!, kind: l[2]! } : null
}
/** Trang trí phủ lên nhà trên bản đồ: W, H, D là cỡ nhà, f là mặt trước, y0 là chân tường */
export function facadeOnHouse(k: Kit, st: FacadeStyle, W: number, H: number, f: number, y0 = 0.07) {
  const w = W / 2
  if (st.kind === 'hoa') {
    for (let i = 0; i < 26; i++) {
      const t = (i * 0.618) % 1
      const d = (i * 0.37) % 1
      k.ico(0.07 + d * 0.04, i % 3 ? (i % 2 ? st.trim : mix(st.trim, '#ffffff', 0.35)) : C.leafD, -w + t * W, y0 + H + 0.02 - d * d * H * (t < 0.25 || t > 0.75 ? 0.75 : 0.25), f + 0.06, { seg: 0 })
    }
  } else if (st.kind === 'tre') {
    const n = Math.round(W / 0.13)
    for (let i = 0; i <= n; i++) if (Math.abs(i / n - 0.5) > 0.12) k.cyl(0.03, 0.03, H * 0.98, i % 2 ? st.wall : mix(st.wall, '#8a6a34', 0.25), -w + (W * i) / n, y0, f + 0.03, { seg: 6 })
    for (const y of [0.4, 0.8]) k.box(W, 0.03, 0.03, '#8a6a34', 0, y0 + H * y, f + 0.07, FLATBOX)
    for (const x of [-1, 1]) for (let i = 0; i < 4; i++) k.sph(0.12, st.trim, x * (w + 0.12) + (i % 2) * 0.05, 0.3 + i * 0.17, f + 0.1, { s: [0.4, 1.2, 0.3], rz: x * (0.5 - i * 0.3), seg: 6, seg2: 4 })
  } else if (st.kind === 'phoCo') {
    for (const x of [-1, 1]) for (const y of H > 1 ? [0.2, 0.84] : [0.2]) for (const s of [-1, 1]) k.box(0.075, 0.27, 0.03, st.trim, x * W * 0.32 + s * (W * 0.12 + 0.045), y - 0.015, f + 0.02, FLATBOX)
    k.box(W + 0.06, 0.05, 0.08, mix(st.wall, '#ffffff', 0.5), 0, y0 + H - 0.06, f + 0.02, FLATBOX).box(0.36, 0.05, 0.07, mix(st.wall, '#ffffff', 0.5), 0, 0.47, f + 0.02, FLATBOX)
    for (const x of [-0.24, 0.24]) k.cyl(0.05, 0.05, 0.02, C.dark, x, 0.36, f + 0.1, { seg: 6 }).sph(0.055, C.red, x, 0.32, f + 0.1, { seg: 7, seg2: 5 })
  } else if (st.kind === 'cot') {
    for (const x of [-0.94, -0.36, 0.36, 0.94]) k.cyl(0.055, 0.065, H - 0.02, '#fffaf0', x * w, y0, f + 0.12, { seg: 10 }).box(0.17, 0.04, 0.17, '#fffaf0', x * w, y0 + H - 0.04, f + 0.12, FLATBOX).box(0.17, 0.04, 0.17, '#fffaf0', x * w, y0, f + 0.12, FLATBOX)
    k.box(W + 0.16, 0.08, 0.36, '#fffaf0', 0, y0 + H, f + 0.02, FLATBOX).roof(0.36, 0.3, W + 0.1, st.wall, 0, y0 + H + 0.08, f + 0.02, { ry: HALF }).box(0.34, 0.012, 0.6, st.trim, 0, 0.07, f + 0.34, FLATBOX)
    k.sph(0.06, C.yellow, 0, y0 + H + 0.2, f + 0.2, { s: [1, 1, 0.4], seg: 8, seg2: 5 })
  }
}
/** Cổng nhỏ hai bên lối vào quán, gốc ở giữa ngưỡng cửa, mặt ngoài về +z */
export function gate(st: FacadeStyle): Kit {
  const k = new Kit()
  for (const x of [-0.78, 0.62]) {
    if (st.kind === 'tre') for (let i = 0; i < 3; i++) k.cyl(0.05, 0.05, 1.0 + i * 0.12, i % 2 ? st.wall : mix(st.wall, '#8a6a34', 0.25), x + (i - 1) * 0.1, 0, 0, { seg: 7 })
    else if (st.kind === 'cot') k.cyl(0.11, 0.13, 1.05, '#fffaf0', x, 0.06, 0, { seg: 12 }).box(0.32, 0.08, 0.32, '#fffaf0', x, 0, 0, FLATBOX).box(0.32, 0.08, 0.32, '#fffaf0', x, 1.1, 0, FLATBOX).sph(0.12, C.yellow, x, 1.28, 0, { seg: 10, seg2: 7 })
    else k.box(0.26, 0.95, 0.26, st.wall, x, 0, 0, { r: 0.03 }).box(0.34, 0.08, 0.34, st.trim, x, 0.95, 0, { r: 0.02 })
    if (st.kind === 'hoa') for (let i = 0; i < 9; i++) k.ico(0.11, i % 3 ? (i % 2 ? st.trim : mix(st.trim, '#ffffff', 0.35)) : C.leafD, x + Math.cos(i * 2.4) * 0.14, 1.08 - (i % 5) * 0.13, Math.sin(i * 2.4) * 0.14, { seg: 0 })
    if (st.kind === 'phoCo') k.cyl(0.07, 0.07, 0.03, C.dark, x, 1.2, 0, { seg: 7 }).sph(0.11, C.red, x, 1.12, 0, { seg: 9, seg2: 6 })
  }
  return k
}

// ---------- quà của khách quen ----------

/** Treo tường: một kệ gỗ nhỏ với món quà và tấm nơ, gốc ở chân tường */
export function keepsake(look: string): Kit {
  const [, kind, c] = look.split(',') as [string, KeepsakeLook, string]
  const k = new Kit()
  const Y = 1.42
  if (kind === 'khung' || kind === 'tuong') {
    k.box(0.72, 0.58, 0.06, C.woodD, 0, Y, 0.03, { r: 0.015 }).box(0.6, 0.46, 0.02, '#fdf6e6', 0, Y + 0.06, 0.055, FLATBOX)
  } else k.box(0.74, 0.05, 0.3, C.woodD, 0, Y - 0.05, 0.16, { r: 0.012 }).box(0.05, 0.16, 0.2, C.wood, -0.28, Y - 0.2, 0.1, FLATBOX).box(0.05, 0.16, 0.2, C.wood, 0.28, Y - 0.2, 0.1, FLATBOX)
  const z = 0.17
  if (kind === 'khung') k.box(0.5, 0.17, 0.012, mix(c, '#ffffff', 0.45), 0, Y + 0.09, 0.068, FLATBOX).sph(0.11, c, -0.1, Y + 0.27, 0.07, { s: [1, 1, 0.15], seg: 10, seg2: 6 }).sph(0.08, mix(c, '#3b2418', 0.25), 0.12, Y + 0.24, 0.07, { s: [1, 1.2, 0.15], seg: 9, seg2: 6 })
  if (kind === 'tuong') {
    k.box(0.16, 0.26, 0.02, mix(c, '#ffffff', 0.2), 0, Y + 0.12, 0.07, { r: 0.008 })
    k.sph(0.08, C.yellow, 0, Y + 0.42, 0.075, { s: [1, 1, 0.4], seg: 9, seg2: 6 })
  }
  if (kind === 'hop') k.box(0.4, 0.2, 0.22, c, 0, Y, z, { r: 0.02 }).box(0.42, 0.06, 0.24, mix(c, '#ffffff', 0.25), 0, Y + 0.18, z, { r: 0.015 }).box(0.07, 0.25, 0.25, C.yellow, 0, Y, z, FLATBOX).sph(0.06, C.yellow, -0.05, Y + 0.28, z, { s: [1.2, 0.7, 0.7], seg: 7, seg2: 5 }).sph(0.06, C.yellow, 0.06, Y + 0.28, z, { s: [1.2, 0.7, 0.7], seg: 7, seg2: 5 })
  if (kind === 'binh') k.sph(0.14, c, 0, Y + 0.15, z, { s: [1, 1.1, 1], seg: 12, seg2: 8 }).cyl(0.055, 0.08, 0.14, c, 0, Y + 0.26, z, { seg: 10 }).cyl(0.085, 0.055, 0.04, mix(c, '#ffffff', 0.3), 0, Y + 0.39, z, { seg: 10 }).tor(0.142, 0.012, '#fff6e5', 0, Y + 0.17, z, { rx: HALF, seg: 14 })
  if (kind === 'sach') {
    for (let i = 0; i < 4; i++) k.box(0.075, 0.3 - (i % 2) * 0.04, 0.2, [c, mix(c, '#ffffff', 0.4), C.woodD, mix(c, '#3b2418', 0.35)][i]!, -0.2 + i * 0.085, Y, z, { r: 0.01 })
    k.box(0.075, 0.3, 0.2, C.yellow, 0.2, Y, z, { r: 0.01, rz: 0.25 })
  }
  if (kind === 'den') k.cyl(0.13, 0.16, 0.05, C.woodD, 0, Y, z, { seg: 10 }).cyl(0.13, 0.13, 0.26, mix(c, '#fff2c0', 0.35), 0, Y + 0.05, z, { seg: 10 }).cyl(0.04, 0.17, 0.1, c, 0, Y + 0.31, z, { seg: 10 }).tor(0.04, 0.01, C.dark, 0, Y + 0.45, z, { seg: 8 })
  k.sph(0.045, C.red, 0.3, Y + (kind === 'khung' || kind === 'tuong' ? 0.52 : 0.02), 0.09, { s: [1.3, 0.8, 0.5], seg: 7, seg2: 5 })
  return k
}

// ---------- hạt đập thẻ ----------

export interface CardFx { a: string; b: string; kind: string }
export const cardFx = (id: string | undefined): CardFx | null => {
  const l = id ? lookOf(id) : undefined
  return l ? { a: l[0]!, b: l[1]!, kind: l[2]! } : null
}
/** Hình một hạt: giấy, cánh hoa, bong bóng, lửa, sao */
export function particle(kind: string, c: string): Kit {
  const k = new Kit()
  if (kind === 'canh') return k.sph(0.13, c, 0, 0, 0, { s: [0.6, 0.18, 1.1], seg: 7, seg2: 5 })
  if (kind === 'bong') return k.sph(0.12, c, 0, 0, 0, { seg: 10, seg2: 7 }).sph(0.035, '#ffffff', 0.05, 0.06, 0.07, { seg: 6, seg2: 4 })
  if (kind === 'lua') return k.sph(0.12, c, 0, 0, 0, { s: [0.75, 1.5, 0.75], seg: 7, seg2: 6 }).sph(0.06, '#fff2b0', 0, -0.03, 0.04, { s: [0.8, 1.4, 0.8], seg: 6, seg2: 4 })
  if (kind === 'sao') return k.add(new THREE.OctahedronGeometry(0.13), c, 0, 0, 0, { s: [1, 1, 0.45] }).box(0.03, 0.03, 0.42, mix(c, '#ffffff', 0.4), 0, -0.015, -0.24, FLATBOX)
  return k.box(0.16, 0.02, 0.1, c, 0, 0, 0, FLATBOX)
}

// ---------- mưa ----------

const UMBRELLA = ['#d9432f', '#f2a922', '#4c8c4a', '#4e8fcb', '#8c77c4', '#e3508f']
export const umbrellaColor = (n: number) => UMBRELLA[Math.abs(Math.floor(n)) % UMBRELLA.length]!
/** Ô cầm tay: gốc ở chân người, tán cao trên đầu */
export const umbrella = (c: string) => () => {
  const k = new Kit().cyl(0.012, 0.012, 0.95, C.woodD, 0.16, 0.45, 0.06, { seg: 5 })
  k.add(new THREE.ConeGeometry(0.52, 0.24, 8), c, 0.1, 1.44, 0.04)
  for (let i = 0; i < 4; i++) k.sph(0.05, mix(c, '#ffffff', 0.55), 0.1 + Math.cos(i * HALF + 0.4) * 0.3, 1.45, 0.04 + Math.sin(i * HALF + 0.4) * 0.3, { s: [1, 0.35, 1], seg: 6, seg2: 4 })
  return k.sph(0.03, mix(c, '#3b2418', 0.3), 0.1, 1.57, 0.04, { seg: 5, seg2: 4 })
}
const WET = new THREE.MeshBasicMaterial({ color: '#4a6278', transparent: true, opacity: 0.3, depthWrite: false })
const PUDDLE = new THREE.MeshBasicMaterial({ color: '#cfe3ee', transparent: true, opacity: 0.42, depthWrite: false })
const DROP = new THREE.MeshBasicMaterial({ color: '#dcebf5', transparent: true, opacity: 0.62, depthWrite: false })
const RING = new THREE.MeshBasicMaterial({ color: '#eef7fc', transparent: true, opacity: 0.7, depthWrite: false })
for (const m of [WET, PUDDLE, DROP, RING]) KEEP.add(m)
const M = new THREE.Matrix4()
/** Giọt mưa rơi quanh một vùng, vòng nước loang khi chạm đất; phần giữa có mái thì để trống */
export class Rain {
  root = new THREE.Group()
  private drops: THREE.InstancedMesh
  private rings: THREE.InstancedMesh
  private p: Float32Array
  private splash: { x: number; z: number; t: number }[] = []
  private n: number
  constructor(n: number) {
    this.n = n
    this.p = new Float32Array(n * 3)
    this.drops = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), DROP, n)
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.7, 1, 12).rotateX(-HALF), RING, 40)
    for (const m of [this.drops, this.rings]) m.frustumCulled = false
    this.root.add(this.drops, this.rings)
    this.root.visible = false
  }
  /** half: nửa bề rộng vùng mưa; hole: nửa bề rộng phần có mái; size: cỡ giọt so với cảnh trong quán */
  frame(on: boolean, still: boolean, dt: number, cx: number, cz: number, half: number, hole: number, ground: number, size: number, share: number) {
    this.root.visible = on
    if (!on) return
    const top = 7 * size
    const { p } = this
    const n = Math.floor(this.n * share)
    for (let i = 0; i < n; i++) {
      const j = i * 3
      p[j + 1]! -= dt * 13 * size
      if (p[j + 1]! <= ground || Math.abs(p[j]! - cx) > half || Math.abs(p[j + 2]! - cz) > half) {
        if (p[j + 1]! <= ground && this.splash.length < 40 && !still) this.splash.push({ x: p[j]!, z: p[j + 2]!, t: 0 })
        let [x, z] = [0, 0]
        for (let k = 0; k < 6; k++) {
          x = (Math.random() * 2 - 1) * half
          z = (Math.random() * 2 - 1) * half
          if (Math.max(Math.abs(x), Math.abs(z)) > hole) break
        }
        if (Math.max(Math.abs(x), Math.abs(z)) <= hole) z = hole + Math.random() * Math.max(0.2, half - hole)
        p[j] = cx + x
        p[j + 2] = cz + z
        p[j + 1] = ground + Math.random() * top
      }
      this.drops.setMatrixAt(i, M.makeScale(0.022 * size, 0.42 * size, 0.022 * size).setPosition(p[j]!, p[j + 1]!, p[j + 2]!))
    }
    this.drops.count = still ? 0 : n
    this.drops.instanceMatrix.needsUpdate = true
    let k = 0
    for (const s of this.splash) {
      s.t += dt * 3
      if (s.t < 1) this.rings.setMatrixAt(k++, M.makeScale((0.04 + s.t * 0.16) * size, 1, (0.04 + s.t * 0.16) * size).setPosition(s.x, ground + 0.02, s.z))
    }
    this.splash = this.splash.filter((s) => s.t < 1)
    this.rings.count = k
    this.rings.instanceMatrix.needsUpdate = true
  }
}
/** Lớp nước mỏng phủ mặt đường, kèm vài vũng nước */
export function wetGround(rects: { x: number; z: number; w: number; d: number; y: number }[], puddles: { x: number; z: number; r: number; y: number }[]) {
  const g = new THREE.Group()
  const k = new Kit()
  for (const r of rects) k.add(new THREE.PlaneGeometry(r.w, r.d).rotateX(-HALF), '#ffffff', r.x, r.y, r.z)
  g.add(new THREE.Mesh(k.geo(), WET))
  const q = new Kit()
  for (const p of puddles) q.add(new THREE.CircleGeometry(p.r, 14).rotateX(-HALF), '#ffffff', p.x, p.y, p.z, { s: [1.5, 1, 0.8] })
  g.add(new THREE.Mesh(q.geo(), PUDDLE))
  g.renderOrder = 1
  g.visible = false
  return g
}
