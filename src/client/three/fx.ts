/** Cảnh 3D ngắn cho lúc đập thẻ, lên Sao Bếp Vàng và thắng đất. Chạm vào là bỏ qua. */
import * as THREE from 'three'
import type { ShopKind } from '../../shared/types.ts'
import { isSnack } from '../../shared/data/dishes.ts'
import { cardFx, particle } from './decor.ts'
import * as H from './houses.ts'
import { GLOW, Kit, Pool, WINDOW, at } from './kit.ts'
import { Rig, type View } from './stage.ts'

export type FxPlay =
  | { kind: 'dap'; from: string; to: string; star: number; win: boolean; fx?: string }
  | { kind: 'sao'; shop: ShopKind; stars: number }
  | { kind: 'dat'; color: string }
const LENGTH = { dap: 1.75, sao: 2.1, dat: 1.8 }
const PAPER = ['#d9432f', '#f2a922', '#4c8c4a', '#4e8fcb', '#e3508f']
const M4 = new THREE.Matrix4()
const ease = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
const drop = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a))) ** 2

const anvil = () => new Kit().box(2.3, 0.2, 1.7, '#8a5a36', 0, 0, 0, { r: 0.06 }).box(1.9, 0.34, 1.3, '#a9713f', 0, 0.2, 0, { r: 0.06 }).box(2.1, 0.16, 1.5, '#c98b52', 0, 0.54, 0, { r: 0.05 })
/** Búa gỗ: gốc tọa độ ở cuối cán, đầu búa nằm phía -x */
const hammer = () => new Kit().box(2.1, 0.13, 0.13, '#c98b52', -1.05, -0.065, 0, { r: 0.05 }).box(0.62, 1.15, 0.62, '#9a5b2f', -2.1, -0.62, 0, { r: 0.09 }).box(0.68, 0.16, 0.68, '#f2a922', -2.1, -0.56, 0, { r: 0.04 }).box(0.68, 0.16, 0.68, '#f2a922', -2.1, 0.32, 0, { r: 0.04 })
const card = (c: string) => () => new Kit().box(1.02, 0.09, 1.4, c, 0, 0, 0, { r: 0.04 }).box(0.84, 0.03, 0.92, '#fff6e5', 0, 0.08, -0.13, { r: 0.02 }).cyl(0.2, 0.2, 0.03, c, 0, 0.1, -0.22, { seg: 14 }).box(0.5, 0.03, 0.3, c, 0, 0.1, 0.12, { r: 0.05 })
const flake = (c: string) => () => new Kit().box(0.12, 0.02, 0.08, c, 0, 0, 0, { r: 0 })
const puff = () => new Kit().ico(0.16, '#cfc6b8', 0, 0, 0, { seg: 1 })
const tile = () => new Kit().box(3.4, 0.24, 3.4, '#c99f72', 0, -0.3, 0, { r: 0.08 }).box(3.3, 0.08, 3.3, '#b9d596', 0, -0.07, 0, { r: 0.03 })

