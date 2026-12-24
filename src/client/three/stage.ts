/** Sân khấu: một bộ vẽ WebGL dùng chung cho quán và thành phố, camera, ánh sáng theo giờ, chất lượng tự điều chỉnh. */
import * as THREE from 'three'
import { GLOW, WINDOW } from './kit.ts'

export type Quality = 'thap' | 'vua' | 'cao'
export const QUALITY_NAMES: Record<Quality, string> = { thap: 'Thấp', vua: 'Vừa', cao: 'Cao' }
/** dpr: độ phân giải tối đa, shadow: cỡ bản đồ bóng (0 là không đổ bóng), crowd: mật độ người xe trang trí */
export const QUALITY: Record<Quality, { dpr: number; shadow: number; crowd: number; lamps: boolean }> = {
  thap: { dpr: 1, shadow: 0, crowd: 0.35, lamps: false },
  vua: { dpr: 1.25, shadow: 1024, crowd: 0.7, lamps: true },
  cao: { dpr: 2, shadow: 2048, crowd: 1, lamps: true },
}

// ---------- camera ----------

const ELEV = 0.6
export class Rig {
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400)
  /** góc đang có và góc muốn tới */
  a = Math.PI / 4
  ta = Math.PI / 4
  z = 1
  tz = 1
  at = new THREE.Vector3()
  to = new THREE.Vector3()
  /** bề rộng và bề cao cảnh cần thấy hết khi phóng 1 lần */
  span = { w: 14, h: 10 }
  max = 4
  min = 0.7
  /** không cho kéo khung nhìn ra xa hơn mức này */
  reach = 6
  insets = { top: 0, right: 0, bottom: 0, left: 0 }
  size = { w: 1, h: 1 }
  /** đơn vị thế giới trên một điểm ảnh */
  unit = 0.01
  still = false
  elev = ELEV
  step(dt: number) {
    const k = this.still ? 1 : 1 - Math.exp(-dt * 9)
    this.a += (this.ta - this.a) * k
    this.z += (this.tz - this.z) * k
    this.at.lerp(this.to, k)
    this.place()
  }
  place() {
    const { w, h } = this.size
    const i = this.insets
    const [aw, ah] = [Math.max(80, w - i.left - i.right), Math.max(80, h - i.top - i.bottom)]
    const u = (this.unit = Math.max(this.span.w / aw, this.span.h / ah) / this.z)
    const [cx, cy] = [((i.right - i.left) / 2) * u, ((i.bottom - i.top) / 2) * u]
    const c = this.cam
    c.left = (-w / 2) * u + cx
    c.right = (w / 2) * u + cx
    c.top = (h / 2) * u - cy
    c.bottom = (-h / 2) * u - cy
    c.updateProjectionMatrix()
    const d = 120
    c.position.set(this.at.x + Math.sin(this.a) * Math.cos(this.elev) * d, this.at.y + Math.sin(this.elev) * d, this.at.z + Math.cos(this.a) * Math.cos(this.elev) * d)
    c.lookAt(this.at)
    c.updateMatrixWorld()
  }
  zoom(f: number) {
    this.tz = Math.min(this.max, Math.max(this.min, this.tz * f))
    if (this.tz <= 1) this.to.multiplyScalar(Math.max(0, (this.tz - this.min) / (1 - this.min)))
  }
  /** Xoay một nấc 90° */
  turn(dir: number) {
    this.ta = this.snapped(this.ta) + (dir * Math.PI) / 2
  }
  private snapped(a: number) {
    return Math.round((a - Math.PI / 4) / (Math.PI / 2)) * (Math.PI / 2) + Math.PI / 4
  }
  snap() {
    this.ta = this.snapped(this.ta)
  }
  spin(px: number) {
    this.ta -= px * 0.008
    this.a = this.ta
  }
  /** Kéo khung nhìn theo ngón tay */
  pan(px: number, py: number) {
    const u = this.unit
    const [s, c] = [Math.sin(this.a), Math.cos(this.a)]
    const [r, f] = [-px * u, (-py * u) / Math.sin(this.elev)]
    this.to.x = clamp(this.to.x + c * r + s * f, this.reach)
    this.to.z = clamp(this.to.z - s * r + c * f, this.reach)
    this.at.copy(this.to)
  }
  /** Hướng từ cảnh về phía camera trên mặt đất, dùng để ẩn tường chắn phía trước */
  front(nx: number, nz: number) {
    return nx * Math.sin(this.a) + nz * Math.cos(this.a)
  }
}
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))

