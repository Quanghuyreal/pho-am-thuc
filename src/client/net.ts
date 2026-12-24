import { io } from 'socket.io-client'
import type { Reply } from '../shared/protocol.ts'
import type { Action, EnhanceResult } from '../shared/types.ts'

/** Mã riêng của trình duyệt này, dùng để nhận lại chỗ ngồi khi vào lại phòng */
function token(): string {
  try {
    let t = localStorage.getItem('pat-token')
    if (!t) {
      t = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('')
      localStorage.setItem('pat-token', t)
    }
    return t
  } catch {
    return Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
  }
}

export const socket = io({ auth: { token: token() }, transports: ['websocket', 'polling'], autoConnect: false })

export function send<T = object>(ev: string, data: object = {}): Promise<Reply<T>> {
  return new Promise((done) => {
    if (!socket.connected && ev !== 'saves') return done({ ok: false, msg: 'Đang mất kết nối với máy chủ.' })
    socket.timeout(8000).emit(ev, data, (err: unknown, r: Reply<T>) => done(err ? { ok: false, msg: 'Máy chủ không trả lời.' } : r))
  })
}
export const act = (a: Action) => send<{ msg?: string; enhance?: EnhanceResult }>('act', a)
