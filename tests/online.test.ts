import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Live, LobbyView } from '../src/shared/protocol.ts'
import type { ClientView } from '../src/shared/view.ts'
import { Room, type Conn } from '../src/server/room.ts'
import { Store } from '../src/server/store.ts'

const PORT = 3977
const dir = mkdtempSync(join(tmpdir(), 'pho-am-thuc-'))
let server: ChildProcess

function boot() {
  return new Promise<void>((ok, fail) => {
    server = spawn(process.execPath, ['src/server/index.ts'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir } })
    server.stdout!.on('data', (d) => /cổng/.test(String(d)) && ok())
    server.stderr!.on('data', (d) => console.error(String(d)))
    server.on('exit', (c) => c && fail(new Error(`server thoát ${c}`)))
  })
}
const stop = () => new Promise<void>((ok) => (server.once('exit', () => ok()), server.kill()))

class Guest {
  s: Socket
  view: ClientView | null = null
  live: Live | null = null
  lobby: LobbyView | null = null
  constructor(token: string) {
    this.s = io(`http://127.0.0.1:${PORT}`, { auth: { token }, transports: ['websocket'], reconnection: false })
    this.s.on('view', (v) => (this.view = v))
    this.s.on('live', (v) => (this.live = v))
    this.s.on('lobby', (v) => (this.lobby = v))
  }
  send(ev: string, d: object = {}): Promise<any> {
    return this.s.timeout(3000).emitWithAck(ev, d)
  }
}
async function until(f: () => unknown, ms = 4000) {
  const end = Date.now() + ms
  while (!f()) {
    if (Date.now() > end) throw new Error(`Chờ quá lâu: ${f}`)
    await new Promise((r) => setTimeout(r, 20))
  }
}
const A = 'nguoi-choi-a-0123456789'
const B = 'nguoi-choi-b-0123456789'

beforeAll(boot)
afterAll(async () => {
  await stop()
  rmSync(dir, { recursive: true, force: true })
})

