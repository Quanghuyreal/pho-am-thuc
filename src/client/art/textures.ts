import type Phaser from 'phaser'

/** Nạp hình SVG thành texture của Phaser khi cần tới, dùng lại nếu đã có. */
type Img = Phaser.GameObjects.Image & { wantKey?: string }

let manager: Phaser.Textures.TextureManager
const waiting = new Map<string, Img[]>()
const RES = 2

export function initTextures(m: Phaser.Textures.TextureManager) {
  manager = m
  if (!m.exists('blank')) {
    const c = document.createElement('canvas')
    c.width = c.height = 2
    m.addCanvas('blank', c)
  }
}

function rasterize(key: string, svg: string, res: number, done: () => void) {
  const img = new Image()
  img.onload = () => {
    if (!manager.exists(key)) {
      const c = document.createElement('canvas')
      c.width = Math.ceil(img.width * res)
      c.height = Math.ceil(img.height * res)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      manager.addCanvas(key, c)
    }
    done()
  }
  img.onerror = () => console.error('Không vẽ được hình', key)
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

/** Gán hình cho sprite; hình được giữ đúng kích thước gốc của SVG nhân với `scale`. */
export function setTex<T extends Phaser.GameObjects.Image>(img: T, key: string, gen: () => string, scale = 1, res = RES): T {
  const it = img as Img
  if (it.wantKey === key && it.texture.key === key) return img
  it.wantKey = key
  it.setData('ts', scale / res)
  if (manager.exists(key)) {
    it.setTexture(key).setScale(scale / res)
    return img
  }
  const list = waiting.get(key)
  if (list) list.push(it)
  else {
    waiting.set(key, [it])
    rasterize(key, gen(), res, () => {
      for (const w of waiting.get(key) ?? []) if (w.active && w.wantKey === key) w.setTexture(key).setScale(w.getData('ts'))
      waiting.delete(key)
    })
  }
  return img
}

export const texturesPending = () => waiting.size