// ---------- ánh sáng ----------

interface Light { sky: number; gnd: number; hi: number; sun: number; si: number; dir: [number, number, number]; glow: number; lamp: number }
const KEYS: [number, Light][] = [
  [0, { sky: 0x8fa0d8, gnd: 0x5d5573, hi: 1.25, sun: 0xa9b8f0, si: 0.8, dir: [5, 11, 7], glow: 0.95, lamp: 12 }],
  [5, { sky: 0x9fb0dc, gnd: 0x6d6580, hi: 1.35, sun: 0xb9c0f0, si: 0.8, dir: [5, 11, 7], glow: 0.9, lamp: 10 }],
  [6.5, { sky: 0xffe9cf, gnd: 0xd0b598, hi: 2.1, sun: 0xffd9a8, si: 1.8, dir: [8, 8, 5], glow: 0.25, lamp: 2 }],
  [8.5, { sky: 0xfffaf1, gnd: 0xe2d6c2, hi: 2.35, sun: 0xfff4e0, si: 2.0, dir: [4, 11, 6.5], glow: 0.03, lamp: 0 }],
  [14.5, { sky: 0xfffaf1, gnd: 0xe2d6c2, hi: 2.35, sun: 0xfff4e0, si: 2.0, dir: [-4, 11, 6.5], glow: 0.03, lamp: 0 }],
  [17, { sky: 0xffe3c4, gnd: 0xc79a78, hi: 2.0, sun: 0xffb066, si: 2.4, dir: [-9, 6.5, 6], glow: 0.35, lamp: 3 }],
  [18.6, { sky: 0xc9a8c0, gnd: 0x8a6a78, hi: 1.55, sun: 0xffa88a, si: 1.3, dir: [-7, 8, 7], glow: 0.8, lamp: 9 }],
  [20, { sky: 0x8fa0d8, gnd: 0x5d5573, hi: 1.25, sun: 0xa9b8f0, si: 0.8, dir: [5, 11, 7], glow: 0.95, lamp: 12 }],
  [24, { sky: 0x8fa0d8, gnd: 0x5d5573, hi: 1.25, sun: 0xa9b8f0, si: 0.8, dir: [5, 11, 7], glow: 0.95, lamp: 12 }],
]
const BG: [number, string, string][] = [
  [0, '#46507c', '#252b4b'], [5, '#5a6492', '#3a406a'], [6.5, '#fbe6cb', '#efc9a0'], [8.5, '#f7f1e2', '#e9dfc8'], [15, '#f7f1e2', '#e9dfc8'], [17, '#fbe3c4', '#efbd94'], [18.6, '#b79ab0', '#6d5a86'], [20, '#46507c', '#252b4b'], [24, '#46507c', '#252b4b'],
]
export class Lights {
  hemi = new THREE.HemisphereLight()
  sun = new THREE.DirectionalLight()
  /** hai bóng đèn vàng trong quán, ngoài quán thì tắt */
  lamps = [0, 1].map(() => new THREE.PointLight('#ffb25e', 0, 9, 1.5))
  constructor(scene: THREE.Scene, reach: number) {
    this.sun.castShadow = true
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.radius = 4
    this.resize(reach)
    scene.add(this.hemi, this.sun, this.sun.target, ...this.lamps)
  }
  /** reach: nửa bề rộng vùng có bóng */
  resize(reach: number) {
    if (reach === this.reach) return
    this.reach = reach
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 6 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.dist = reach * 2.6
  }
  private dist = 30
  private reach = 0
  quality(shadow: number, lamps: boolean) {
    for (const l of this.lamps) l.visible = lamps
    this.sun.castShadow = shadow > 0
    if (shadow && this.sun.shadow.mapSize.x !== shadow) {
      this.sun.shadow.mapSize.set(shadow, shadow)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
    }
  }
  private wait = 0
  private spot = new THREE.Vector3()
  /** Vùng bóng đi theo chỗ đang nhìn. `dt` khác null: tính lại bóng thưa thôi */
  follow(at: THREE.Vector3, dt: number | null) {
    const s = this.sun.shadow
    s.autoUpdate = dt === null
    if (dt === null) this.spot.set(0, 0, 0)
    else {
      const g = this.reach / 5
      T3.set(Math.round(at.x / g) * g, 0, Math.round(at.z / g) * g)
      this.wait -= dt
      if (!T3.equals(this.spot) || this.wait <= 0 || this.reach !== this.was) {
        this.spot.copy(T3)
        this.was = this.reach
        this.wait = 0.5
        s.needsUpdate = true
      }
    }
    this.sun.target.position.copy(this.spot)
    this.sun.position.add(this.spot)
  }
  private was = 0
  hour(h: number, indoor: boolean) {
    let i = 1
    while (i < KEYS.length - 1 && KEYS[i]![0] < h) i++
    const [h0, a] = KEYS[i - 1]!
    const [h1, b] = KEYS[i]!
    const f = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)))
    const m = (x: number, y: number) => x + (y - x) * f
    this.hemi.color.setHex(a.sky).lerp(T.setHex(b.sky), f)
    this.hemi.groundColor.setHex(a.gnd).lerp(T.setHex(b.gnd), f)
    this.hemi.intensity = m(a.hi, b.hi)
    this.sun.color.setHex(a.sun).lerp(T.setHex(b.sun), f)
    this.sun.intensity = m(a.si, b.si)
    this.sun.position.set(m(a.dir[0], b.dir[0]), m(a.dir[1], b.dir[1]), m(a.dir[2], b.dir[2])).normalize().multiplyScalar(this.dist)
    GLOW.emissiveIntensity = m(a.glow, b.glow)
    WINDOW.emissiveIntensity = Math.max(0, GLOW.emissiveIntensity - 0.12) * 0.85
    for (const l of this.lamps) l.intensity = indoor ? m(a.lamp, b.lamp) : 0
  }
}
const T = new THREE.Color()
const T3 = new THREE.Vector3()