describe('phòng online qua mạng thật', () => {
  it('chủ phòng rời phòng chờ thì người thật vào sớm nhất lên thay, kể cả khi máy ngồi trước', async () => {
    const a = new Guest(A)
    const b = new Guest(B)
    const { code } = await a.send('create', { name: 'An', shop: 'Bún An', cuisine: 'chauAu', hours: 1 })
    await a.send('lobby', { addBot: { level: 'vua' } })
    expect((await b.send('join', { code, name: 'Bình', shop: 'Cơm Bình' })).ok).toBe(true)
    await a.send('leave')
    await until(() => b.lobby?.seats.length === 2)
    expect(b.lobby!.seats[0]).toMatchObject({ name: 'Bình', isAI: false, host: true, you: true })
    expect((await b.send('lobby', { hours: 3 })).ok).toBe(true)
    await b.send('leave')
    a.s.close()
    b.s.close()
  })
  it('tạo phòng, mời bạn, thêm máy, chơi, mất mạng, vào lại, khởi động lại máy chủ', async () => {
    let a = new Guest(A)
    let b = new Guest(B)
    const { code } = await a.send('create', { name: 'An', shop: 'Bún An', cuisine: 'chauAu', hours: 1 })
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    expect((await b.send('join', { code: 'ZZZZZZ' })).ok).toBe(false)
    expect((await b.send('join', { code: code.toLowerCase(), name: '<b>Bình</b>', shop: '' })).ok).toBe(true)
    // chỉ chủ phòng chỉnh được
    expect((await b.send('lobby', { hours: 5 })).ok).toBe(false)
    expect((await b.send('start')).ok).toBe(false)
    // ai cũng tự đổi được hướng ẩm thực của mình, giá trị lạ bị từ chối
    expect((await b.send('lobby', { cuisine: 'chauMy' })).ok).toBe(true)
    expect((await b.send('lobby', { cuisine: 'saoHoa' })).ok).toBe(false)
    await a.send('lobby', { addBot: { level: 'kho' } })
    await a.send('lobby', { hours: 2 })
    await until(() => b.lobby?.seats.length === 3 && b.lobby.hours === 2)
    expect(b.lobby!.seats[1]!.name).not.toMatch(/[<>]/)
    expect(b.lobby!.seats[2]!.isAI).toBe(true)
    expect(b.lobby!.seats.slice(0, 2).map((x) => x.cuisine)).toEqual(['chauAu', 'chauMy'])
    expect(['chauA', 'trungDong']).toContain(b.lobby!.seats[2]!.cuisine)

    expect((await a.send('start')).ok).toBe(true)
    await until(() => a.view && b.view && a.live && b.live)
    expect(a.view!.you).toBe(0)
    expect(b.view!.you).toBe(1)
    expect(a.view!.totalDays).toBe(40)

    // người lạ không chen vào được, và không ai thấy tiền của người khác
    const c = new Guest('nguoi-la-c-0123456789xx')
    expect((await c.send('join', { code })).ok).toBe(false)
    expect(JSON.stringify(b.view!.players[0])).not.toMatch(/"cash"/)
    expect((await c.send('act', { type: 'fairWages' })).ok).toBe(false)
    c.s.close()

    // ghé thăm: thấy cách bày trí của A nhưng không thấy sổ sách
    const shopA = a.view!.branches[0]!.id
    expect(b.view!.branches.some((x) => x.id === shopA)).toBe(false)
    await b.send('focus', { branch: shopA })
    await until(() => b.live?.branch?.id === shopA)
    expect(b.live!.branch!.items.length).toBeGreaterThan(3)
    expect(b.live!.branch!.kind).toBe('chauAu')
    expect(JSON.stringify(b.live!.branch)).not.toMatch(/"(stats|wage|revenue|invested|cash)"/)

    // máy chủ kiểm tra lệnh: B không đổi được giá quán của A
    const branchA = a.view!.branches[0]!.id
    expect((await b.send('act', { type: 'setBranchPrice', branch: branchA, mul: 1.5 })).ok).toBe(false)
    expect((await b.send('act', { type: 'khongCo' })).ok).toBe(false)
    expect((await b.send('act', { type: 'borrow', amount: -5 })).ok).toBe(false)
    expect((await b.send('act', { type: 'borrow', amount: 'NaN' })).ok).toBe(false)

    // tạm dừng và đổi tốc độ phải được mọi người đồng ý
    await b.send('propose', { kind: 'pause', value: 0 })
    await until(() => a.live?.room.vote?.kind === 'pause')
    expect(a.live!.room.paused).toBe(false)
    await a.send('answer', { yes: true })
    await until(() => a.live!.room.paused)
    const t = a.live!.phaseTime
    await new Promise((r) => setTimeout(r, 400))
    expect(a.live!.phaseTime).toBe(t)
    await a.send('propose', { kind: 'resume', value: 0 })
    await until(() => b.live?.room.vote?.kind === 'resume')
    await b.send('answer', { yes: true })
    await until(() => !a.live!.room.paused)
    await a.send('propose', { kind: 'speed', value: 4 })
    await until(() => b.live?.room.vote)
    await b.send('answer', { yes: false })
    await until(() => !b.live!.room.vote)
    expect(b.live!.room.speed).toBe(1)

    // B rớt mạng: máy quản lý thay, ván vẫn chạy; B vào lại đúng chỗ cũ
    b.s.close()
    await until(() => a.view!.players[1]!.substitute)
    const before = a.live!.phaseTime
    await until(() => a.live!.phaseTime > before)
    b = new Guest(B)
    const mine = await b.send('saves')
    expect(mine.games.map((g: { code: string }) => g.code)).toContain(code)
    expect((await b.send('join', { code })).ok).toBe(true)
    await until(() => b.view?.you === 1 && !b.view.players[1]!.substitute)

    // máy chủ khởi động lại: phòng vẫn còn
    const day = a.view!.day
    a.s.close()
    b.s.close()
    await new Promise((r) => setTimeout(r, 300))
    await stop()
    expect(readdirSync(dir)).toContain(`${code}.json`)
    await boot()
    a = new Guest(A)
    expect((await a.send('join', { code })).ok).toBe(true)
    await until(() => a.view && a.live)
    expect(a.view!.day).toBeGreaterThanOrEqual(day)
    expect(a.view!.players[0]!.substitute).toBe(false)
    expect(a.view!.players[1]!.substitute).toBe(true)
    a.s.close()
  }, 30000)

  it('chơi với máy: rời ván thì dừng lại, vào lại chơi tiếp, chỉ chủ xóa được', async () => {
    const a = new Guest(A)
    const r = await a.send('solo', { name: 'An', shop: 'Bún An', hours: 0, bots: [{ level: 'de' }] })
    expect(r.ok).toBe(true)
    await until(() => a.live && a.live.phaseTime > 0)
    expect(a.view!.totalDays).toBe(0)
    await a.send('propose', { kind: 'speed', value: 4 })
    await until(() => a.live!.room.running === 4)
    await a.send('leave')
    const b = new Guest(B)
    expect((await b.send('join', { code: r.code })).ok).toBe(false)
    expect((await b.send('deleteSave', { code: r.code })).ok).toBe(false)
    a.live = null
    await a.send('join', { code: r.code })
    await until(() => a.live)
    expect(a.live!.room.paused).toBe(true)
    await a.send('leave')
    expect((await a.send('deleteSave', { code: r.code })).ok).toBe(true)
    expect((await a.send('join', { code: r.code })).ok).toBe(false)
    a.s.close()
    b.s.close()
  }, 15000)
})

describe('gia hạn khi hết giờ', () => {
  const store = new Store(join(dir, 'rieng'))
  const setup = () => {
    const r = new Room(store, 'ABCDEF', false, 1)
    const conn = (seat: number): Conn => {
      const c = { socket: { emit() {} }, token: '', room: null, seat, focus: null, dirty: true } as unknown as Conn
      r.attach(c, seat)
      return c
    }
    r.addHuman(A, 'An', '')
    r.addHuman(B, 'Bình', '')
    const cs = [conn(0), conn(1)]
    r.start()
    r.state!.status = 'timeUp'
    return { r, cs }
  }
  it('mọi người đồng ý mới được gia hạn 1 giờ', () => {
    const { r } = setup()
    r.extend(0, true)
    expect(r.state!.status).toBe('timeUp')
    r.extend(1, true)
    expect(r.state!.status).toBe('playing')
    expect(r.state!.totalDays).toBe(40)
  })
  it('một người từ chối thì ván kết thúc', () => {
    const { r } = setup()
    r.extend(0, true)
    r.extend(1, false)
    expect(r.state!.status).toBe('ended')
  })
  it('người chưa trả lời rời đi thì không cản người còn lại', () => {
    const { r, cs } = setup()
    r.extend(0, true)
    r.detach(cs[1]!)
    expect(r.state!.status).toBe('playing')
  })
})
