import { Room, type Conn } from '../src/server/room.ts'
import { CODE, LETTERS } from '../src/server/roomfile.ts'
import { CONFIG } from '../src/shared/config.ts'
import type { BotSetup, Reply } from '../src/shared/protocol.ts'
import { normalizeHours } from '../src/shared/rules/pace.ts'
import { deserialize } from '../src/shared/rules/save.ts'
import type { FromHost, ToHost } from './protocol.ts'
import { Saves } from './saves.ts'

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => LETTERS[b % LETTERS.length]).join('')
const no = (msg: string): Reply => ({ ok: false, msg })
/** cất thêm giữa ngày, để đóng trang đột ngột chỉ mất tối đa chừng này (mili giây) */
const SAVE_EVERY = 10_000
/** người chơi vừa mua bán gì thì cất sớm hơn; gom các lần bấm liền nhau */
const SAVE_AFTER_ACT = 1000
const HOLD_WAIT = 2000
const BUSY = 'Ván này đang mở ở thẻ khác. Hãy đóng thẻ đó rồi thử lại.'

/** Máy chủ thu nhỏ cho một người chơi: dùng đúng Room và luật của bản có máy chủ (xem src/server/index.ts) */
export function createHost(post: (m: FromHost) => void) {
  const saves = new Saves((lasting) => post({ ev: 'lasting', data: lasting }))
  const token = 'nguoi-choi-tren-web'
  let room: Room | null = null
  let unlock = () => {}
  let changed = false
  const conn: Conn = { socket: { emit: (ev, data) => post({ ev, data }) }, token, room: null, seat: -1, focus: null, map: false, dirty: true }

  /** Một ván chỉ mở ở một thẻ, nếu không hai thẻ sẽ ghi đè ván của nhau. Trả về hàm nhả khóa, null là thẻ khác đang giữ. */
  const hold = (code: string): Promise<(() => void) | null> => {
    const locks = globalThis.navigator?.locks
    if (!locks) return Promise.resolve(() => {})
    return new Promise((ok) => {
      // chờ một chút: trang vừa tải lại thì thẻ cũ cần thời gian để nhả khóa
      locks
        .request(`pho-am-thuc-${code}`, { signal: AbortSignal.timeout(HOLD_WAIT) }, () => new Promise<void>((done) => ok(done)))
        .catch((e: Error) => ok(e.name === 'AbortError' || e.name === 'TimeoutError' ? null : () => {}))
    })
  }
  const leave = () => {
    room?.detach(conn)
    room = null
    unlock()
    unlock = () => {}
  }
  const enter = (r: Room, seat: number, free: () => void) => {
    room = r
    unlock = free
    changed = false
    conn.focus = null
    conn.map = false
    r.attach(conn, seat)
    return { ok: true, code: r.code }
  }

  const on: Record<string, (m: any) => unknown> = {
    saves: async () => ({ ok: true, games: await saves.list() }),
    deleteSave: async (m: { code: string }) => {
      if (room?.code === m.code) return no('Ván này đang mở, hãy thoát ván rồi mới xóa.')
      const free = await hold(m.code)
      if (!free) return no(BUSY)
      await saves.remove(m.code).finally(free)
    },
    solo: async (m: { name: string; shop: string; cuisine: string; hours: number; bots: BotSetup[]; small?: number; openAll?: boolean }) => {
      leave()
      const bots = Array.isArray(m.bots) ? m.bots.slice(0, CONFIG.start.maxPlayers - 1) : []
      if (!bots.length) return no('Chọn ít nhất một đối thủ máy.')
      const r = new Room(saves, newCode(), true, m.hours === 0 ? 0 : normalizeHours(m.hours))
      r.addHuman(token, m.name, m.shop, m.cuisine)
      for (const b of bots) r.addBot(b ?? {})
      if (m.small !== undefined) r.setSmall(m.small)
      r.openAll = !!m.openAll
      const s = r.start()
      return s.ok ? enter(r, 0, (await hold(r.code)) ?? (() => {})) : s
    },
    join: async (m: { code: string }) => {
      const code = String(m.code ?? '').trim().toUpperCase()
      if (room?.code === code) return { ok: true, code }
      if (!CODE.test(code)) return no('Không tìm thấy ván này.')
      // giữ khóa trước rồi mới đọc, để không đọc phải bản cũ hơn bản thẻ kia vừa cất
      const free = await hold(code)
      if (!free) return no(BUSY)
      try {
        const f = await saves.load(code)
        if (!f) return (free(), no('Không tìm thấy ván này.'))
        let r: Room
        try {
          r = Room.restore(saves, { ...f, state: deserialize(JSON.stringify(f.state)) })
        } catch (e) {
          const why = (e as Error).message
          saves.problems.set(code, why)
          return (free(), no(why))
        }
        leave()
        return enter(r, Math.max(0, r.seats.findIndex((s) => s.token === token)), free)
      } catch (e) {
        free()
        throw e
      }
    },
    leave,
    save: () => room?.save(),
    act: (a) => {
      const res = room?.act(conn, a) ?? no('Bạn chưa ở trong ván nào.')
      changed ||= res.ok
      return res
    },
    focus: (m: { branch?: number; map?: boolean }) => {
      if (m.branch !== undefined) conn.focus = Number(m.branch)
      if (m.map !== undefined) conn.map = !!m.map
    },
    propose: (m: { kind: 'speed'; value: number }) => room?.propose(conn.seat, m.kind, Number(m.value ?? 0)) ?? no('Bạn chưa ở trong ván nào.'),
    answer: (m: { yes: boolean }) => room?.answer(conn.seat, !!m.yes) ?? no('Bạn chưa ở trong ván nào.'),
    extend: (m: { yes: boolean }) => room?.extend(conn.seat, !!m.yes) ?? no('Bạn chưa ở trong ván nào.'),
  }

  let last = performance.now()
  let pushAt = 0
  let savedAt = last
  setInterval(() => {
    const now = performance.now()
    const dt = (now - last) / 1000
    last = now
    if (!room) return
    try {
      room.step(dt)
      if (now - pushAt >= 200) {
        pushAt = now
        room.push(now)
      }
      if ((changed && now - savedAt >= SAVE_AFTER_ACT) || (!room.paused && now - savedAt >= SAVE_EVERY)) {
        savedAt = now
        changed = false
        room.save()
      }
    } catch (e) {
      console.error('Ván gặp lỗi, tạm dừng:', e)
      room.paused = true
    }
  }, 50)

  // xử lý lần lượt để hai lệnh vào ván không chen nhau
  let queue: Promise<unknown> = saves.open().then(() => post({ ev: 'connect' }))
  return (m: ToHost) => {
    queue = queue.then(async () => {
      let reply: unknown
      try {
        reply = (await (Object.hasOwn(on, m.ev) ? on[m.ev]!(m.data) : no('Bản web chưa có phần này.'))) ?? { ok: true }
      } catch (e) {
        console.error(`Lỗi khi xử lý ${m.ev}:`, e)
        reply = no('Có lỗi xảy ra, hãy thử lại.')
      }
      post({ id: m.id, reply })
    })
  }
}
