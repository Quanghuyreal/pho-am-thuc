/** Người kiểu đồ chơi: đầu to, thân nhỏ, tay chân cử động. Mọi người cùng dùng chung vài khuôn, màu riêng từng người. */
import * as THREE from 'three'
import type { CustomerType, Role } from '../../shared/types.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { Kit, PEOPLE, Pool, seeded } from './kit.ts'

export type Face = 'vui' | 'thuong' | 'met' | 'gian'
export type CharKind = Role | CustomerType | 'treEm' | 'hangRong'
type Hair = 'ngan' | 'bob' | 'bui' | 'dai' | 'duoi' | 'xoan' | 'hoi'
type Hat = '' | 'bep' | 'non' | 'khan' | 'luoiTrai' | 'baoHiem'
type Outfit = 'ao' | 'bep' | 'tapDe' | 'vay' | 'vest'

export interface Look {
  head: string
  hair: Hair
  hat: Hat
  glasses: boolean
  outfit: Outfit
  scale: number
  colors: Float32Array
}
const SKIN = ['#f9d3ae', '#f2c196', '#e3a877', '#cf9163']
const HAIR = ['#2b1b16', '#3a251b', '#241c1e', '#5a3a26']
const SHIRTS = ['#e8694f', '#f2a922', '#5aa469', '#4e8fcb', '#d98bb2', '#8c77c4', '#f1e2c6', '#5fb7b0']
const PANTS = ['#4a5a78', '#5b4636', '#3f4650', '#7a6a58']

const looks = new Map<string, Look>()
export function lookOf(kind: CharKind, look: number, uniform = ''): Look {
  look %= 40
  const key = `${kind}:${look}:${uniform}`
  let L = looks.get(key)
  if (L) return L
  const r = seeded(look * 97 + kind.length * 13 + 5)
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length) % a.length]!
  const child = kind === 'treEm'
  const female = look % 2 === 1
  const skin = pick(SKIN)
  const old = !child && kind !== 'khachVoi' && r() < 0.16
  const hairC = old ? '#b9b2ac' : pick(HAIR)
  const hair: Hair = female ? pick(['bob', 'bui', 'dai', 'duoi'] as const) : pick(old ? (['hoi', 'ngan'] as const) : (['ngan', 'ngan', 'xoan'] as const))
  let shirt = pick(SHIRTS)
  let pants = pick(PANTS)
  let more = '#fff6e5'
  let glasses = r() < 0.14
  let hat: Hat = ''
  let outfit: Outfit = female && !child && r() < 0.35 ? 'vay' : 'ao'
  if (kind === 'chef') [shirt, more, hat, outfit] = ['#ffffff', '#d9432f', 'bep', 'bep']
  if (kind === 'waiter') [shirt, more, hat, outfit] = ['#c94a38', '#fff1d4', 'khan', 'tapDe']
  if (kind === 'cleaner') [shirt, more, hat, outfit] = ['#5b9bc8', '#f2c14e', 'luoiTrai', 'tapDe']
  if (kind === 'cashier') [shirt, more, outfit] = ['#f3e6ce', '#2f8f6b', 'tapDe']
  if (kind === 'manager') [shirt, more, outfit, pants] = ['#3e4f78', '#d9432f', 'vest', '#2f3a58']
  if (kind === 'marketer') [shirt, more, outfit, pants] = ['#e8963a', '#fff1d4', 'ao', '#5a4632']
  if (kind === 'sanhAn') {
    ;[shirt, pants, outfit, more] = female ? ['#7c3f5d', '#2f2a35', 'vay', '#f2c14e'] : ['#4b4152', '#2f2a35', 'vest', '#e0a92e']
    glasses ||= r() < 0.4
  }
  if (kind === 'khachVoi') {
    shirt = look % 3 === 0 ? '#3fa15b' : '#dce7f2'
    more = look % 3 === 0 ? '#3fa15b' : '#4f8fc9'
    outfit = 'ao'
    if (look % 3 === 0) hat = 'baoHiem'
  }
  if (kind === 'hangRong') [shirt, pants, hat, outfit] = ['#8c6ba8', '#2e2a2a', 'non', 'ao']
  // đồng phục mua bằng kim cương chỉ đổi màu áo và tạp dề của nhân viên
  const suit = uniform ? ITEM[uniform]?.look.split(',') : undefined
  if (suit) [shirt, more] = suit as [string, string]
  const colors = new Float32Array(15)
  ;[skin, hairC, shirt, pants, more].forEach((c, i) => new THREE.Color(c).toArray(colors, i * 3))
  L = { head: `h:${hair}:${hat}:${glasses ? 1 : 0}`, hair, hat, glasses, outfit, scale: child ? 0.74 : 1, colors }
  looks.set(key, L)
  return L
}

