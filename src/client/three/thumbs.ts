/** Ảnh nhỏ của món ăn, đồ đạc, chân dung: chụp từ mô hình 3D bằng chính bộ vẽ của game rồi nhớ lại. */
import * as THREE from 'three'
import { DISH } from '../../shared/data/dishes.ts'
import type { Role } from '../../shared/types.ts'
import { ITEM } from '../../shared/data/shop.ts'
import { cardFx, particle, signStyle, signTexture, signTrim } from './decor.ts'
import { dishKit } from './food.ts'
import { restaurant } from './houses.ts'
import { GLOW, Kit, MAT, Pool, WINDOW } from './kit.ts'
import { Body, type CharKind, type Face } from './people.ts'
import { itemModel, setKit } from './props.ts'
import type { Stage } from './stage.ts'

const done = new Map<string, string>()
const wait = new Set<string>()
const [W, H] = [224, 184]
let kit: { root: THREE.Group; cam: THREE.OrthographicCamera; pool: Pool } | null = null
let still: CanvasRenderingContext2D | null = null
export let onShot: () => void = () => {}
export const setOnShot = (f: () => void) => (onShot = f)

function studio() {
  if (kit) return kit
  const root = new THREE.Group()
  const pool = new Pool(false)
  root.add(pool.root)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  still = c.getContext('2d')
  return (kit = { root, cam, pool })
}
function build(key: string): THREE.Object3D {
  const [kind, id] = key.split(':') as [string, string]
  const g = new THREE.Group()
  const add = (k: Kit, m: THREE.Material = MAT) => g.add(new THREE.Mesh(k.geo(), m))
  if (kind === 'mon') add(dishKit(DISH[id]!))
  else if (kind === 'do' && ITEM[id]?.group === 'matTien') {
    const h = restaurant('chauA', 3, 2, id)
    add(h.body())
    add(h.win!(), WINDOW)
    add(h.glow!(), GLOW)
  } else if (kind === 'do' && ITEM[id]?.group === 'bienHieu') {
    const st = signStyle(id)!
    const [b, l] = [new Kit().box(3.14, 0.83, 0.1, '#a9703f', 0, 0, -0.02), new Kit()]
    signTrim(b, l, st, 3, 0.69)
    add(b)
    if (l.parts.length) add(l, GLOW)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.66), new THREE.MeshLambertMaterial({ map: signTexture('Phố Ẩm Thực', '', '', '#d9432f', st) }))
    m.position.set(0, 0.415, 0.036)
    g.add(m)
  } else if (kind === 'do' && ITEM[id]?.group === 'hieuUng') {
    const f = cardFx(id)!
    for (let i = 0; i < 15; i++) {
      const m = new THREE.Mesh(particle(f.kind, i % 2 ? f.a : f.b).geo(), f.kind === 'lua' || f.kind === 'sao' ? GLOW : MAT)
      const [a, d] = [i * 2.4, 0.12 + Math.sqrt(i) * 0.13]
      m.position.set(Math.cos(a) * d, Math.sin(a) * d * 0.8 + 0.5, (i % 3) * 0.1)
      m.rotation.set(i, i * 1.3, f.kind === 'lua' ? 0 : i * 0.7)
      g.add(m)
    }
  } else if (kind === 'do' && ITEM[id]?.group === 'ban') add(setKit(id))
  else if (kind === 'do') {
    const m = itemModel(id)
    add(m.body())
    if (m.glow) add(m.glow(), GLOW)
  }
  return g
}
const box = new THREE.Box3()
const c = new THREE.Vector3()
const s = new THREE.Vector3()
function frameUp(cam: THREE.OrthographicCamera, min: THREE.Vector3, max: THREE.Vector3, angle: number, elev: number, pad: number) {
  c.copy(min).add(max).multiplyScalar(0.5)
  s.copy(max).sub(min)
  cam.position.set(c.x + Math.sin(angle) * Math.cos(elev) * 20, c.y + Math.sin(elev) * 20, c.z + Math.cos(angle) * Math.cos(elev) * 20)
  cam.lookAt(c)
  const w = Math.abs(Math.cos(angle)) * s.x + Math.abs(Math.sin(angle)) * s.z
  const h = s.y * Math.cos(elev) + (Math.abs(Math.sin(angle)) * s.x + Math.abs(Math.cos(angle)) * s.z) * Math.sin(elev)
  const half = (Math.max(w / (W / H), h) / 2) * pad
  Object.assign(cam, { left: (-half * W) / H, right: (half * W) / H, top: half, bottom: -half })
  cam.updateProjectionMatrix()
}
function shoot(stage: Stage, key: string) {
  const r = stage.renderer
  const { root, cam, pool } = studio()
  const [kind, id, look, face, suit] = key.split(':') as [string, string, string, string, string | undefined]
  let g: THREE.Object3D | null = null
  pool.begin()
  if (kind === 'nguoi') {
    const b = new Body(id as CharKind, Number(look), suit)
    b.mood = face as Face
    b.draw(pool, 'dung', 1, 0, 0, true)
    frameUp(cam, c.set(-0.3, 0.42, -0.25).clone(), c.set(0.3, 1.42, 0.25).clone(), 0.32, 0.12, 1.02)
  } else {
    g = build(key)
    root.add(g)
    box.setFromObject(g)
    frameUp(cam, box.min.clone(), box.max.clone(), kind === 'mon' ? 0.5 : 0.62, kind === 'mon' ? 0.72 : 0.5, 1.1)
  }
  pool.end()
  root.traverse((o) => (o.receiveShadow = false))
  // vẽ vào góc khung chính rồi chép ra ngay trong cùng một nhịp, trước khi cảnh thật vẽ đè lên
  const ratio = r.getPixelRatio()
  r.setViewport(0, 0, W / ratio, H / ratio)
  r.setScissor(0, 0, W / ratio, H / ratio)
  r.setScissorTest(true)
  r.render(stage.scene, cam)
  still!.clearRect(0, 0, W, H)
  still!.drawImage(r.domElement, 0, r.domElement.height - H, W, H, 0, 0, W, H)
  r.setScissorTest(false)
  r.setViewport(0, 0, r.domElement.width / ratio, r.domElement.height / ratio)
  if (g) {
    root.remove(g)
    g.traverse((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
      m.geometry?.dispose()
      if (m.material?.map) {
        m.material.map.dispose()
        m.material.dispose()
      }
    })
  }
  still!.canvas.toBlob((b) => {
    if (!b) return
    done.set(key, URL.createObjectURL(b))
    onShot()
  })
}
/** Mỗi khung chụp nhiều nhất hai ảnh; trả về true nếu có việc */
export function shootNext(stage: Stage) {
  if (!wait.size) return false
  const { root } = studio()
  // tạm ẩn cảnh thật, để đèn ở mức ban ngày; cảnh thật tự đặt lại đèn ngay sau đó
  for (const o of stage.scene.children) if (o instanceof THREE.Group) o.visible = false
  if (!root.parent) stage.scene.add(root)
  root.visible = true
  stage.lights.hour(10, false)
  stage.lights.sun.position.set(-4, 9, 7)
  stage.renderer.shadowMap.autoUpdate = false
  let n = 0
  for (const k of wait) {
    wait.delete(k)
    shoot(stage, k)
    if (++n >= 2) break
  }
  stage.renderer.shadowMap.autoUpdate = true
  root.visible = false
  return true
}
const asked = new Set<string>()
/** Thẻ ảnh; chưa chụp kịp thì hiện khung trống đúng cỡ */
export function shot(key: string, w: number, alt = '') {
  const h = Math.round((w * H) / W)
  const u = done.get(key)
  if (!u && !asked.has(key)) {
    asked.add(key)
    wait.add(key)
  }
  return u ? `<img src="${u}" width="${w}" height="${h}" alt="${alt}" draggable="false"/>` : `<img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" width="${w}" height="${h}" alt="${alt}" class="wait" draggable="false"/>`
}
export const personShot = (role: Role, look: number, face: Face, w: number) => shot(`nguoi:${role}:${look % 40}:${face}`, w)
