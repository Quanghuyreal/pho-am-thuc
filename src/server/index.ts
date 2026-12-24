import { randomInt } from 'node:crypto'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import { CONFIG } from '../shared/config.ts'
import type { BotSetup, Reply } from '../shared/protocol.ts'
import { normalizeHours } from '../shared/rules/pace.ts'
import { Room, type Conn } from './room.ts'
import { CODE, Store } from './store.ts'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const DIST = join(ROOT, 'dist')
const PORT = Number(process.env.PORT ?? 3000)
const store = new Store(process.env.DATA_DIR ?? join(ROOT, 'data', 'saves'))
const rooms = new Map<string, Room>()

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }

const http = createServer((req, res) => {
  let path: string
  try {
    path = decodeURIComponent((req.url ?? '/').split('?')[0]!)
  } catch {
    res.writeHead(400).end()
    return
  }
  let file = normalize(join(DIST, path))
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    res.writeHead(403).end()
    return
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html')
  if (!existsSync(file)) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Chưa có bản dựng. Hãy chạy: npm start')
    return
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' })
  createReadStream(file).pipe(res)
})

const io = new Server(http, { maxHttpBufferSize: 1e5, perMessageDeflate: { threshold: 4096 } })

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function newCode(): string {
  for (;;) {
    const c = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
    if (!rooms.has(c) && !store.index.has(c)) return c
  }
}
function findRoom(raw: unknown): Room | null {
  const code = String(raw ?? '').trim().toUpperCase()
  if (!CODE.test(code)) return null
  const r = rooms.get(code)
  if (r) return r
  if (!store.index.has(code)) return null
  try {
    const x = Room.restore(store, store.load(code))
    rooms.set(code, x)
    return x
  } catch (e) {
    console.error('Không tải được phòng', code, e)
    return null
  }
}

const no = (msg: string): Reply => ({ ok: false, msg })
type Ack = (r: unknown) => void

