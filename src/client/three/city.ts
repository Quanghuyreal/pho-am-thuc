/** Thành phố 3D thu nhỏ: 256 lô đất, nhà phố dựng theo khu, xe cộ và khách đi lại ở chỗ đang nhìn gần. */
import * as THREE from 'three'
import { CONFIG } from '../../shared/config.ts'
import { isSnack } from '../../shared/data/dishes.ts'
import { num } from '../../shared/format.ts'
import { SIZE_NAMES } from '../../shared/rules/land.ts'
import type { WalkerView } from '../../shared/protocol.ts'
import type { ClientView, LotView } from '../../shared/view.ts'
import { Rain, umbrella, umbrellaColor, wetGround } from './decor.ts'
import { gavelSvg, iconSvg } from '../ui/icons.ts'
import { layerRange, LAYERS, rampColor, type LayerId } from '../ui/layers.ts'
import { COLORS, FONTS, PLAYER_STYLES, ZONE_COLORS } from '../theme.ts'
import * as H from './houses.ts'
import { free, GLOW, Kit, MAT, Pool, WINDOW, at, geoOf, seeded } from './kit.ts'
import { bubbleMat, Marks } from './marks.ts'
import { Body, type CharKind } from './people.ts'
import { C, mix, wire } from './props.ts'
import { pick, project, Rig, type Point, type QUALITY, type Quality, type View } from './stage.ts'

const N = CONFIG.land.size
const LOT = 2.4
const [ALLEY, YARD, STREET, AVENUE, RIVER] = [1.3, 1.6, 1.9, 3.1, 4.7]
const EDGE = 1.6
const RING = 7

/** Sơ đồ phố của một ván: chỗ các cột, hàng lô và lòng đường */
interface Plan {
  xs: number[]
  zs: number[]
  /** tim đường dọc và ngang, kèm bề rộng */
  vx: { c: number; w: number }[]
  hz: { c: number; w: number }[]
  river: number
  X: number
  Z: number
}
function makePlan(seed: number): Plan {
  const riverRow = seed % 2 ? 3 : 11
  const axis = (gap: (i: number) => [number, boolean]) => {
    const p: number[] = []
    const st: { c: number; w: number; i: number }[] = []
    let x = LOT / 2
    for (let i = 0; i < N; i++) {
      p.push(x)
      const [g, road] = gap(i)
      if (i < N - 1 && road) st.push({ c: x + LOT / 2 + g / 2, w: g, i })
      x += LOT + g
    }
    const half = (p[N - 1]! + LOT / 2) / 2
    return { p: p.map((v) => v - half), st: st.map((s) => ({ ...s, c: s.c - half })), half }
  }
  const x = axis((i) => (i % 4 === 3 ? [i === 7 ? AVENUE : STREET, true] : [ALLEY, false]))
  const z = axis((j) => (j % 2 === 1 ? [j === riverRow ? RIVER : j === 7 ? AVENUE : STREET, true] : [YARD, false]))
  const river = z.st.find((s) => s.i === riverRow)!.c
  const hz = z.st.flatMap((s) => (s.i === riverRow ? [{ c: s.c - 1.75, w: 1.2 }, { c: s.c + 1.75, w: 1.2 }] : [{ c: s.c, w: s.w }]))
  return {
    xs: x.p, zs: z.p, river, X: x.half, Z: z.half,
    vx: [{ c: -x.half - EDGE / 2, w: EDGE }, ...x.st, { c: x.half + EDGE / 2, w: EDGE }],
    hz: [{ c: -z.half - EDGE / 2, w: EDGE }, ...hz, { c: z.half + EDGE / 2, w: EDGE }],
  }
}
/** Hàng chẵn quay mặt về phía -z, hàng lẻ về +z, luôn nhìn ra đường */
const facing = (l: { y: number }) => (l.y % 2 ? 0 : Math.PI)

interface Slot {
  gap: H.Gap
  x: number
  z: number
  ry: number
  /** lô kề bên, quyết định khu và độ sầm uất */
  lot: number
  key: string
  rank: number
  r: number
}
interface Prop {
  kind: string
  x: number
  z: number
  ry: number
  len?: number
}
interface Lane {
  alongX: boolean
  c: number
  dir: 1 | -1
}
interface Actor {
  lane: Lane
  s: number
  v: number
  car: string
  body: Body | null
}
interface Walk extends WalkerView {
  body: Body
}
const FADED = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false })
const CARS = ['#d9432f', '#4f8fc9', '#f2a922', '#fbf8f0', '#4c8c4a', '#8f6fc0']
const M4 = new THREE.Matrix4()
const COL = new THREE.Color()
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Kiểu nhà hàng trên bản đồ lớn dần theo cấp và danh hiệu */
const tierOf = (s: NonNullable<LotView['shop']>) => (s.recognized ? 4 : s.level >= 10 ? 3 : s.level >= 5 ? 2 : 1)
const picture = (svg: string) => {
  const i = new Image()
  i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  return i
}

export class CityScene implements View {
  root = new THREE.Group()
  rig = new Rig()
  overlay = document.createElement('canvas')
  slowShadow = true
  reduceMotion = false
  layer: LayerId | null = null
  onSelect: (lot: number) => void = () => {}

