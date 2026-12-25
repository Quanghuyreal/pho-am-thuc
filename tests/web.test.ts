import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoomFile } from '../src/server/roomfile.ts'
import type { SavedGame } from '../src/shared/protocol.ts'
import type { ClientView } from '../src/shared/view.ts'
import { createHost } from '../web/host.ts'
import type { FromHost } from '../web/protocol.ts'

/** IndexedDB giả, vừa đủ cho phần lưu ván: chép dữ liệu khi ghi và khi đọc như bản thật */
class FakeDb {
  data = new Map<string, Map<string, unknown>>()
  full = false
  open() {
    const r: any = {}
    const tx = (_: unknown, mode = 'readonly') => {
      const t: any = { objectStore: (n: string) => {
        const m = this.data.get(n)!
        const ask = (v: () => unknown) => {
          const q: any = {}
          queueMicrotask(() => ((q.result = v()), q.onsuccess?.()))
          return q
        }
        return { get: (k: string) => ask(() => structuredClone(m.get(k))), getAll: () => ask(() => structuredClone([...m.values()])), put: (v: any) => { const c = structuredClone(v); if (!this.full) m.set(v.code, c) }, delete: (k: string) => m.delete(k) }
      } }
      if (mode === 'readwrite') queueMicrotask(() => (this.full ? t.onabort?.() : t.oncomplete?.()))
      return t
    }
    queueMicrotask(() => {
      r.result = { createObjectStore: (n: string) => this.data.set(n, new Map()), transaction: tx, close() {} }
      if (!this.data.size) r.onupgradeneeded()
      r.onsuccess()
    })
    return r
  }
}

/** Mở một trang mới: mỗi trang có phần chạy ván riêng, dùng chung bộ nhớ trình duyệt */
async function page() {
  const seen: { view: ClientView | null; live: any; lasting: boolean } = { view: null, live: null, lasting: true }
  const wait = new Map<number, (r: any) => void>()
  let ids = 0
  let up = () => {}
  const ready = new Promise<void>((ok) => (up = ok))
  const receive = createHost((m: FromHost) => {
    if ('id' in m) return wait.get(m.id)!(m.reply)
    if (m.ev === 'connect') up()
    if (m.ev === 'lasting') seen.lasting = m.data as boolean
    if (m.ev === 'view') seen.view = structuredClone(m.data) as ClientView
    if (m.ev === 'live') seen.live = structuredClone(m.data)
  })
  await ready
  const send = (ev: string, data: Record<string, unknown> = {}) => new Promise<any>((ok) => (wait.set(++ids, ok), receive({ id: ids, ev, data })))
  return { seen, send, games: async () => (await send('saves')).games as SavedGame[] }
}
const run = (sec: number) => vi.advanceTimersByTimeAsync(sec * 1000)
const SOLO = { name: 'Lan', shop: 'Quán Thử', cuisine: 'chauA', hours: 1, small: 2, bots: [{ level: 'de', personality: null }, { level: 'vua', personality: null }] }

let db: FakeDb
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance', 'Date'] })
  db = new FakeDb()
  vi.stubGlobal('indexedDB', db)
})
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const stored = (code: string) => db.data.get('games')!.get(code) as RoomFile