io.on('connection', (socket) => {
  const token = String(socket.handshake.auth?.token ?? '')
  if (!/^[\w-]{16,64}$/.test(token)) {
    socket.disconnect(true)
    return
  }
  const conn: Conn = { socket, token, room: null, seat: -1, focus: null, map: false, dirty: true }
  const leave = () => {
    const r = conn.room
    r?.detach(conn)
    if (r && !r.state && !r.conns.size) rooms.delete(r.code)
  }

  // chặn gửi dồn dập và lỗi dữ liệu làm sập server
  let quota = 60
  const refill = setInterval(() => (quota = 60), 1000)
  const on = <T>(ev: string, fn: (m: T) => unknown) =>
    socket.on(ev, (m: T, ack?: Ack) => {
      const reply = typeof ack === 'function' ? ack : typeof m === 'function' ? (m as Ack) : () => {}
      if (--quota < 0) return reply(no('Bạn thao tác quá nhanh, chờ một chút nhé.'))
      try {
        reply(fn((m && typeof m === 'object' ? m : {}) as T) ?? { ok: true })
      } catch (e) {
        console.error(`Lỗi khi xử lý ${ev}:`, e)
        reply(no('Có lỗi xảy ra, hãy thử lại.'))
      }
    })

  on('saves', () => ({ ok: true, games: store.listFor(token) }))
  on('deleteSave', (m: { code: string }) => {
    const g = store.index.get(String(m.code))
    if (!g || !g.solo || !g.tokens.includes(token)) return no('Không xóa được ván này.')
    if (rooms.get(g.code)?.conns.size) return no('Ván này đang mở, hãy thoát ván rồi mới xóa.')
    rooms.delete(g.code)
    store.remove(g.code)
  })
  on('solo', (m: { name: string; shop: string; cuisine: string; hours: number; bots: BotSetup[]; small?: number; openAll?: boolean }) => {
    leave()
    const bots = Array.isArray(m.bots) ? m.bots.slice(0, CONFIG.start.maxPlayers - 1) : []
    if (!bots.length) return no('Chọn ít nhất một đối thủ máy.')
    const r = new Room(store, newCode(), true, m.hours === 0 ? 0 : normalizeHours(m.hours))
    r.addHuman(token, m.name, m.shop, m.cuisine)
    for (const b of bots) r.addBot(b ?? {})
    if (m.small !== undefined) r.setSmall(m.small)
    r.openAll = !!m.openAll
    const s = r.start()
    if (!s.ok) return s
    rooms.set(r.code, r)
    r.attach(conn, 0)
    return { ok: true, code: r.code }
  })
  on('create', (m: { name: string; shop: string; cuisine: string; hours: number; small?: number; openAll?: boolean }) => {
    leave()
    const r = new Room(store, newCode(), false, normalizeHours(m.hours))
    if (m.small !== undefined) r.setSmall(m.small)
    r.openAll = !!m.openAll
    rooms.set(r.code, r)
    r.attach(conn, r.addHuman(token, m.name, m.shop, m.cuisine))
    return { ok: true, code: r.code }
  })
  on('join', (m: { code: string; name: string; shop: string; cuisine: string }) => {
    const r = findRoom(m.code)
    if (!r) {
      // ván cũ không mở được thì nói rõ lý do cho đúng người từng chơi ván đó
      const old = store.index.get(String(m.code ?? '').trim().toUpperCase())
      return no(old?.problem && old.tokens.includes(token) ? old.problem : 'Không tìm thấy phòng với mã này.')
    }
    if (conn.room === r) return { ok: true, code: r.code }
    const mine = r.seats.findIndex((s) => s.token === token)
    if (mine < 0) {
      if (r.solo) return no('Không tìm thấy phòng với mã này.')
      if (r.state) return no('Ván này đã bắt đầu.')
      if (r.seats.length >= CONFIG.start.maxPlayers) return no('Phòng đã đủ người.')
    }
    leave()
    r.attach(conn, mine >= 0 ? mine : r.addHuman(token, m.name, m.shop, m.cuisine))
    return { ok: true, code: r.code }
  })
  on('leave', leave)
  on('lobby', (m: Parameters<Room['lobbyEdit']>[1]) => {
    if (!conn.room) return no('Bạn chưa ở trong phòng.')
    const res = conn.room.lobbyEdit(conn.seat, m)
    conn.room.pushLobby()
    return res
  })
  on('start', () => {
    if (!conn.room) return no('Bạn chưa ở trong phòng.')
    if (conn.seat !== 0) return no('Chỉ chủ phòng được bắt đầu.')
    return conn.room.start()
  })
  on('act', (a: Parameters<Room['act']>[1]) => conn.room?.act(conn, a) ?? no('Bạn chưa ở trong phòng.'))
  on('focus', (m: { branch?: number; map?: boolean }) => {
    if (m.branch !== undefined) conn.focus = Number(m.branch)
    if (m.map !== undefined) conn.map = !!m.map
  })
  on('propose', (m: { kind: 'speed'; value: number }) => conn.room?.propose(conn.seat, m.kind, Number(m.value ?? 0)) ?? no('Bạn chưa ở trong phòng.'))
  on('answer', (m: { yes: boolean }) => conn.room?.answer(conn.seat, !!m.yes) ?? no('Bạn chưa ở trong phòng.'))
  on('extend', (m: { yes: boolean }) => conn.room?.extend(conn.seat, !!m.yes) ?? no('Bạn chưa ở trong phòng.'))
  socket.on('disconnect', () => {
    clearInterval(refill)
    leave()
  })
})

let last = performance.now()
let pushAt = 0
setInterval(() => {
  const now = performance.now()
  const dt = (now - last) / 1000
  last = now
  const push = now - pushAt >= 200
  if (push) pushAt = now
  for (const r of rooms.values()) {
    try {
      r.step(dt)
      if (push) r.push(now)
    } catch (e) {
      console.error(`Phòng ${r.code} gặp lỗi, tạm dừng:`, e)
      r.paused = true
    }
    // phòng vắng quá 10 phút: cất khỏi bộ nhớ, tệp lưu vẫn còn
    if (!r.conns.size && Date.now() - r.idleSince > 600_000) {
      r.save()
      rooms.delete(r.code)
    }
  }
}, 50)

const shutdown = () => {
  for (const r of rooms.values()) r.save()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

http.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE') console.error(`Cổng ${PORT} đang bận. Đặt cổng khác bằng biến PORT, ví dụ PORT=3001.`)
  else console.error(e)
  process.exit(1)
})
http.listen(PORT, () => {
  const ips = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n!.address)
  if (process.env.DEV) console.log(`Server game chạy ở cổng ${PORT}`)
  else {
    console.log('\n  Phố Ẩm Thực đã mở cửa!\n')
    console.log(`  Trên máy này:            http://localhost:${PORT}`)
    for (const ip of ips) console.log(`  Bạn bè cùng mạng Wi-Fi:  http://${ip}:${PORT}`)
    console.log('\n  Nhấn Ctrl + C để tắt (ván chơi đã được lưu).\n')
  }
})
