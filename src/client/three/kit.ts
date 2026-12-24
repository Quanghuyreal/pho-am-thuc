/** Bộ dựng hình: gộp nhiều khối bo góc thành một lưới duy nhất, màu nằm ở từng đỉnh, để máy yếu vẫn mượt. */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export const MAT = new THREE.MeshLambertMaterial({ vertexColors: true })
/** Vật phát sáng khi trời tối: đèn lồng, cửa sổ, biển hiệu */
export const GLOW = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 })
GLOW.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;')
}
/** Kính cửa sổ: ban ngày xanh nhạt, tối thì bật đèn vàng */
export const WINDOW = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffa53a, emissiveIntensity: 0 })
/** Vật liệu cho người: đỉnh có `slot` > 0 lấy màu riêng của từng người (da, tóc, áo, quần, phụ kiện) */
export const SLOTS = ['cSkin', 'cHair', 'cShirt', 'cPants', 'cMore'] as const
export const PEOPLE = new THREE.MeshLambertMaterial({ vertexColors: true })
PEOPLE.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nattribute float slot;\n${SLOTS.map((a) => `attribute vec3 ${a};`).join('\n')}`)
    .replace('#include <color_vertex>', `#include <color_vertex>\n${SLOTS.map((a, i) => `if (slot > ${i}.5 && slot < ${i + 1}.5) vColor.rgb = ${a};`).join('\n')}`)
}
export const CLEAR = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })
/** Lớp phủ không chịu ánh sáng: ô lưới, vòng sáng, thanh tiến độ */
export const FLAT = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const S = new THREE.Vector3()

export interface Opt {
  rx?: number
  ry?: number
  rz?: number
  s?: [number, number, number]
  /** bán kính bo góc */
  r?: number
  seg?: number
  seg2?: number
  open?: boolean
  cut?: number
  arc?: number
}

export class Kit {
  parts: THREE.BufferGeometry[] = []
  /** phần đang dựng lấy màu theo từng người: 1 da, 2 tóc, 3 áo, 4 quần, 5 phụ kiện */
  slot = 0
  people: boolean
  constructor(people = false) {
    this.people = people
  }
  as(slot: number) {
    this.slot = slot
    return this
  }
  add(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    const s = o.s ?? [1, 1, 1]
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), S.set(...s))
    g.applyMatrix4(M)
    const c = new THREE.Color(color)
    const n = g.getAttribute('position').count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    if (this.people) g.setAttribute('slot', new THREE.BufferAttribute(new Float32Array(n).fill(this.slot), 1))
    this.parts.push(g)
    return this
  }
  /** Khối bo góc, y là mặt đáy */
  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    const r = Math.min(o.r ?? 0.03, w / 2.01, h / 2.01, d / 2.01)
    return this.add(r > 0.012 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o)
  }
  cyl(rt: number, rb: number, h: number, color: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 12, 1, !!o.open), color, x, y + h / 2, z, o)
  }
  /** Cầu, y là tâm */
  sph(r: number, color: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg ?? 10, o.seg2 ?? 7, 0, Math.PI * 2, 0, o.cut ?? Math.PI), color, x, y, z, o)
  }
  tor(r: number, t: number, color: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    return this.add(new THREE.TorusGeometry(r, t, 5, o.seg ?? 14, o.arc ?? Math.PI * 2), color, x, y, z, o)
  }
  /** Bóng cây, đá: khối hai mươi mặt cho dáng đồ chơi */
  ico(r: number, color: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    return this.add(new THREE.IcosahedronGeometry(r, o.seg ?? 1), color, x, y, z, o)
  }
  /** Mái dốc hai bên, đáy ở y, nóc chạy dọc theo x */
  roof(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, o: Opt = {}) {
    const [a, b] = [w / 2, d / 2]
    const [A, B, C, D, E1, F] = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-a, h, 0], [a, h, 0]]
    const v = [A, B, F, A, F, E1, C, D, E1, C, E1, F, B, C, F, D, A, E1].flat() as number[]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.computeVertexNormals()
    return this.add(g, color, x, y, z, o)
  }
  /** Mái chóp bốn mặt */
  hip(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) {
    const g = new THREE.CylinderGeometry(0.12, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed()
    g.computeVertexNormals()
    return this.add(g, color, x, y + h / 2, z, { s: [w, h, d] })
  }
  geo() {
    const g = mergeGeometries(this.parts)
    for (const p of this.parts) p.dispose()
    this.parts = []
    return g
  }
  mesh(mat: THREE.Material = MAT, shadow = true) {
    const m = new THREE.Mesh(this.geo(), mat)
    m.castShadow = shadow
    m.receiveShadow = true
    return m
  }
}

// ---------- kho vẽ gộp ----------

/** Lưới dựng một lần, dùng lại cho mọi quán */
const geos = new Map<string, THREE.BufferGeometry>()
export function geoOf(key: string, gen: () => THREE.BufferGeometry | Kit) {
  let g = geos.get(key)
  if (!g) {
    const x = gen()
    // đỉnh trùng nhau gộp lại cho nhẹ, vì lưới này còn vẽ nhiều lần
    geos.set(key, (g = mergeVertices(x instanceof Kit ? x.geo() : x, 1e-4)))
  }
  return g
}