describe('Bản web: chạy và lưu ván trong trình duyệt', () => {
  it('chơi qua một ngày, thoát, tải lại trang rồi chơi tiếp đúng ván', async () => {
    const a = await page()
    const { ok, code } = await a.send('solo', SOLO)
    expect(ok).toBe(true)
    await run(190)
    expect(a.seen.view!.day).toBe(2)
    await a.send('leave')
    const before = stored(code)

    const b = await page()
    expect(await b.games()).toMatchObject([{ code, day: 2, solo: true, names: ['Lan', expect.any(String), expect.any(String)] }])
    expect(await b.send('join', { code })).toEqual({ ok: true, code })
    await run(1)
    // mở lại thì tạm dừng, đúng từng con số
    expect(b.seen.live.room.paused).toBe(true)
    expect(b.seen.live.cash).toBe(before.state.players[0]!.cash)
    expect(b.seen.view!.players.map((p) => p.name)).toEqual(before.state.players.map((p) => p.name))
    await b.send('propose', { kind: 'resume', value: 0 })
    await run(5)
    expect(b.seen.live.phaseTime).not.toBe(before.state.phaseTime)
    await b.send('leave')
  })

  it('đóng trang đột ngột sau khi mua bán vẫn giữ được thay đổi, kể cả lúc tạm dừng', async () => {
    const a = await page()
    const { code } = await a.send('solo', SOLO)
    await run(1)
    await a.send('propose', { kind: 'pause', value: 0 })
    const dish = a.seen.view!.branches[0]!.menu[0]!
    const price = (a.seen.view!.me.prices[dish] ?? 0) + 1
    const now = stored(code).state.players[0]!.prices[dish]
    const r = await a.send('act', { type: 'setPrice', dish, price: Math.max(price, (now ?? 0) + 1) })
    if (!r.ok) throw new Error(r.msg)
    await run(1.5)
    expect(stored(code).state.players[0]!.prices[dish]).not.toBe(now)
    await a.send('leave')
  })

  it('một ván không mở được ở hai thẻ cùng lúc, và không xóa được khi đang mở', async () => {
    const a = await page()
    const { code } = await a.send('solo', SOLO)
    const b = await page()
    expect(await b.send('join', { code })).toMatchObject({ ok: false, msg: expect.stringContaining('thẻ khác') })
    expect(await b.send('deleteSave', { code })).toMatchObject({ ok: false })
    expect(await a.send('deleteSave', { code })).toMatchObject({ ok: false })
    await a.send('leave')
    expect(await b.send('join', { code })).toMatchObject({ ok: true })
    await b.send('leave')
    expect(await b.send('deleteSave', { code })).toMatchObject({ ok: true })
    expect(await b.games()).toEqual([])
  })

  it('ván của bản game khác: báo lý do trong danh sách và giữ nguyên dữ liệu', async () => {
    const a = await page()
    const { code } = await a.send('solo', SOLO)
    await a.send('leave')
    stored(code).state.version = 99
    const kept = structuredClone(stored(code))
    expect(await a.send('join', { code })).toMatchObject({ ok: false, msg: expect.stringContaining('mới hơn') })
    expect((await a.games())[0]!.problem).toContain('mới hơn')
    expect(stored(code)).toEqual(kept)
  })

  it('trình duyệt chặn lưu: báo cho người chơi, vẫn chơi và mở lại được trong cùng trang', async () => {
    vi.stubGlobal('indexedDB', undefined)
    const a = await page()
    expect(a.seen.lasting).toBe(false)
    const { ok, code } = await a.send('solo', SOLO)
    expect(ok).toBe(true)
    await run(12)
    await a.send('leave')
    expect(await a.games()).toHaveLength(1)
    expect(await a.send('join', { code })).toMatchObject({ ok: true })
    await a.send('leave')
  })

  it('hết chỗ giữa ván thì báo, có chỗ lại thì lưu tiếp và thôi báo', async () => {
    const a = await page()
    const { code } = await a.send('solo', SOLO)
    db.full = true
    await run(12)
    expect(a.seen.lasting).toBe(false)
    const old = stored(code).state.phaseTime
    db.full = false
    await run(12)
    expect(a.seen.lasting).toBe(true)
    expect(stored(code).state.phaseTime).not.toBe(old)
    await a.send('leave')
  })

  it('lệnh lạ hoặc lệnh của bản có máy chủ bị từ chối êm', async () => {
    const a = await page()
    for (const ev of ['create', 'lobby', 'constructor', 'act']) expect(await a.send(ev)).toMatchObject({ ok: false })
    expect(await a.send('join', { code: 'KHONG!' })).toMatchObject({ ok: false })
  })
})