  private plan: Plan | null = null
  private view: ClientView | null = null
  private seed = -1
  private ground: THREE.Object3D | null = null
  private still = new Pool()
  private moving = new Pool(false)
  private marks = new Marks()
  private plates!: THREE.InstancedMesh
  private rims!: THREE.InstancedMesh
  private slots: Slot[] = []
  private props: Prop[] = []
  private lanes: { car: Lane[]; foot: Lane[] } = { car: [], foot: [] }
  private actors: Actor[] = []
  private walks = new Map<number, Walk>()
  private speed = 0
  private crowdLevel = 0.7
  private selected: number | null = null
  private key = ''
  private stamp = 0
  private drawn = ''
  private looks: string[] = []
  /** ngắm thử mặt tiền chưa mua, chỉ hiện trên máy này */
  preview: { lot: number; facade: string } | null = null
  rain = false
  private drops = new Rain(700)
  private wet: THREE.Object3D | null = null
  private pops = new Map<number, number>()
  private bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; c: string }[] = []
  private t = 0
  private near = 0
  private rnd = Math.random
  private icons = PLAYER_STYLES.map((p) => picture(iconSvg(p.color, p.icon, 40)))
  private gavel = picture(gavelSvg())

  constructor() {
    Object.assign(this.rig, { elev: 0.68, max: 13, min: 0.8, reach: 34, span: { w: 92, h: 62 } })
    this.root.add(this.still.root, this.moving.root, this.marks.root, this.drops.root)
    this.overlay.className = 'labels'
    const plate = () => new Kit().box(1, 1, 1, '#ffffff', 0, 0, 0, { r: 0 }).geo()
    const mk = (cast: boolean) => {
      const m = new THREE.InstancedMesh(plate(), new THREE.MeshLambertMaterial({ vertexColors: true }), N * N)
      m.frustumCulled = false
      m.receiveShadow = true
      m.castShadow = cast
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 3), 3)
      this.root.add(m)
      return m
    }
    this.rims = mk(false)
    this.plates = mk(false)
  }
  /** vùng đổ bóng thu lại khi nhìn gần để bóng nét hơn */
  get reach() {
    return this.rig.z < 1.7 ? 46 : this.rig.z < 3.6 ? 26 : 14
  }
  setInsets(i: Partial<Rig['insets']>) {
    Object.assign(this.rig.insets, i)
  }
  quality(q: (typeof QUALITY)[Quality]) {
    this.crowdLevel = q.crowd
    this.stamp++
  }

  // ---------- dựng thành phố ----------

  /** Dựng sẵn mọi hình của ván này, báo tiến độ 0..1 */
  async prepare(v: ClientView, step: (f: number) => void) {
    // mã ván không gửi về máy khách; phố xá suy từ mật độ các lô, vốn sinh ra từ chính mã ấy
    let h = 7
    for (const l of v.lots) h = (Math.imul(h, 31) + Math.round(l.income * 7) + l.zone.length) >>> 0
    if (h === this.seed) {
      step(1)
      return this.apply(v)
    }
    this.view = v
    this.layout(h, v)
    const keys = [...new Set(this.slots.map((s) => s.key))]
    const jobs: (() => unknown)[] = keys.map((k) => () => {
      const g = H.house(k)
      geoOf(`nha:${k}`, g.body)
      if (g.win) geoOf(`cua:${k}`, g.win)
      if (g.glow) geoOf(`den:${k}`, g.glow)
    })
    jobs.push(() => this.paintGround())
    let last = performance.now()
    for (let i = 0; i < jobs.length; i++) {
      jobs[i]!()
      if (performance.now() - last < 14) continue
      step((i + 1) / jobs.length)
      await new Promise((r) => setTimeout(r))
      last = performance.now()
    }
    step(1)
    this.apply(v)
  }
  private layout(seed: number, v: ClientView) {
    this.seed = seed
    this.rnd = seeded(seed + 11)
    const r = this.rnd
    const p = (this.plan = makePlan(seed))
    this.slots = []
    this.props = []
    const zone = (id: number) => v.lots[id]!.zone
    const put = (gap: H.Gap, x: number, z: number, ry: number, lot: number) => {
      const [a, b] = [r(), r()]
      this.slots.push({ gap, x, z, ry, lot, key: H.houseFor(zone(lot), gap, a, b), rank: r(), r: r() })
    }
    const mid = (a: number, b: number) => (a + b) / 2
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const id = y * N + x
        const ry = facing({ y })
        if (x % 4 !== 3) put('hem', mid(p.xs[x]!, p.xs[x + 1]!), p.zs[y]!, ry, r() < 0.5 ? id : id + 1)
        if (y % 2 === 0) {
          put('sau', p.xs[x]!, mid(p.zs[y]!, p.zs[y + 1]!), r() < 0.5 ? 0 : Math.PI, r() < 0.5 ? id : id + N)
          if (x % 4 !== 3) put('tam', mid(p.xs[x]!, p.xs[x + 1]!), mid(p.zs[y]!, p.zs[y + 1]!), r() < 0.5 ? 0 : Math.PI, id + (r() < 0.5 ? 1 : 0) + (r() < 0.5 ? N : 0))
        }
        // đồ phố trước mặt mỗi lô, sát mép đường
        const f = (y % 2 ? 1 : -1) * (LOT / 2 + 0.16)
        const side = x % 4 === 0 ? -1 : 1
        this.props.push({ kind: `cay:${Math.floor(r() * 4)}`, x: p.xs[x]! + side * 1.02, z: p.zs[y]! + f, ry: r() * 6 })
        if (x % 4 === 1) this.props.push({ kind: 'den', x: p.xs[x]! + 1.85, z: p.zs[y]! + f, ry: y % 2 ? -Math.PI / 2 : Math.PI / 2 })
        else if (r() < 0.13) this.props.push({ kind: 'hangrong', x: p.xs[x]! - side * 0.8, z: p.zs[y]! + f * 1.1, ry })
        else if (r() < 0.07) this.props.push({ kind: 'tram', x: p.xs[x]!, z: p.zs[y]! + f * 1.12, ry })
        else if (zone(id) === 'sinhVien' && r() < 0.4) this.props.push({ kind: 'xedap', x: p.xs[x]! + side * 0.3, z: p.zs[y]! + f * 1.02, ry })
      }
    // dây điện chạy dọc các đường ngang, không đi qua đại lộ
    for (const s of p.hz) {
      if (s.w > STREET) continue
      const z = s.c + s.w / 2 - 0.12
      for (let i = 0; i < 12; i++) {
        const x = -p.X + (p.X / 6) * (i + 0.5)
        this.props.push({ kind: 'cot', x, z, ry: Math.PI / 2 })
        if (i < 11) this.props.push({ kind: 'day', x, z, ry: 0, len: p.X / 6 })
      }
    }
    // ruộng vườn bao quanh thành phố
    const [ox, oz] = [p.X + EDGE, p.Z + EDGE]
    const far = ['ruong:0', 'ruong:1', 'ruong:0', 'lumCay:0', 'nhaTon:1', 'ao:0', 'lumCay:2', 'rom:0']
    for (let ring = 0; ring < 2; ring++)
      for (const alongX of [true, false]) {
        const len = alongX ? ox + 4 : oz
        for (let s = -len + 1.4; s < len; s += 2.7)
          for (const k of [-1, 1]) {
            const d = k * ((alongX ? oz : ox) + 1.5 + ring * 2.2)
            const [x, z] = alongX ? [s, d] : [d, s]
            if (Math.abs(z - p.river) < 2.2) continue
            const key = far[Math.floor(r() * far.length)]!
            this.slots.push({ gap: 'sau', x, z, ry: 0, lot: -1, key, rank: 0, r: r() })
          }
      }
    const lane = (alongX: boolean, c: number, dir: 1 | -1): Lane => ({ alongX, c, dir })
    this.lanes = {
      car: [...p.vx.flatMap((s) => [lane(false, s.c + s.w * 0.17, 1), lane(false, s.c - s.w * 0.17, -1)]), ...p.hz.flatMap((s) => [lane(true, s.c + s.w * 0.17, -1), lane(true, s.c - s.w * 0.17, 1)])],
      foot: [...p.vx.flatMap((s) => [lane(false, s.c + s.w / 2 - 0.1, 1), lane(false, s.c - s.w / 2 + 0.1, -1)]), ...p.hz.flatMap((s) => [lane(true, s.c + s.w / 2 - 0.1, -1), lane(true, s.c - s.w / 2 + 0.1, 1)])],
    }
    this.actors = []
    this.walks.clear()
    this.looks = []
    this.key = ''
  }
  private paintGround() {
    const p = this.plan!
    if (this.ground) free(this.ground)
    const k = new Kit()
    const flat = { r: 0 }
    const [ox, oz] = [p.X + EDGE, p.Z + EDGE]
    const [W, D] = [(ox + RING) * 2, (oz + RING) * 2]
    k.box(W, 0.9, D, '#c99f72', 0, -1.02, 0, { r: 0.3 }).box(W - 0.1, 0.14, D - 0.1, '#b9d596', 0, -0.13, 0, flat)
    k.box(ox * 2, 0.03, oz * 2, '#b8b1a8', 0, 0, 0, flat)
    // vỉa hè từng khối 4 x 2 lô
    for (let bx = 0; bx < N; bx += 4)
      for (let by = 0; by < N; by += 2) {
        const [x0, x1] = [p.xs[bx]! - LOT / 2, p.xs[bx + 3]! + LOT / 2]
        const [z0, z1] = [p.zs[by]! - LOT / 2, p.zs[by + 1]! + LOT / 2]
        const z = this.view?.lots[(by + (by >= N / 2 ? 0 : 1)) * N + bx + 1]?.zone ?? 'khuPho'
        k.box(x1 - x0 + 0.56, 0.06, z1 - z0 + 0.56, C.curb, (x0 + x1) / 2, 0.02, (z0 + z1) / 2, flat)
        k.box(x1 - x0 + 0.46, 0.065, z1 - z0 + 0.46, { ngoaiO: '#c6d9a0', sinhVien: '#e2d6bd', khuPho: '#ecdcbc', hanhChinh: '#dadcd6', trungTam: '#dcd3d6', nhaGiau: '#cfdfb4' }[z], (x0 + x1) / 2, 0.02, (z0 + z1) / 2, flat)
      }
    // vạch đường
    const dash = (x: number, z: number, along: boolean) => k.box(along ? 0.42 : 0.045, 0.006, along ? 0.045 : 0.42, '#fff6e5', x, 0.03, z, flat)
    for (const s of p.vx) for (let z = -oz + 0.6; z < oz; z += 1.3) if (Math.abs(z - p.river) > 1.2 && !p.hz.some((q) => Math.abs(q.c - z) < q.w / 2 + 0.1)) dash(s.c, z, false)
    for (const s of p.hz) for (let x = -ox + 0.6; x < ox; x += 1.3) if (!p.vx.some((q) => Math.abs(q.c - x) < q.w / 2 + 0.1)) dash(x, s.c, true)
    // vạch sang đường ở các ngã tư lớn
    for (const s of p.vx.filter((q) => q.w === AVENUE)) for (const q of p.hz) for (let i = 0; i < 7; i++) k.box(0.2, 0.007, 0.34, '#fff6e5', s.c - 1.2 + i * 0.4, 0.03, q.c + q.w / 2 + 0.05, flat)
    // sông, bờ kè và cầu
    k.box(W + 0.04, 0.05, 2.05, '#79bccd', 0, 0, p.river, flat).box(W, 0.01, 0.12, '#a9dbe4', 0, 0.045, p.river - 0.3, flat).box(W * 0.7, 0.01, 0.08, '#a9dbe4', 3, 0.045, p.river + 0.42, flat)
    for (const s of [-1, 1]) {
      const z = p.river + s * 1.06
      let x = -W / 2
      for (const q of [...p.vx, { c: W / 2 + 1, w: 2 }]) {
        const e = q.c - q.w / 2
        k.box(e - x, 0.13, 0.12, '#d9ccb4', (e + x) / 2, 0, z, flat)
        x = q.c + q.w / 2
      }
    }
    for (const s of p.vx) {
      k.box(s.w, 0.14, 2.5, '#b8b1a8', s.c, 0, p.river, { r: 0 }).box(0.05, 0.008, 2.2, '#fff6e5', s.c, 0.14, p.river, flat)
      for (const e of [-1, 1]) {
        k.box(0.07, 0.1, 2.5, '#e7dcc6', s.c + e * (s.w / 2 - 0.04), 0.3, p.river, flat)
        for (let i = 0; i < 6; i++) k.box(0.07, 0.2, 0.07, '#e7dcc6', s.c + e * (s.w / 2 - 0.04), 0.13, p.river - 1.1 + i * 0.44, flat)
      }
    }
    // dải cây giữa đại lộ
    for (const s of p.vx.filter((q) => q.w === AVENUE)) for (let z = -oz + 2; z < oz; z += 2.2) if (Math.abs(z - p.river) > 1.8 && !p.hz.some((q) => Math.abs(q.c - z) < q.w / 2 + 0.7)) k.box(0.3, 0.1, 1.2, C.leafD, s.c, 0.03, z, { r: 0.04 }).ico(0.18, C.leaf, s.c, 0.26, z, { seg: 0 })
    const m = k.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }), false)
    this.ground = m
    this.root.add(m)
    m.matrixAutoUpdate = false
    if (this.wet) free(this.wet)
    this.wet = wetGround([{ x: 0, z: 0, w: ox * 2, d: oz * 2, y: 0.04 }], [...p.vx.flatMap((s, i) => Array.from({ length: 7 }, (_, j) => ({ x: s.c + ((i + j) % 2 ? 0.2 : -0.2) * s.w, z: -oz + 3 + j * 6.4 + (i % 3), r: 0.24 + (j % 3) * 0.08, y: 0.045 })))])
    this.root.add(this.wet)
  }
  spot(lot: number) {
    const p = this.plan!
    return { x: p.xs[lot % N]!, z: p.zs[Math.floor(lot / N)]! }
  }

  // ---------- dữ liệu ----------

  apply(v: ClientView) {
    this.view = v
    if (!this.plan) return
    // công trình vừa mọc hoặc vừa đổi chủ thì nảy lên một nhịp
    const looks = v.lots.map((l) => `${l.owner}:${l.shop ? l.shop.kind + tierOf(l.shop) + l.shop.storeys : l.building}`)
    if (this.looks.length)
      looks.forEach((k, i) => {
        if (k === this.looks[i]) return
        this.pops.set(i, this.reduceMotion ? 1 : 0)
        if (v.lots[i]!.owner === v.you) this.burst(i, false)
      })
    this.looks = looks
    this.stamp++
  }
  setWalkers(list: WalkerView[], speed: number) {
    this.speed = speed
    const keep = new Set(list.map((w) => w.id))
    for (const id of this.walks.keys()) if (!keep.has(id)) this.walks.delete(id)
    for (const w of list) {
      const old = this.walks.get(w.id)
      if (old) Object.assign(old, w)
      else this.walks.set(w.id, { ...w, body: new Body(w.type as CharKind, w.look) })
    }
  }
  /** Phóng tới một lô, hoặc xem cả thành phố nếu không chỉ định */
  look(lot: number | null, zoom = 3.4) {
    this.rig.tz = lot === null ? 1 : zoom
    if (lot === null || !this.plan) this.rig.to.set(0, 0, 0)
    else {
      const p = this.spot(lot)
      this.rig.to.set(p.x, 0, p.z)
    }
  }
  /** Bay sát vào một lô trước khi mở cửa quán; `out` thì ngược lại: đứng sát rồi lùi ra */
  dive(lot: number, out = false) {
    if (!this.plan) return
    this.look(lot, out ? 3.4 : 11)
    if (!out) return
    this.rig.z = 11
    this.rig.at.copy(this.rig.to)
  }
  select(lot: number | null) {
    this.selected = lot
    this.stamp++
    if (lot !== null && this.plan && this.rig.tz > 1.6) {
      const p = this.spot(lot)
      this.rig.to.set(p.x, 0, p.z)
    }
  }
  setLayer(id: LayerId | null) {
    this.layer = id
    this.stamp++
  }
  /** Pháo giấy trên một lô: vừa thắng đấu giá, vừa lên sao */
  burst(lot: number, big = true) {
    if (this.reduceMotion || !this.plan) return
    const p = this.spot(lot)
    for (let i = 0; i < (big ? 70 : 24); i++) {
      const [a, s] = [Math.random() * 6.28, (big ? 1.5 : 0.8) * (0.4 + Math.random())]
      this.bits.push({ x: p.x, y: 1.2, z: p.z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: (big ? 5 : 3.4) * (0.6 + Math.random() * 0.6), t: 0, c: CARS[i % CARS.length]! })
    }
  }

  // ---------- xếp hình đứng yên ----------

  private rebuild() {
    const v = this.view!
    const p = this.plan!
    const pool = this.still
    pool.begin()
    const put = (kind: string, h: H.House, m: THREE.Matrix4, faded = false) => {
      if (faded) {
        pool.put(`mo:${kind}`, h.body, m, FADED)
        return
      }
      pool.put(`nha:${kind}`, h.body, m)
      if (h.win) pool.put(`cua:${kind}`, h.win, m, WINDOW)
      if (h.glow) pool.put(`den:${kind}`, h.glow, m, GLOW)
    }
    const sel = this.selected === null ? null : this.spot(this.selected)
    const [fx, fz] = [Math.sin(this.rig.ta), Math.cos(this.rig.ta)]
    const slope = Math.tan(this.rig.elev)
    /** nhà này có đứng giữa camera và lô đang chọn không */
    const blocks = (x: number, z: number, h: number) => {
      if (!sel) return false
      const [dx, dz] = [x - sel.x, z - sel.z]
      const along = dx * fx + dz * fz
      return along > 0.4 && Math.abs(dx * fz - dz * fx) < 2.3 && h > (along - 2.1) * slope
    }
    const days = v.totalDays || 80
    const grown = 0.5 + 0.55 * Math.min(1, v.day / (days * 0.8))
    const works = new Map<number, ClientView['projects'][number]>()
    for (const q of v.projects) {
      const [x, y] = [q.lot % N, Math.floor(q.lot / N)]
      works.set((y - (y % 2)) * N + x, q)
    }
    for (const s of this.slots) {
      if (this.layer && s.lot >= 0) continue
      const l = s.lot < 0 ? null : v.lots[s.lot]!
      let key = s.key
      const q = s.gap === 'sau' && l ? works.get((l.y - (l.y % 2)) * N + l.x) : undefined
      if (q && q.status !== 'huy' && s.x === p.xs[l!.x]) {
        const done = H.PROJECT_HOUSE[q.type]
        if (q.status === 'xong' && done) key = done
        else if (q.status === 'dangLam') {
          at(s.x, 0.08, s.z, 0, 1, M4)
          q.type === 'giaiToa' ? pool.put('duan:gach', H.rubble, M4) : pool.put('duan:rao', H.worksite, M4)
          if (q.type !== 'giaiToa') pool.put('duan:cau', H.crane, at(s.x + 0.3, 0.08, s.z, this.rig.ta - 1.2, 1, M4), MAT)
          continue
        } else if (q.status === 'tin') {
          pool.put('duan:bang', H.newsBoard, at(s.x, 0.08, s.z, Math.round(this.rig.ta / (Math.PI / 2) - 0.5) * (Math.PI / 2) + Math.PI / 4, 1.5, M4))
          continue
        }
      }
      if (l && s.rank > grown) {
        // chỗ chưa ai xây: cây dại, về sau mới mọc nhà
        if (s.r < 0.6) put('lumCay:1', H.house('lumCay:1'), at(s.x, 0.08, s.z, s.r * 9, 0.75, M4))
        continue
      }
      const h = H.house(key)
      const lift = l ? 0.86 + 0.3 * smooth(0.6, 1.6, l.density / CONFIG.zones[l.zone].demand) : 1
      const tall = l && h.h > 1 ? lift * (0.8 + 0.2 * Math.min(1, v.day / (days * 0.6))) : 1
      put(key, h, at(s.x, l ? 0.085 : 0.01, s.z, s.ry, [1, tall, 1], M4), blocks(s.x, s.z, h.h * tall))
    }
    for (const q of this.props) if (q.kind.startsWith('cay') && !this.layer) pool.put(q.kind, () => H.cityTree(Number(q.kind.slice(4))), at(q.x, 0.08, q.z, q.ry, 0.8, M4))
    for (const l of v.lots) {
      const { x, z } = this.spot(l.id)
      const ry = facing(l)
      const pop = this.pops.get(l.id)
      const s = pop === undefined ? 1 : pop < 1 ? Math.max(0.05, 1 + 1.7 * (pop - 1) ** 3 + 0.7 * (pop - 1) ** 2) : 1
      const size = this.layer ? 0.62 * s : s
      at(x, 0.12, z, ry, size, M4)
      if (l.shop) {
        const snack = isSnack(l.shop.kind)
        const t = tierOf(l.shop)
        const look = `${this.preview?.lot === l.id ? this.preview.facade : l.shop.facade}:${l.shop.sign}`
        const key = snack ? `phu:${l.shop.kind}:0:${look}` : `quan:${l.shop.kind}:${t}.${l.shop.storeys}:${look}`
        put(key, houseOf(key), M4)
        const n = Math.min(5, l.shop.stars)
        for (let i = 0; i < n; i++) {
          const d = (i - (n - 1) / 2) * 0.36
          pool.put('sao', H.roofStar, at(x + Math.cos(this.rig.ta) * d, 0.12 + houseOf(key).h * size + 0.16, z - Math.sin(this.rig.ta) * d, this.rig.ta, 1.05, M4), GLOW)
        }
      } else if (l.building && l.building !== 'branch' && l.building !== 'snack') put(`phuTro:${l.building}`, houseOf(`phuTro:${l.building}`), M4)
      else if (l.owner !== null) pool.put('rao', H.fenced, M4)
      else if (!this.layer) pool.put('bien', H.forSale, at(x + 0.72 * Math.cos(ry) - 0, 0.12, z + (ry ? -0.8 : 0.8), ry, 1, M4))
      if (l.owner !== null) {
        const c = PLAYER_STYLES[v.players[l.owner]!.color]!.color
        pool.put(`co:${c}`, () => H.ownerFlag(c), at(x - 0.95, 0.12, z - 0.95, this.rig.ta - Math.PI / 4 + 0.2, s, M4))
      }
    }
    pool.end()
    this.paintLots()
  }
  private paintLots() {
    const v = this.view!
    const range = this.layer ? layerRange(v, this.layer) : null
    for (const l of v.lots) {
      const { x, z } = this.spot(l.id)
      const st = l.owner === null ? null : PLAYER_STYLES[v.players[l.owner]!.color]!
      const Z = ZONE_COLORS[l.zone]
      const m = this.mark(l)
      const sel = l.id === this.selected
      let ground = range ? rampColor(LAYERS[this.layer!].ramp, (range.values[l.id]! - range.lo) / (range.hi - range.lo)) : st ? st.soft : m === 'buy' ? '#bfe5a2' : mix(Z.ground, '#ffffff', 0.35)
      if (sel && !range) ground = COLORS.turmericSoft
      const rim = sel ? COLORS.ink : m === 'hot' ? COLORS.tomato : st ? st.color : m === 'soon' ? COLORS.turmeric : m === 'buy' ? '#2F7D32' : mix(Z.groundDark, '#8a7a62', 0.15)
      const w = sel || m === 'hot' ? 0.2 : st || m ? 0.13 : 0.05
      this.rims.setMatrixAt(l.id, at(x, 0.05, z, 0, [LOT, 0.055, LOT], M4))
      this.plates.setMatrixAt(l.id, at(x, 0.055, z, 0, [LOT - w * 2, 0.062, LOT - w * 2], M4))
      this.rims.setColorAt(l.id, COL.set(rim))
      this.plates.setColorAt(l.id, COL.set(ground))
    }
    for (const m of [this.rims, this.plates]) {
      m.instanceMatrix.needsUpdate = true
      m.instanceColor!.needsUpdate = true
    }
  }
  /** Lô mua được ngay, sắp đấu giá, hay đang tranh chấp */
  private mark(l: LotView): '' | 'buy' | 'soon' | 'hot' {
    const v = this.view!
    if (v.auctions.some((a) => a.lot === l.id) || v.landRequests.some((r) => r.lot === l.id) || v.takeovers.some((t) => t.lot === l.id)) return 'hot'
    if (v.schedule.lots?.includes(l.id)) return 'soon'
    if (l.owner !== null || CONFIG.zones[l.zone].special) return ''
    const mine = (id: number) => v.lots[id]!.owner === v.you
    return (l.x > 0 && mine(l.id - 1)) || (l.x < N - 1 && mine(l.id + 1)) || (l.y > 0 && mine(l.id - N)) || (l.y < N - 1 && mine(l.id + N)) ? 'buy' : ''
  }

  // ---------- mỗi khung hình ----------

  frame(dt: number) {
    const v = this.view
    if (!v || !this.plan) return
    this.t += dt
    let moving = false
    for (const [id, f] of this.pops) {
      if (f >= 1) this.pops.delete(id)
      else this.pops.set(id, Math.min(1, f + dt * 2.2))
      moving = true
    }
    const key = `${this.stamp}|${this.selected}|${this.layer}|${Math.round(this.rig.ta * 100)}`
    if (key !== this.key || moving) {
      this.key = key
      this.rebuild()
    }
    this.near += (smooth(1.7, 2.5, this.rig.z) - this.near) * Math.min(1, dt * 7)
    this.live(dt)
    const z = Math.min(this.rig.z, 6)
    this.drops.frame(this.rain && !this.layer, this.reduceMotion, Math.min(dt, 0.1), this.rig.at.x, this.rig.at.z, Math.min(34, 40 / z), 0, 0.09, Math.max(0.45, 1.5 / Math.sqrt(z)), Math.min(1, 0.4 + this.crowdLevel * 0.6))
    if (this.wet) this.wet.visible = this.rain && !this.layer
    this.label()
  }
  private live(dt: number) {
    const pool = this.moving
    const rig = this.rig
    const n = this.near
    pool.begin()
    this.marks.begin()
    if (n > 0.02 && !this.layer) {
      const R = Math.min(30, 34 / rig.z + 4)
      const seen = (x: number, z: number) => Math.abs(x - rig.at.x) < R * 1.25 && Math.abs(z - rig.at.z) < R * 1.25
      for (const q of this.props) {
        if (!seen(q.x, q.z)) continue
        if (q.kind === 'den') {
          pool.put('p:den', H.miniLamp, at(q.x, 0.08, q.z, q.ry, n, M4))
          pool.put('p:denSang', H.miniLampGlow, M4, GLOW)
        } else if (q.kind === 'cot') pool.put('p:cot', H.miniPole, at(q.x, 0.08, q.z, q.ry, n, M4))
        else if (q.kind === 'day') {
          for (const o of [-0.14, 0.14]) pool.put('p:day', wires, at(q.x, 0.08, q.z + o, 0, [q.len!, n, 1], M4))
        } else if (q.kind === 'hangrong') pool.put('p:rong', H.miniCart, at(q.x, 0.08, q.z, q.ry, n, M4))
        else if (q.kind === 'tram') pool.put('p:tram', H.busStop, at(q.x, 0.08, q.z, q.ry, n, M4))
        else if (q.kind === 'xedap') pool.put('p:xedap', H.bikeRack, at(q.x, 0.085, q.z, q.ry, n, M4))
      }
      this.traffic(dt, n, R)
      this.guests(dt, n, seen)
    } else for (const w of this.walks.values()) w.t += dt * this.speed
    for (const b of this.bits) {
      b.t += dt
      b.vy -= dt * 9
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      pool.put(`giay:${b.c}`, () => new Kit().box(0.13, 0.02, 0.08, b.c, 0, 0, 0, { r: 0 }), at(b.x, b.y, b.z, b.t * 9 + b.vx, 1, M4))
    }
    this.bits = this.bits.filter((b) => b.y > 0 && b.t < 3)
    if (this.plan && !this.layer) for (let i = 0; i < 4; i++) {
      const span = this.plan.X * 2 + 8
      pool.put('thuyen', H.boat, at(((((i * span) / 4 + this.t * 0.35) % span) + span) % span - span / 2, 0.05 + Math.sin(this.t + i) * 0.01, this.plan.river + (i % 2 ? 0.45 : -0.35), Math.PI / 2, 1, M4))
    }
    pool.end()
    this.marks.end()
  }
  /** Xe và người qua lại chỉ có quanh chỗ đang nhìn; chạy khuất thì hiện lại ở đường khác */
  private traffic(dt: number, n: number, R: number) {
    const v = this.view!
    const { at: c } = this.rig
    let [d, m, rich] = [0, 0, 0]
    for (const l of v.lots) {
      const p = this.spot(l.id)
      if (Math.abs(p.x - c.x) > R || Math.abs(p.z - c.z) > R) continue
      d += l.density
      rich += l.income
      m++
    }
    const busy = m ? Math.min(1.5, d / m / 36) : 0.3
    const kinds: CharKind[] = m && rich / m > 65 ? ['sanhAn', 'khachVoi', 'sanhAn'] : ['binhDan', 'giaDinh', 'khachVoi']
    const want = Math.round((this.reduceMotion ? 0.4 : 1) * this.crowdLevel * 70 * Math.max(0.25, busy) * (v.phase === 'open' ? 1 : 0.45) * Math.min(1, R / 12))
    while (this.actors.length < want) {
      const foot = this.actors.length % 2 === 0
      const i = this.actors.length
      const a: Actor = { lane: this.lanes.car[0]!, s: 0, v: foot ? 0.32 + Math.random() * 0.12 : 1.1 + Math.random() * 0.6, car: i % 22 === 1 ? 'bus' : i % 4 === 1 ? 'car' : 'xe', body: foot ? new Body(kinds[i % 3]!, i * 7) : null }
      this.place(a, R, true)
      this.actors.push(a)
    }
    const pool = this.moving
    for (let i = 0; i < Math.min(want, this.actors.length); i++) {
      const a = this.actors[i]!
      a.s += a.v * dt * a.lane.dir * (this.reduceMotion ? 0.5 : 1)
      const [x, z] = a.lane.alongX ? [a.s, a.lane.c] : [a.lane.c, a.s]
      const lim = a.lane.alongX ? this.plan!.X : this.plan!.Z
      if (Math.abs(x - c.x) > R + 2 || Math.abs(z - c.z) > R + 2 || Math.abs(a.s) > lim + 1.4) this.place(a, R, false)
      // qua cầu thì lên cao một chút
      const up = !a.lane.alongX && Math.abs(z - this.plan!.river) < 1.3 ? 0.14 : 0.03
      const ry = a.lane.alongX ? (a.lane.dir * Math.PI) / 2 : a.lane.dir > 0 ? 0 : Math.PI
      if (a.body) {
        Object.assign(a.body, { x, z, y: up === 0.14 ? up : 0.07, face: ry, size: 0.36 * n })
        a.body.draw(pool, 'di', dt, this.t)
        if (this.rain) pool.put(`o:${umbrellaColor(i)}`, umbrella(umbrellaColor(i)), at(x, a.body.y, z, ry, 0.36 * n, M4))
      } else {
        const col = CARS[i % CARS.length]!
        at(x, up, z, ry, n, M4)
        if (a.car === 'bus') pool.put('xe:buyt', H.bus, M4)
        else if (a.car === 'car') pool.put(`xe:hoi:${col}`, () => H.car(col), M4)
        else pool.put(`xe:may:${col}`, () => H.scooter(col), M4)
      }
    }
  }
  private place(a: Actor, R: number, inside: boolean) {
    const { at: c } = this.rig
    const all = a.body ? this.lanes.foot : this.lanes.car
    const list = all.filter((l) => Math.abs(l.c - (l.alongX ? c.z : c.x)) < R)
    a.lane = (list.length ? list : all)[Math.floor(Math.random() * (list.length || all.length))]!
    const mid = a.lane.alongX ? c.x : c.z
    const lim = (a.lane.alongX ? this.plan!.X : this.plan!.Z) + 1.2
    a.s = Math.min(lim, Math.max(-lim, inside ? mid + (Math.random() * 2 - 1) * R : mid - a.lane.dir * (R + 1)))
  }
  /** Khách thật đang đi từ quán này sang quán khác, còn đói thì có tô trên đầu */
  private guests(dt: number, n: number, seen: (x: number, z: number) => boolean) {
    for (const w of this.walks.values()) {
      w.t += dt * this.speed
      const f = Math.min(1, w.t / Math.max(0.1, w.dur))
      const p = this.route(w.from, w.to, f)
      if (!seen(p.x, p.z)) continue
      Object.assign(w.body, { x: p.x, z: p.z, y: 0.08, size: 0.42 * n })
      w.body.turn(p.a, dt)
      w.body.draw(this.moving, 'di', dt, this.t)
      if (this.rain) this.moving.put(`o:${umbrellaColor(w.id)}`, umbrella(umbrellaColor(w.id)), at(p.x, 0.08, p.z, w.body.face, 0.42 * n, M4))
      if (n < 0.6) continue
      const s = Math.min(0.55, this.rig.unit * 30)
      this.marks.put(bubbleMat(w.quit ? 'gian' : 'doi'), p.x, 0.68, p.z, s, s)
    }
  }
  private route(from: number, to: number, f: number) {
    const [a, b] = [this.door(from), this.door(to)]
    const vx = this.plan!.vx.reduce((m, s) => (Math.abs(s.c - (a.x + b.x) / 2) < Math.abs(m.c - (a.x + b.x) / 2) ? s : m)).c
    const pts = Math.abs(a.z - b.z) < 0.1 ? [a, b] : [a, { x: vx, z: a.z }, { x: vx, z: b.z }, b]
    const len = pts.slice(1).map((p, i) => Math.abs(p.x - pts[i]!.x) + Math.abs(p.z - pts[i]!.z))
    let d = f * len.reduce((x, y) => x + y, 0)
    let i = 0
    while (i < len.length - 1 && d > len[i]!) d -= len[i++]!
    const [p, q] = [pts[i]!, pts[i + 1]!]
    const k = len[i] ? Math.min(1, d / len[i]!) : 0
    return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, a: Math.atan2(q.x - p.x, q.z - p.z) }
  }
  private door(lot: number) {
    const p = this.spot(lot)
    return { x: p.x, z: p.z + (Math.floor(lot / N) % 2 ? 1 : -1) * (LOT / 2 + 0.2) }
  }

  // ---------- chữ và biểu tượng ----------

  /** Chữ vẽ trên một tấm phẳng đè lên cảnh nên luôn nét và không bao giờ nhỏ hơn 14 px */
  private label() {
    const v = this.view!
    const { rig } = this
    const k = `${this.key}|${rig.a.toFixed(3)}|${rig.z.toFixed(3)}|${rig.at.x.toFixed(2)}|${rig.at.z.toFixed(2)}|${rig.size.w}x${rig.size.h}|${rig.insets.right}|${rig.insets.bottom}|${this.gavel.complete}`
    if (k === this.drawn) return
    this.drawn = k
    const c = this.overlay
    const dpr = Math.min(2, devicePixelRatio || 1)
    const { w, h } = rig.size
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
      c.style.width = `${w}px`
      c.style.height = `${h}px`
    }
    const g = c.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    const cell = (LOT + ALLEY) / rig.unit
    const range = this.layer ? layerRange(v, this.layer) : null
    const pill = (text: string, x: number, y: number, bg: string = COLORS.cream, fg: string = COLORS.ink) => {
      g.font = `700 14px ${FONTS.body}`
      const tw = g.measureText(text).width + 14
      g.fillStyle = bg
      g.strokeStyle = COLORS.ink
      g.lineWidth = 1.5
      g.beginPath()
      g.roundRect(x - tw / 2, y - 11, tw, 22, 11)
      g.fill()
      g.stroke()
      g.fillStyle = fg
      g.fillText(text, x, y + 0.5)
    }
    const order = [...v.lots].sort((a, b) => Number(a.id === this.selected) - Number(b.id === this.selected))
    for (const l of order) {
      const p = this.spot(l.id)
      const up = this.layer ? 0.15 : l.shop ? 1.9 : l.building ? 1.4 : 0.15
      const s = project(rig, p.x, up, p.z)
      if (s.x < -40 || s.y < -20 || s.x > w + 40 || s.y > h + 40) continue
      const sel = l.id === this.selected
      if (range) {
        if (cell < 25 && !sel) continue
        const text = LAYERS[this.layer!].text(range.values[l.id]!)
        if (sel) pill(text, s.x, s.y, COLORS.turmeric)
        else {
          g.font = `700 14px ${FONTS.body}`
          g.lineWidth = 3.5
          g.strokeStyle = '#fffaf0'
          g.strokeText(text, s.x, s.y)
          g.fillStyle = COLORS.ink
          g.fillText(text, s.x, s.y)
        }
        continue
      }
      const m = this.mark(l)
      if (l.owner !== null) {
        const icon = this.icons[v.players[l.owner]!.color]!
        const r = cell > 60 ? 24 : l.shop ? 19 : 14
        const text = l.shop && cell > 52 ? `Cấp ${l.shop.level}` : ''
        if (l.shop || cell > 40) {
          if (text) pill(text, s.x + r / 2 + 3, s.y - 4)
          g.drawImage(icon, s.x - (text ? g.measureText(text).width / 2 + r / 2 + 6 : r / 2), s.y - 4 - r / 2, r, r)
        }
        if (l.pledged && cell > 34) lock(g, s.x + (text ? g.measureText(text).width / 2 + 30 : 15), s.y - 4)
      } else if (sel || (m === 'buy' && cell > 46)) pill(sel || cell > 74 ? `${num(l.price)}, ${SIZE_NAMES[l.size]!.toLowerCase()}` : num(l.price), s.x, s.y, sel ? COLORS.turmeric : COLORS.cream)
      if ((m === 'soon' || m === 'hot') && this.gavel.complete) g.drawImage(this.gavel, s.x - 13, s.y - (l.owner !== null ? 46 : 34), 26, 29)
    }
    if (!this.layer)
      for (const q of v.projects) {
        if (q.status !== 'tin' && q.status !== 'dangLam') continue
        const y = Math.floor(q.lot / N)
        const z = (this.plan!.zs[y - (y % 2)]! + this.plan!.zs[y - (y % 2) + 1]!) / 2
        const s = project(rig, this.plan!.xs[q.lot % N]!, 2.2, z)
        const D = CONFIG.projects.defs[q.type]
        pill(cell > 40 ? (q.status === 'tin' ? `${D.name}? ${q.chance}%, ngày ${q.startDay}` : `${D.name}, xong ngày ${q.doneDay}`) : q.status === 'tin' ? 'Tin' : 'Xây', s.x, s.y, '#2f6fd0', '#ffffff')
      }
  }

  // ---------- chạm ----------

  tap(p: Point) {
    const v = this.view
    if (!v || !this.plan) return
    // thử từng tầng cao từ trên xuống để bấm trúng mái nhà vẫn ra đúng lô
    for (const y of [2.5, 2.0, 1.5, 1.0, 0.5, 0]) {
      const hit = pick(this.rig, p, new THREE.Plane(new THREE.Vector3(0, 1, 0), -y))
      if (!hit) continue
      const half = y ? 0.85 : LOT / 2 + 0.12
      const x = this.plan.xs.findIndex((c) => Math.abs(c - hit.x) < half)
      const z = this.plan.zs.findIndex((c) => Math.abs(c - hit.z) < half)
      if (x < 0 || z < 0) continue
      const l = v.lots[z * N + x]!
      if (y && (this.layer || !l.building || houseOf(lookKey(l)).h < y)) continue
      return this.onSelect(l.id)
    }
  }
}