export class FxScene implements View {
  root = new THREE.Group()
  rig = new Rig()
  reach = 6
  private pool = new Pool()
  private now: FxPlay | null = null
  private done: () => void = () => {}
  private t = 0
  private bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; c: string; k?: string }[] = []
  onHit: () => void = () => {}
  private hits = 0

  constructor() {
    Object.assign(this.rig, { span: { w: 7.4, h: 5.2 }, elev: 0.62 })
    this.root.add(this.pool.root)
  }
  get on() {
    return !!this.now
  }
  play(p: FxPlay, done: () => void) {
    this.now = p
    this.done = done
    this.t = 0
    this.hits = 0
    this.bits = []
    this.rig.to.set(0, p.kind === 'dap' ? 1 : p.kind === 'sao' ? 1.9 : 0.9, 0)
    this.rig.span = p.kind === 'sao' ? { w: 9, h: 8.2 } : { w: 7.4, h: 5.2 }
    this.rig.at.copy(this.rig.to)
    this.rig.z = 0.8
    this.rig.tz = 1
    this.rig.a = this.rig.ta = Math.PI / 4
  }
  tap() {
    this.finish()
  }
  finish() {
    if (!this.now) return
    this.now = null
    this.done()
  }
  quality() {}
  private burst(y: number, n: number, colors: string[], power = 1, k?: string) {
    for (let i = 0; i < n; i++) {
      const [a, s] = [Math.random() * 6.28, power * (0.6 + Math.random() * 1.6)]
      this.bits.push({ x: 0, y, z: 0, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: power * (2.4 + Math.random() * 2.6), c: colors[i % colors.length]!, k })
    }
  }
  private hit(n: number, y: number, colors: string[], count: number, power = 1, k?: string) {
    if (this.hits >= n) return
    this.hits = n
    this.burst(y, count, colors, power, k)
    this.onHit()
  }
  frame(dt: number) {
    const p = this.now
    if (!p) return
    this.t += Math.min(dt, 0.1)
    const t = this.t
    const pool = this.pool
    pool.begin()
    if (p.kind === 'dap') this.smash(p, t)
    else if (p.kind === 'sao') this.star(p, t)
    else this.land(p, t)
    for (const b of this.bits) {
      b.vy -= dt * (b.k === 'bong' ? 2.2 : b.k === 'canh' ? 4 : b.k === 'lua' ? 3 : 8)
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      if (b.y > 0 && b.k) pool.put(`fx:${b.k}:${b.c}`, () => particle(b.k!, b.c), at(b.x, b.y, b.z, b.k === 'sao' ? Math.atan2(b.vx, b.vz) : b.x * 5 + t * 4, b.k === 'lua' ? Math.max(0.1, 1.2 - t * 0.35) : 1.1, M4), b.k === 'lua' || b.k === 'sao' ? GLOW : undefined)
      else if (b.y > 0) pool.put(`fx:${b.c}`, b.c === 'khoi' ? puff : flake(b.c), at(b.x, b.y, b.z, b.x * 5 + t * 6, 1, M4))
    }
    pool.end()
    if (t > LENGTH[p.kind]) this.finish()
  }
  /** Ba nhát búa; nhát cuối thẻ bật lên đổi bậc, hoặc chỉ tóe khói nếu chưa thành công */
  private smash(p: Extract<FxPlay, { kind: 'dap' }>, t: number) {
    const pool = this.pool
    pool.put('fx:de', anvil, at(0, 0, 0, 0, 1, M4))
    const beat = 0.34
    const n = Math.min(2, Math.floor(t / beat))
    const f = Math.min(1, (t - n * beat) / beat)
    if (f > 0.62) {
      const last = n === 2
      const own = cardFx(p.fx)
      const mine = own && (!last || p.win)
      this.hit(n + 1, 0.95, mine ? [own.a, own.b] : last ? (p.win ? [p.to, '#f6b92e', p.to, '#fff6e5'] : ['khoi']) : ['#f6b92e', '#fff6e5'], last ? (p.win ? 70 : 14) : 10, last && p.win ? 1.25 : 0.6, mine ? own.kind : undefined)
    }
    const up = Math.max(0, t - beat * 2.7)
    // búa giơ lên rồi bổ xuống, xong việc thì lùi đi
    const swing = t > beat * 3 ? 1.1 * ease(beat * 3, beat * 3 + 0.3, t) : f < 0.35 ? 1.1 * ease(0, 0.35, f) : 1.1 * (1 - drop(0.35, 0.62, f))
    const away = ease(beat * 3, beat * 3 + 0.35, t) * 1.4
    M4.makeRotationZ(-swing).setPosition(2.1 + away, 1.42 + away * 0.6, 0)
    pool.put('fx:bua', hammer, M4)
    const jump = p.win ? ease(0, 0.4, up) : 0
    const shake = up > 0 && !p.win ? Math.sin(up * 60) * 0.05 * Math.max(0, 1 - up * 3) : 0
    const color = up > 0 && p.win ? p.to : p.from
    const tilt = jump * (Math.PI / 2 - 0.35)
    M4.makeRotationFromEuler(new THREE.Euler(tilt, jump * Math.PI * 2 + (jump ? Math.PI / 4 : 0), 0, 'YXZ')).setPosition(shake, 0.71 + jump * 0.95, 0)
    pool.put(`fx:the:${color}`, card(color), M4, up > 0 && p.win ? GLOW : undefined)
    const stars = up > 0 && p.win ? 1 : p.star
    for (let i = 0; i < stars; i++) {
      const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition((i - (stars - 1) / 2) * 0.18, 0.13, 0.5)
      pool.put('fx:sao', H.roofStar, m.premultiply(M4), GLOW)
    }
  }
  /** Sao rơi xuống nóc nhà hàng */
  private star(p: Extract<FxPlay, { kind: 'sao' }>, t: number) {
    const pool = this.pool
    const house = this.shop(p.shop)
    const land = drop(0.15, 0.75, t)
    const bump = t > 0.75 ? 1 + Math.sin(Math.min(1, (t - 0.75) * 2.4) * Math.PI) * 0.07 : 1
    pool.put('fx:nen', tile, at(0, 0, 0, 0, 1, M4))
    at(0, 0, 0, 0, [1.3 * (2 - bump), 1.3 * bump, 1.3 * (2 - bump)], M4)
    pool.put(`fx:quan:${p.shop}`, house.body, M4)
    if (house.win) pool.put(`fx:cua:${p.shop}`, house.win, M4, WINDOW)
    if (house.glow) pool.put(`fx:den:${p.shop}`, house.glow, M4, GLOW)
    const top = house.h * 1.3 + 1.45
    if (land >= 1) this.hit(1, top, ['#f6b92e', '#fff6e5', '#d9432f'], 60, 1.1)
    pool.put('fx:saoto', H.roofStar, at(0, top + (1 - land) * 4, 0, Math.PI / 4 + (1 - ease(0.1, 1.2, t)) * 9, 4.4, M4), GLOW)
    const old = p.stars - 1
    for (let i = 0; i < old; i++) {
      const a = Math.PI / 4 + ((i - (old - 1) / 2) * 0.42)
      pool.put('fx:sao', H.roofStar, at(Math.sin(a) * 1.95, 0.32, Math.cos(a) * 1.95, Math.PI / 4, 1.5, M4), GLOW)
    }
  }
  /** Búa gõ một cái, cờ của mình cắm xuống lô đất */
  private land(p: Extract<FxPlay, { kind: 'dat' }>, t: number) {
    const pool = this.pool
    pool.put('fx:nen', tile, at(0, 0, 0, 0, 1, M4))
    const f = drop(0.35, 0.7, t)
    if (f >= 1) this.hit(1, 0.4, PAPER, 60, 1.1)
    pool.put(`fx:co:${p.color}`, () => H.ownerFlag(p.color), at(0, (1 - f) * 4, 0, Math.PI / 4 + 0.2, 2.4 * (f >= 1 ? 1 + Math.sin(Math.min(1, (t - 0.7) * 3) * Math.PI) * 0.08 : 1), M4))
    pool.put('fx:rao', H.fenced, at(0, 0.02, 0, 0, 1.25 * ease(0.65, 1, t) + 0.001, M4))
    const swing = t < 0.2 ? 0.9 * ease(0, 0.2, t) : 0.9 * (1 - drop(0.2, 0.35, t))
    const away = ease(0.5, 0.9, t) * 3
    M4.makeRotationZ(-swing).setPosition(2.6 + away, 0.75 + away, 1.1)
    pool.put('fx:bua', hammer, M4)
  }
  private houses = new Map<ShopKind, H.House>()
  private shop(k: ShopKind) {
    let h = this.houses.get(k)
    if (!h) this.houses.set(k, (h = isSnack(k) ? H.snackShop(k as never) : H.restaurant(k as never, 4)))
    return h
  }
}