// ---------- khuôn ----------

const HALF = Math.PI / 2
const K = () => new Kit(true)
const X = '#ffffff'
function headKit(o: Pick<Look, 'hair' | 'hat' | 'glasses'>): Kit {
  const k = K()
  k.as(1).sph(0.25, X, 0, 0, 0, { s: [1, 0.92, 0.95], seg: 14, seg2: 10 })
  for (const x of [-1, 1]) {
    k.as(1).sph(0.05, X, x * 0.245, -0.03, 0, { seg: 6, seg2: 5 })
    k.as(0).sph(0.03, '#2d1c15', x * 0.09, -0.015, 0.22, { s: [0.85, 1.2, 0.5], seg: 7, seg2: 5 }).sph(0.034, '#ef9f86', x * 0.15, -0.078, 0.187, { s: [1, 0.6, 0.35], seg: 6, seg2: 4 })
    if (o.glasses) k.tor(0.058, 0.009, '#3b2418', x * 0.09, -0.015, 0.236, { seg: 10 })
  }
  k.as(2)
  if (o.hair === 'hoi') k.sph(0.255, X, 0, -0.01, -0.035, { cut: HALF, rx: -1.25, s: [1.02, 0.9, 0.9], seg: 12, seg2: 5 })
  else {
    k.sph(0.268, X, 0, 0.015, -0.018, { cut: Math.PI * 0.52, s: [1, 0.98, 1], rx: -0.42, seg: 14, seg2: 6 })
    if (o.hair === 'xoan') for (let i = 0; i < 7; i++) k.sph(0.085, X, Math.cos(i * 0.9) * 0.17, 0.17 + (i % 2) * 0.04, 0.05 + Math.sin(i * 0.9) * 0.13, { seg: 7, seg2: 5 })
    else k.sph(0.13, X, -0.07, 0.17, 0.13, { s: [1.25, 0.62, 0.72], rz: 0.25, seg: 8, seg2: 5 }).sph(0.11, X, 0.1, 0.17, 0.13, { s: [1.1, 0.6, 0.7], rz: -0.3, seg: 8, seg2: 5 })
  }
  if (o.hair === 'bui') k.sph(0.115, X, 0, 0.24, -0.15, { seg: 9, seg2: 6 })
  if (o.hair === 'dai') k.box(0.42, 0.42, 0.16, X, 0, -0.33, -0.17, { r: 0.07 })
  if (o.hair === 'bob') k.box(0.5, 0.26, 0.3, X, 0, -0.18, -0.12, { r: 0.09 })
  if (o.hair === 'duoi') k.sph(0.09, X, 0, 0.05, -0.29, { s: [0.9, 1.7, 0.9], seg: 7, seg2: 6 }).as(0).tor(0.05, 0.02, '#f2a922', 0, 0.14, -0.25, { rx: 0.4, seg: 8 })
  k.as(0)
  if (o.hat === 'bep') {
    k.cyl(0.215, 0.2, 0.13, '#ffffff', 0, 0.15, -0.02, { seg: 14 })
    for (let i = 0; i < 5; i++) k.sph(0.125, '#ffffff', Math.cos(i * 1.257) * 0.12, 0.34, -0.02 + Math.sin(i * 1.257) * 0.12, { seg: 8, seg2: 6 })
    k.sph(0.14, '#ffffff', 0, 0.39, -0.02, { seg: 8, seg2: 5 })
  }
  if (o.hat === 'non') k.add(new THREE.ConeGeometry(0.42, 0.27, 16), '#ecd49c', 0, 0.25, -0.01).tor(0.415, 0.011, '#c9a662', 0, 0.118, -0.01, { rx: HALF, seg: 16 })
  if (o.hat === 'khan') k.sph(0.276, '#f2a922', 0, 0.02, -0.02, { cut: Math.PI * 0.44, rx: -0.3, seg: 13, seg2: 5 }).sph(0.05, '#f2a922', 0.05, 0.02, -0.29, { seg: 6, seg2: 4 }).sph(0.05, '#f2a922', -0.05, -0.01, -0.29, { seg: 6, seg2: 4 })
  if (o.hat === 'luoiTrai') k.sph(0.278, '#3f78ad', 0, 0.03, -0.02, { cut: Math.PI * 0.45, rx: -0.2, seg: 13, seg2: 5 }).box(0.28, 0.025, 0.17, '#3f78ad', 0, 0.12, 0.29, { r: 0.01, rx: 0.12 })
  if (o.hat === 'baoHiem') k.as(5).sph(0.29, X, 0, 0.03, -0.01, { cut: Math.PI * 0.47, rx: -0.38, seg: 13, seg2: 5 }).box(0.3, 0.03, 0.12, X, 0, 0.115, 0.265, { r: 0.012, rx: 0.15 }).as(0).box(0.05, 0.02, 0.44, '#fff6e5', 0, 0.3, -0.06, { r: 0, rx: -0.2 })
  return k
}
function faceKit(f: Face): Kit {
  const k = K()
  const c = '#7a3a2a'
  if (f === 'vui') k.tor(0.042, 0.009, c, 0, -0.078, 0.224, { arc: Math.PI, rz: Math.PI, seg: 8 }).box(0.075, 0.022, 0.012, '#c4493a', 0, -0.098, 0.218, { r: 0 })
  if (f === 'thuong') k.tor(0.03, 0.007, c, 0, -0.082, 0.224, { arc: Math.PI, rz: Math.PI, seg: 7 })
  if (f === 'met') k.box(0.07, 0.014, 0.014, c, 0, -0.105, 0.222, { r: 0 }).sph(0.028, '#8fd0ee', 0.2, 0.08, 0.13, { s: [0.7, 1.3, 0.7], seg: 6, seg2: 5 })
  if (f === 'gian') {
    k.tor(0.034, 0.009, '#a3281c', 0, -0.125, 0.216, { arc: Math.PI, seg: 7 })
    for (const s of [-1, 1]) k.box(0.085, 0.02, 0.014, '#2d1c15', s * 0.09, 0.05, 0.234, { r: 0, rz: s * 0.4 })
  }
  return k
}
function torsoKit(o: Outfit): Kit {
  const k = K()
  k.as(3).box(0.34, 0.36, 0.25, X, 0, 0.27, 0, { r: 0.085 }).as(4).box(0.33, 0.12, 0.24, X, 0, 0.23, 0, { r: 0.05 }).as(1).cyl(0.07, 0.08, 0.08, X, 0, 0.6, 0, { seg: 8 })
  if (o === 'bep') {
    k.as(0)
    for (const y of [0.36, 0.44, 0.52]) for (const x of [-0.045, 0.045]) k.box(0.022, 0.022, 0.012, '#d9432f', x, y, 0.122, { r: 0 })
    k.as(5).tor(0.1, 0.035, X, 0, 0.62, 0, { rx: HALF, seg: 10 }).box(0.07, 0.1, 0.03, X, 0.03, 0.51, 0.122, { r: 0.01, rz: 0.2 }).as(0).box(0.29, 0.2, 0.03, '#f4efe4', 0, 0.2, 0.12, { r: 0.012 })
  }
  if (o === 'tapDe') k.as(5).box(0.27, 0.31, 0.03, X, 0, 0.21, 0.12, { r: 0.012 }).box(0.355, 0.035, 0.262, X, 0, 0.4, 0, { r: 0.012 }).box(0.035, 0.13, 0.03, X, -0.09, 0.49, 0.116, { r: 0 }).box(0.035, 0.13, 0.03, X, 0.09, 0.49, 0.116, { r: 0 }).as(3).box(0.13, 0.08, 0.02, X, 0, 0.29, 0.135, { r: 0 })
  if (o === 'vay') k.as(3).cyl(0.15, 0.24, 0.3, X, 0, 0.07, 0, { seg: 12, s: [1, 1, 0.8] }).as(5).tor(0.165, 0.022, X, 0, 0.36, 0, { rx: HALF, s: [1, 0.78, 1], seg: 12 })
  if (o === 'vest') k.as(0).box(0.12, 0.2, 0.02, '#fff8ea', 0, 0.42, 0.12, { r: 0 }).as(5).box(0.045, 0.17, 0.02, X, 0, 0.43, 0.13, { r: 0 }).as(0).box(0.05, 0.03, 0.02, '#f2c14e', -0.11, 0.5, 0.122, { r: 0 })
  return k
}
const armKit = () => K().as(3).box(0.1, 0.18, 0.11, X, 0, -0.16, 0, { r: 0.04 }).as(1).box(0.08, 0.14, 0.085, X, 0, -0.3, 0, { r: 0.034 })
const legKit = () => K().as(4).box(0.13, 0.24, 0.14, X, 0, -0.2, 0, { r: 0.04 }).as(0).box(0.14, 0.09, 0.21, '#5a3a28', 0, -0.27, 0.03, { r: 0.035 })