const lookKey = (l: LotView) => (l.shop ? (isSnack(l.shop.kind) ? `phu:${l.shop.kind}` : `quan:${l.shop.kind}:${tierOf(l.shop)}.${l.shop.storeys}`) : `phuTro:${l.building}`)
const built = new Map<string, H.House>()
function houseOf(key: string): H.House {
  let h = built.get(key)
  if (!h) {
    const [t, k, n, face, sign] = key.split(':') as [string, never, string, string | undefined, string | undefined]
    built.set(key, (h = t === 'quan' ? H.restaurant(k, Number(n.split('.')[0]), Number(n.split('.')[1]), face, sign) : t === 'phu' ? H.snackShop(k, face, sign) : H.utility(k)))
  }
  return h
}
const wires = () => {
  const k = new Kit()
  wire(k, [0, 1.1, 0], [1, 1.1, 0], 0.045)
  return k
}
/** Ổ khóa: lô đang thế chấp ngân hàng */
function lock(g: CanvasRenderingContext2D, x: number, y: number) {
  g.lineWidth = 2.4
  g.strokeStyle = COLORS.ink
  g.beginPath()
  g.arc(x, y - 3, 4.5, Math.PI, 0)
  g.stroke()
  g.fillStyle = COLORS.turmeric
  g.lineWidth = 1.6
  g.beginPath()
  g.roundRect(x - 7, y - 3, 14, 11, 3)
  g.fill()
  g.stroke()
}