// ---------- sân khấu ----------

export interface Point { x: number; y: number }
/** Mọi cảnh nằm chung một THREE.Scene với một bộ đèn; vật liệu dùng chung nên không được tách nhiều cảnh */
export interface View {
  root: THREE.Group
  rig: Rig
  /** nửa bề rộng vùng có bóng đổ */
  reach: number
  /** hai bóng đèn trong nhà, nếu cảnh có dùng */
  lamps?: [number, number, number, number][]
  /** dt: giây thật từ khung trước */
  frame(dt: number): void
  quality(q: (typeof QUALITY)[Quality]): void
  tap(p: Point): void
  /** trả về true nếu cảnh giữ lấy cú kéo này (dời đồ đạc) */
  grab?(p: Point): boolean
  drag?(p: Point): void
  release?(): void
  /** lớp chữ nằm đè lên cảnh */
  overlay?: HTMLElement
  /** cảnh gần như đứng yên: chỉ tính lại bóng vài lần mỗi giây */
  slowShadow?: boolean
  /** kéo bằng một ngón là di chuyển thay vì xoay */
  panFirst?: boolean
}
export interface FrameStats { fps: number; worst: number; calls: number; triangles: number; geometries: number; textures: number; quality: Quality; scale: number }

export class Stage {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  lights = new Lights(this.scene, 12)
  el: HTMLElement
  view: View | null = null
  hour = 9
  quality: Quality = 'vua'
  auto = true
  onQuality: (q: Quality) => void = () => {}
  /** việc làm thêm mỗi khung: chụp ảnh món ăn... */
  extra: ((s: Stage) => boolean) | null = null
  stats: FrameStats = { fps: 0, worst: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, quality: 'vua', scale: 1 }
  private views: View[] = []
  private scale = 1
  private last = 0
  private times: number[] = []
  private slow = 0
  private bg = ''
  private veil: HTMLElement
  private turning: ReturnType<typeof setTimeout> | undefined

