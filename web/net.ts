import type { Reply } from '../src/shared/protocol.ts'
import type { Action, EnhanceResult } from '../src/shared/types.ts'
import { createHost } from './host.ts'
import type { FromHost, ToHost } from './protocol.ts'
import HostWorker from './worker.ts?worker&inline'

/** Bản web của src/client/net.ts: cùng tên hàm, nhưng ván chạy ngay trong trình duyệt */
const listeners = new Map<string, ((data: any) => void)[]>()
const waiting = new Map<number, (r: unknown) => void>()
let post: (m: ToHost) => void = () => {}
let ids = 0
let alive = false

function receive(m: FromHost) {
  if ('id' in m) {
    waiting.get(m.id)?.(m.reply)
    waiting.delete(m.id)
    return
  }
  if (m.ev === 'connect') socket.connected = true
  if (m.ev === 'lasting') warnNoSave(!m.data)
  for (const fn of listeners.get(m.ev) ?? []) fn(m.data)
}
function startHere() {
  if (alive) return
  alive = true
  post = createHost((m) => queueMicrotask(() => receive(m)))
}
function start() {
  document.getElementById('boot')?.remove()
  try {
    const w = new HostWorker()
    // trình duyệt chặn worker thì chạy ván ngay trong trang
    const giveUp = setTimeout(() => (w.terminate(), startHere()), 5000)
    w.onerror = (e) => {
      console.error('Worker lỗi:', e.message)
      clearTimeout(giveUp)
      if (!alive) startHere()
    }
    w.onmessage = (e: MessageEvent<FromHost>) => {
      if (!alive) {
        clearTimeout(giveUp)
        alive = true
        post = (m) => w.postMessage(m)
      }
      receive(e.data)
    }
  } catch {
    startHere()
  }
}

export const socket = {
  connected: false,
  on(ev: string, fn: (data: any) => void) {
    listeners.set(ev, [...(listeners.get(ev) ?? []), fn])
  },
  connect: start,
}

/** mã ván đang mở, để mở lại đúng ván khi trang được cập nhật */
let playing = ''
export function send<T = object>(ev: string, data: object = {}): Promise<Reply<T>> {
  if (!socket.connected) return Promise.resolve({ ok: false, msg: 'Game đang khởi động, chờ một chút nhé.' })
  return new Promise((done) => {
    const id = ++ids
    waiting.set(id, (r) => {
      const x = r as Reply<{ code?: string }>
      if (x.ok && (ev === 'solo' || ev === 'join')) playing = x.code ?? ''
      if (ev === 'leave') playing = ''
      done(r as Reply<T>)
    })
    post({ id, ev, data: data as Record<string, unknown> })
  })
}
export const act = (a: Action) => send<{ msg?: string; enhance?: EnhanceResult }>('act', a)

const saveNow = () => void (playing && send('save'))
addEventListener('pagehide', saveNow)
document.addEventListener('visibilitychange', () => document.hidden && saveNow())

interface Hot {
  snapshot(fn: () => unknown): void
  ready(fn: (d: { playing?: string }) => void): void
}
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot
hot?.snapshot?.(() => (saveNow(), { playing }))
hot?.ready?.((d) => {
  if (!d?.playing) return
  const again = () => void send('join', { code: d.playing })
  if (socket.connected) again()
  else socket.on('connect', again)
})

function warnNoSave(show: boolean) {
  document.getElementById('nosave')?.remove()
  if (!show) return
  const box = document.createElement('div')
  box.id = 'nosave'
  box.setAttribute('role', 'status')
  box.textContent = 'Trình duyệt đang không cho lưu ván. Bạn vẫn chơi được, nhưng đóng trang là mất phần chưa lưu.'
  const ok = document.createElement('button')
  ok.textContent = 'Đã hiểu'
  ok.onclick = () => box.remove()
  box.append(ok)
  document.body.append(box)
}
