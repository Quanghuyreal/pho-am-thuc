/** Hình phẳng luôn quay về camera: bong bóng cảm xúc, nhãn độ hiếm, số xu */
import * as THREE from 'three'
import { RARITY } from '../../shared/config.ts'
import { RARITY_STYLES } from '../theme.ts'
import { canvasTexture } from './kit.ts'

const TITLE = "'Baloo 2', sans-serif"
export type Bubble = 'vui' | 'yeu' | 'cho' | 'gian' | 'tien' | 'doi' | 'quen'
const heart = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => {
  c.beginPath()
  c.moveTo(x, y + s)
  c.bezierCurveTo(x - s * 1.7, y - s * 0.2, x - s * 0.8, y - s * 1.3, x, y - s * 0.4)
  c.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.7, y - s * 0.2, x, y + s)
  c.fill()
}
export function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? r * 0.46 : r
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
  }
  c.fill()
}
const mats = new Map<string, THREE.SpriteMaterial>()
function matOf(key: string, gen: () => THREE.Texture) {
  let m = mats.get(key)
  if (!m) mats.set(key, (m = new THREE.SpriteMaterial({ map: gen(), depthTest: false, transparent: true, toneMapped: false })))
  return m
}
/** Trả bộ nhớ các nhãn không còn dùng */
export function dropMarks(prefix: string, keep: Set<string>) {
  for (const [k, m] of mats)
    if (k.startsWith(prefix) && !keep.has(k)) {
      m.map?.dispose()
      m.dispose()
      mats.delete(k)
    }
}
export const bubbleMat = (kind: Bubble) =>
  matOf(`b:${kind}`, () =>
    canvasTexture(128, 128, (c) => {
      c.fillStyle = kind === 'gian' ? '#fadbd2' : '#fffdf6'
      c.strokeStyle = '#3b2418'
      c.lineWidth = 5
      c.lineJoin = c.lineCap = 'round'
      c.beginPath()
      c.roundRect(12, 6, 104, 88, 32)
      c.moveTo(50, 92)
      c.lineTo(64, 118)
      c.lineTo(78, 92)
      c.stroke()
      c.fill()
      if (kind === 'quen') {
        // khách quen: trái tim có ngôi sao
        c.fillStyle = '#c02672'
        heart(c, 64, 52, 29)
        c.fillStyle = '#ffd96b'
        star(c, 64, 50, 14)
      } else if (kind === 'yeu') {
        c.fillStyle = '#d9432f'
        heart(c, 64, 52, 27)
      } else if (kind === 'tien') {
        c.fillStyle = '#f2a922'
        c.beginPath()
        c.arc(64, 50, 27, 0, 7)
        c.fill()
        c.stroke()
        c.fillStyle = '#3b2418'
        c.font = `800 38px ${TITLE}`
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText('X', 64, 53)
      } else if (kind === 'cho') {
        c.beginPath()
        c.arc(64, 50, 27, 0, 7)
        c.moveTo(64, 34)
        c.lineTo(64, 51)
        c.lineTo(77, 57)
        c.stroke()
      } else if (kind === 'doi') {
        // tô trống và đũa: khách còn đói, đi tiếp quán khác
        c.fillStyle = '#4f8fc9'
        c.beginPath()
        c.arc(64, 50, 29, 0, Math.PI)
        c.closePath()
        c.fill()
        c.stroke()
        c.beginPath()
        c.moveTo(56, 48)
        c.lineTo(84, 18)
        c.moveTo(68, 48)
        c.lineTo(94, 24)
        c.stroke()
      } else {
        c.fillStyle = kind === 'gian' ? '#d9432f' : '#f8d56a'
        c.beginPath()
        c.arc(64, 50, 29, 0, 7)
        c.fill()
        c.stroke()
        c.beginPath()
        if (kind === 'gian') {
          c.arc(64, 70, 13, Math.PI * 1.15, Math.PI * 1.85)
          c.moveTo(46, 38)
          c.lineTo(58, 45)
          c.moveTo(82, 38)
          c.lineTo(70, 45)
        } else {
          c.arc(64, 52, 15, 0.2, Math.PI - 0.2)
          c.moveTo(53, 42)
          c.lineTo(53, 43)
          c.moveTo(75, 42)
          c.lineTo(75, 43)
        }
        c.stroke()
      }
    }),
  )
export const tagKey = (rarity: number, stars: number, level: number) => `n:${rarity}:${stars}:${level}`
/** Thẻ trên đầu nhân viên: độ hiếm (chữ và màu), số sao, cấp */
export const tagMat = (rarity: number, stars: number, level: number) =>
  matOf(tagKey(rarity, stars, level), () =>
    canvasTexture(384, 96, (c, w, h) => {
      const [bg, fg] = RARITY_STYLES[rarity]!
      c.fillStyle = '#fff8ea'
      c.strokeStyle = bg
      c.lineWidth = 8
      c.beginPath()
      c.roundRect(6, 10, w - 12, h - 20, 34)
      c.fill()
      c.stroke()
      c.fillStyle = bg
      c.beginPath()
      c.roundRect(6, 10, 128, h - 20, 34)
      c.fill()
      c.fillStyle = fg
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = `800 ${RARITY[rarity]!.length > 3 ? 42 : 50}px ${TITLE}`
      c.fillText(RARITY[rarity]!, 70, h / 2 + 5)
      for (let i = 0; i < 5; i++) {
        c.fillStyle = i < stars ? '#f2a922' : '#e2d6bf'
        star(c, 154 + i * 27, h / 2, 14)
      }
      c.fillStyle = '#3b2418'
      c.font = `700 38px ${TITLE}`
      c.fillText(`c${level}`, 326, h / 2 + 4)
    }),
  )
export const textMat = (text: string, color = '#2f6b2f') =>
  new THREE.SpriteMaterial({
    map: canvasTexture(320, 96, (c, w, h) => {
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = `800 62px ${TITLE}`
      c.lineWidth = 12
      c.lineJoin = 'round'
      c.strokeStyle = '#fff6e5'
      c.strokeText(text, w / 2, h / 2 + 4)
      c.fillStyle = color
      c.fillText(text, w / 2, h / 2 + 4)
    }),
    depthTest: false,
    transparent: true,
    toneMapped: false,
  })

/** Kho hình phẳng dùng lại; mỗi khung: begin, put..., end */
export class Marks {
  root = new THREE.Group()
  private list: THREE.Sprite[] = []
  private n = 0
  begin() {
    this.n = 0
  }
  put(mat: THREE.SpriteMaterial, x: number, y: number, z: number, w: number, h: number) {
    let s = this.list[this.n]
    if (!s) {
      s = new THREE.Sprite(mat)
      s.center.set(0.5, 0)
      s.renderOrder = 10
      this.list.push(s)
      this.root.add(s)
    }
    this.n++
    s.material = mat
    s.visible = true
    s.position.set(x, y, z)
    s.scale.set(w, h, 1)
  }
  end() {
    for (let i = this.n; i < this.list.length; i++) this.list[i]!.visible = false
  }
}