  constructor(el: HTMLElement) {
    this.el = el
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.info.autoReset = false
    el.append(this.renderer.domElement)
    this.veil = document.createElement('div')
    this.veil.id = 'veil'
    el.append(this.veil)
    this.input()
    addEventListener('resize', () => this.resize())
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault())
    this.renderer.setAnimationLoop((t) => this.loop(t))
  }
  add(v: View) {
    this.views.push(v)
    v.root.visible = false
    this.scene.add(v.root)
    if (v.overlay) {
      v.overlay.hidden = true
      this.veil.before(v.overlay)
    }
    v.quality(QUALITY[this.quality])
    this.resize()
  }
  /** Chuyển cảnh: màn mờ che lúc đổi, có thể phóng vào trước */
  show(v: View, fade = 0) {
    // lệnh mới nhất thắng: bỏ lần chuyển cảnh đang chờ, để bấm nhanh không bị kẹt ở cảnh cũ
    clearTimeout(this.turning)
    if (this.view === v || !fade || !this.view) {
      this.view = v
      this.veil.classList.remove('on')
      return
    }
    this.veil.classList.add('on')
    this.turning = setTimeout(() => {
      this.view = v
      this.last = 0
      setTimeout(() => this.veil.classList.remove('on'), 60)
    }, fade)
  }
  setQuality(q: Quality, auto: boolean) {
    this.auto = auto
    if (!auto) this.scale = 1
    this.quality = q
    this.lights.quality(QUALITY[q].shadow, QUALITY[q].lamps)
    for (const v of this.views) v.quality(QUALITY[q])
    this.times = []
    this.resize()
    this.onQuality(q)
  }
  resize() {
    const [w, h] = [innerWidth, innerHeight]
    const r = this.renderer
    r.setPixelRatio(Math.min(devicePixelRatio || 1, QUALITY[this.quality].dpr) * this.scale)
    r.setSize(w, h)
    for (const v of this.views) v.rig.size = { w, h }
  }
  private loop(t: number) {
    const ms = this.last ? t - this.last : 16
    this.last = t
    const v = this.view
    if (!v) return
    const dt = Math.min(ms, 1200) / 1000
    const busy = this.extra?.(this) ?? false
    for (const x of this.views) {
      x.root.visible = x === v
      if (x.overlay) x.overlay.hidden = x !== v
    }
    v.rig.step(Math.min(dt, 0.1))
    this.lights.resize(v.reach)
    this.lights.hour(this.hour, !!v.lamps)
    this.lights.follow(v.rig.at, v.slowShadow ? dt : null)
    v.lamps?.forEach(([x, y, z, d], i) => {
      const l = this.lights.lamps[i]!
      l.position.set(x, y, z)
      l.distance = d
    })
    v.frame(dt)
    this.renderer.info.reset()
    this.renderer.render(this.scene, v.rig.cam)
    this.backdrop()
    if (!busy) this.measure(ms)
  }
  private backdrop() {
    let i = 1
    while (i < BG.length - 1 && BG[i]![0] < this.hour) i++
    const [a, b] = [BG[i - 1]!, BG[i]!]
    const f = Math.min(1, Math.max(0, (this.hour - a[0]) / (b[0] - a[0])))
    const m = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), Math.round(f * 40) / 40).getStyle()
    const key = `${m(a[1], b[1])}|${m(a[2], b[2])}`
    if (key === this.bg) return
    this.bg = key
    const [c1, c2] = key.split('|')
    this.el.style.background = `radial-gradient(circle at 50% 38%, ${c1}, ${c2})`
  }
  private measure(ms: number) {
    if (document.hidden || ms > 400) {
      this.times = []
      return
    }
    this.times.push(ms)
    if (this.times.length < 90) return
    const s = [...this.times].sort((a, b) => a - b)
    const avg = s.reduce((a, b) => a + b, 0) / s.length
    const i = this.renderer.info
    this.stats = { fps: 1000 / avg, worst: 1000 / s[Math.floor(s.length * 0.98)]!, calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, quality: this.quality, scale: this.scale }
    this.times = []
    if (!this.auto) return
    // chậm hai lượt đo liền (chừng 3 giây trở lên) mới hạ, để một cú giật không làm xấu hình
    this.slow = avg > 25 ? this.slow + 1 : 0
    if (this.slow < 2) return
    this.slow = 0
    if (this.scale > 0.75) {
      this.scale *= 0.85
      this.resize()
    } else if (this.quality !== 'thap') {
      this.scale = 1
      this.setQuality(this.quality === 'cao' ? 'vua' : 'thap', true)
    }
  }

  // ---------- chuột và cảm ứng ----------

  private input() {
    const el = this.renderer.domElement
    el.style.touchAction = 'none'
    const down = new Map<number, Point>()
    let mode: '' | 'xoay' | 'dichuyen' | 'giu' = ''
    let moved = 0
    let pinch = 0
    let twist = 0
    const pt = (e: PointerEvent): Point => ({ x: e.clientX, y: e.clientY })
    const two = () => {
      const [a, b] = [...down.values()] as [Point, Point]
      return { d: Math.hypot(a.x - b.x, a.y - b.y), t: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }
    let mid = { x: 0, y: 0 }
    el.addEventListener('contextmenu', (e) => e.preventDefault())
    el.addEventListener('pointerdown', (e) => {
      const v = this.view
      if (!v) return
      el.setPointerCapture(e.pointerId)
      down.set(e.pointerId, pt(e))
      if (down.size === 1) {
        moved = 0
        const other = e.button === 2 || e.button === 1 || e.shiftKey
        // phóng to thì kéo để di chuyển, nhìn toàn cảnh thì kéo để xoay; chuột phải làm việc còn lại
        const panning = (v.panFirst || v.rig.tz > 1.25) !== other
        mode = !other && v.grab?.(pt(e)) ? 'giu' : panning ? 'dichuyen' : 'xoay'
      } else if (down.size === 2) {
        if (mode === 'giu') v.release?.()
        const g = two()
        pinch = g.d
        twist = g.t
        mid = g
        moved = 99
      }
    })
    el.addEventListener('pointermove', (e) => {
      const v = this.view
      const was = down.get(e.pointerId)
      if (!v || !was) return
      const now = pt(e)
      down.set(e.pointerId, now)
      if (down.size === 2) {
        const g = two()
        v.rig.zoom(g.d / Math.max(10, pinch))
        let dt = g.t - twist
        dt = Math.atan2(Math.sin(dt), Math.cos(dt))
        v.rig.ta += dt
        v.rig.a = v.rig.ta
        v.rig.pan(g.x - mid.x, g.y - mid.y)
        pinch = g.d
        twist = g.t
        mid = g
        return
      }
      const [dx, dy] = [now.x - was.x, now.y - was.y]
      moved += Math.abs(dx) + Math.abs(dy)
      if (mode === 'giu') return v.drag?.(now)
      if (moved < 7) return
      if (mode === 'xoay') v.rig.spin(dx)
      else v.rig.pan(dx, dy)
    })
    const up = (e: PointerEvent) => {
      const v = this.view
      const had = down.delete(e.pointerId)
      if (!v || !had) return
      if (down.size) {
        mode = 'dichuyen'
        return
      }
      if (mode === 'giu') v.release?.()
      else if (moved < 7 && e.type === 'pointerup') v.tap(pt(e))
      v.rig.snap()
      mode = ''
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', (e) => {
      e.preventDefault()
      this.view?.rig.zoom(e.deltaY > 0 ? 0.88 : 1.14)
    }, { passive: false })
  }
}

const RAY = new THREE.Raycaster()
const PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
/** Điểm trên mặt đất (hoặc mặt phẳng cho trước) dưới con trỏ */
export function pick(rig: Rig, p: Point, plane = PLANE) {
  RAY.setFromCamera(new THREE.Vector2((p.x / rig.size.w) * 2 - 1, 1 - (p.y / rig.size.h) * 2), rig.cam)
  return RAY.ray.intersectPlane(plane, new THREE.Vector3())
}
/** Vị trí trên màn hình của một điểm trong cảnh */
export function project(rig: Rig, x: number, y: number, z: number): Point {
  const v = new THREE.Vector3(x, y, z).project(rig.cam)
  return { x: ((v.x + 1) / 2) * rig.size.w, y: ((1 - v.y) / 2) * rig.size.h }
}
export function webglOk() {
  try {
    const c = document.createElement('canvas')
    const g = c.getContext('webgl2')
    g?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!g
  } catch {
    return false
  }
}