interface Slot {
  mesh: THREE.InstancedMesh
  n: number
  cap: number
}
/** Mỗi loại hình chỉ vẽ một lần dù có trăm cái. Mỗi khung (hoặc mỗi lần bày lại): begin, put..., end. */
export class Pool {
  root = new THREE.Group()
  private slots = new Map<string, Slot>()
  shadow: boolean
  constructor(shadow = true) {
    this.shadow = shadow
  }
  begin() {
    for (const s of this.slots.values()) s.n = 0
  }
  put(key: string, gen: () => THREE.BufferGeometry | Kit, m: THREE.Matrix4, mat: THREE.Material = MAT, colors?: Float32Array) {
    let s = this.slots.get(key)
    if (!s || s.n >= s.cap) s = this.grow(key, gen, mat, s)
    s.mesh.setMatrixAt(s.n, m)
    if (colors) SLOTS.forEach((a, i) => (s!.mesh.geometry.getAttribute(a) as THREE.InstancedBufferAttribute).setXYZ(s!.n, colors[i * 3]!, colors[i * 3 + 1]!, colors[i * 3 + 2]!))
    return s.n++
  }
  private grow(key: string, gen: () => THREE.BufferGeometry | Kit, mat: THREE.Material, old?: Slot): Slot {
    const cap = old ? old.cap * 2 : 8
    let g = geoOf(key, gen)
    if (mat === PEOPLE) {
      // màu riêng từng người nằm trong lưới, nên mỗi kho cần một bản vỏ; dữ liệu đỉnh vẫn dùng chung
      const c = new THREE.BufferGeometry()
      for (const [n, a] of Object.entries(g.attributes)) c.setAttribute(n, a)
      c.setIndex(g.index)
      for (const a of SLOTS) {
        const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage)
        if (old) (b.array as Float32Array).set((old.mesh.geometry.getAttribute(a) as THREE.InstancedBufferAttribute).array as Float32Array)
        c.setAttribute(a, b)
      }
      g = c
    }
    const mesh = new THREE.InstancedMesh(g, mat, cap)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    const lit = mat === MAT || mat === PEOPLE || mat === GLOW || mat === WINDOW
    mesh.castShadow = this.shadow && lit
    mesh.receiveShadow = lit
    if (old) {
      ;(mesh.instanceMatrix.array as Float32Array).set(old.mesh.instanceMatrix.array as Float32Array)
      this.drop(old)
    }
    const s = { mesh, n: old?.n ?? 0, cap }
    this.slots.set(key, s)
    this.root.add(mesh)
    return s
  }
  end() {
    for (const s of this.slots.values()) {
      s.mesh.count = s.n
      s.mesh.visible = s.n > 0
      if (!s.n) continue
      s.mesh.instanceMatrix.clearUpdateRanges()
      s.mesh.instanceMatrix.addUpdateRange(0, s.n * 16)
      s.mesh.instanceMatrix.needsUpdate = true
      if (s.mesh.material === PEOPLE)
        for (const a of SLOTS) {
          const b = s.mesh.geometry.getAttribute(a) as THREE.InstancedBufferAttribute
          b.clearUpdateRanges()
          b.addUpdateRange(0, s.n * 3)
          b.needsUpdate = true
        }
    }
  }
  private drop(s: Slot) {
    this.root.remove(s.mesh)
    if (s.mesh.material === PEOPLE) for (const a of SLOTS) s.mesh.geometry.deleteAttribute(a)
    s.mesh.dispose()
  }
  /** Bỏ hẳn những hình không còn dùng có tên bắt đầu bằng `prefix` để bộ nhớ không phình ra */
  prune(prefix: string) {
    for (const [key, s] of this.slots) {
      if (s.n || !key.startsWith(prefix)) continue
      this.drop(s)
      this.slots.delete(key)
      geos.get(key)?.dispose()
      geos.delete(key)
    }
  }
}

/** Ma trận đặt vật: chỗ, hướng quanh trục đứng, tỉ lệ */
export function at(x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1, out = new THREE.Matrix4()) {
  const [a, b, c] = typeof s === 'number' ? [s, s, s] : s
  return out.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(a, b, c))
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}
/** Chất liệu dùng chung cả trò chơi, không bao giờ hủy */
export const KEEP = new Set<THREE.Material>([MAT, GLOW, WINDOW, PEOPLE, CLEAR, FLAT])
/** Gỡ khỏi cảnh và trả bộ nhớ. Lưới dùng chung (geoOf) và chất liệu trong KEEP thì giữ lại. */
export function free(o: THREE.Object3D) {
  o.removeFromParent()
  const shared = new Set(geos.values())
  o.traverse((x) => {
    const m = x as THREE.Mesh
    if (m.geometry && !shared.has(m.geometry)) m.geometry.dispose()
    const mat = m.material as THREE.MeshBasicMaterial | undefined
    if (mat && !KEEP.has(mat)) {
      mat.map?.dispose()
      mat.dispose()
    }
  })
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