// ---------- cử động ----------

export type Pose = 'dung' | 'di' | 'ngoi' | 'an' | 'nau' | 'bung' | 'lau' | 'bam'
export class Body {
  look: Look
  x = 0
  z = 0
  y = 0
  face = 0
  phase: number
  mood: Face = 'thuong'
  /** hiện dần khi vừa vào cảnh, thu nhỏ dần khi đi khuất */
  size = 1
  private a = new Float32Array(6)
  constructor(kind: CharKind, look: number, uniform = '') {
    this.look = lookOf(kind, look, uniform)
    this.phase = (look * 1.7) % 9
  }
  turn(to: number, dt: number) {
    let d = to - this.face
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.face += d * Math.min(1, dt * 12)
  }
  /** Cập nhật góc tay chân rồi xếp vào kho vẽ */
  draw(pool: Pool, pose: Pose, dt: number, t: number, beat = 7, still = false) {
    const k = Math.min(1, dt * 14)
    const a = this.a
    const w = t * 9 + this.phase
    let [aL, aR, l, hx, y, rz] = [0, 0, 0, 0, 0, 0]
    if (pose === 'di' || pose === 'bung') {
      l = Math.sin(w) * 0.75
      aL = -l * 0.8
      aR = l * 0.8
      y = Math.abs(Math.cos(w)) * 0.045
    } else if (!still) {
      y = Math.sin(t * 2.4 + this.phase) * 0.006
      hx = Math.sin(t * 1.3 + this.phase) * 0.04
    }
    if (pose === 'bung') aL = aR = -1.2
    if (pose === 'nau') {
      aR = -1.15 + (still ? 0 : Math.sin(t * beat) * 0.24)
      aL = -0.75
      rz = still ? 0 : Math.cos(t * beat) * 0.28
      hx = 0.16
    }
    if (pose === 'lau') {
      aR = aL = -0.95 + (still ? 0 : Math.sin(t * beat) * 0.3)
      hx = 0.2
    }
    if (pose === 'bam') {
      aR = -1 + (still ? 0 : Math.sin(t * 9) * 0.12)
      aL = -0.8
      hx = 0.14
    }
    const sit = pose === 'ngoi' || pose === 'an'
    if (sit) {
      y = 0.19 / this.look.scale
      if (pose === 'an') {
        const s = still ? 0 : Math.sin(t * 5 + this.phase)
        aR = -1.35 + s * 0.45
        aL = -0.95
        hx = 0.18 + s * 0.06
      } else aL = aR = -0.55
    }
    const go = (i: number, v: number) => (a[i] = a[i]! + (v - a[i]!) * k)
    go(0, aL)
    go(1, aR)
    go(2, sit ? -1.45 : l)
    go(3, sit ? -1.45 : -l)
    go(4, hx)
    go(5, rz)
    const L = this.look
    const s = L.scale * this.size
    ROOT.compose(p.set(this.x, this.y + y * s, this.z), q.setFromEuler(e.set(0, this.face, 0)), v.set(s, s, s))
    const c = L.colors
    pool.put(`t:${L.outfit}`, () => torsoKit(L.outfit), ROOT, PEOPLE, c)
    const at = (key: string, gen: () => Kit, x: number, yy: number, rx: number, r = 0) => {
      PART.compose(p.set(x, yy, 0), q.setFromEuler(e.set(rx, 0, r)), v.set(1, 1, 1)).premultiply(ROOT)
      pool.put(key, gen, PART, PEOPLE, c)
    }
    at(L.head, () => headKit(L), 0, 0.88, a[4]!)
    const mood = this.mood
    at(`f:${mood}`, () => faceKit(mood), 0, 0.88, a[4]!)
    at('tay', armKit, 0.21, 0.57, a[0]!)
    at('tay', armKit, -0.21, 0.57, a[1]!, a[5]!)
    at('chan', legKit, 0.085, 0.27, a[2]!)
    at('chan', legKit, -0.085, 0.27, a[3]!)
  }
  /** Vị trí trước ngực, nơi cầm khay */
  hand(out: THREE.Matrix4) {
    const s = this.look.scale
    return out.compose(p.set(0, 0.47, 0.36), q.identity(), v.set(1, 1, 1)).premultiply(ROOT.compose(p.set(this.x, this.y, this.z), q.setFromEuler(e.set(0, this.face, 0)), v.set(s, s, s)))
  }
}
const ROOT = new THREE.Matrix4()
const PART = new THREE.Matrix4()
const p = new THREE.Vector3()
const v = new THREE.Vector3()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
