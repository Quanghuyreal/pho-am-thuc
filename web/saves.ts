import type { RoomFile, RoomStore } from '../src/server/roomfile.ts'
import type { SavedGame } from '../src/shared/protocol.ts'

const wait = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, fail) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })
const note = (f: RoomFile): SavedGame => ({ code: f.code, solo: f.solo, day: f.state.day, totalDays: f.state.totalDays, status: f.state.status, names: f.seats.map((s) => s.name), updated: f.updated })

/** Nơi cất ván trong trình duyệt (IndexedDB). Trình duyệt không cho lưu thì giữ tạm trong bộ nhớ. */
export class Saves implements RoomStore {
  /** ván không mở được và lý do, để hiện trong danh sách; ván đó vẫn được giữ nguyên */
  problems = new Map<string, string>()
  private db: IDBDatabase | null = null
  /** ván chưa ghi được xuống trình duyệt, luôn mới hơn bản đã ghi */
  private memory = new Map<string, RoomFile>()
  private lost = false
  private onState: (lasting: boolean) => void

  /** onState(false): từ giờ đóng trang là mất phần chưa lưu; onState(true): đã lưu lại được */
  constructor(onState: (lasting: boolean) => void) {
    this.onState = onState
  }
  async open(): Promise<void> {
    try {
      this.db = await new Promise<IDBDatabase>((ok, fail) => {
        const r = indexedDB.open('pho-am-thuc', 1)
        // có trình duyệt không trả lời gì cả, đừng để người chơi chờ mãi
        const late = setTimeout(() => fail(new Error('Bộ nhớ trình duyệt không trả lời')), 3000)
        r.onupgradeneeded = () => {
          r.result.createObjectStore('games', { keyPath: 'code' })
          r.result.createObjectStore('list', { keyPath: 'code' })
        }
        r.onsuccess = () => (clearTimeout(late), ok(r.result))
        r.onerror = r.onblocked = () => (clearTimeout(late), fail(r.error))
      })
      this.db.onclose = () => (this.db = null)
      this.db.onversionchange = () => (this.db?.close(), (this.db = null))
    } catch {
      this.db = null
      this.report(true)
    }
  }
  private report(lost: boolean) {
    if (lost !== this.lost) this.onState(!lost)
    this.lost = lost
  }
  private async write(run: (t: IDBTransaction) => void) {
    const t = this.db!.transaction(['games', 'list'], 'readwrite')
    run(t)
    await new Promise<void>((ok, fail) => {
      t.oncomplete = () => ok()
      t.onabort = () => fail(t.error)
    })
  }
  /** Room gọi hàm này; ván và dòng trong danh sách luôn được ghi cùng nhau */
  save(f: RoomFile) {
    void this.put(f)
  }
  private async put(f: RoomFile) {
    const run = (t: IDBTransaction) => (t.objectStore('games').put(f), t.objectStore('list').put(note(f)))
    try {
      await this.write(run)
      this.memory.delete(f.code)
      this.report(false)
    } catch {
      // ván vẫn chạy trong lúc chờ nên phải chép ra, không giữ tham chiếu
      this.memory.set(f.code, structuredClone(f))
      this.report(true)
      // điện thoại có thể tự ngắt bộ nhớ khi trang nằm nền: nối lại để lần lưu sau ghi được
      if (!this.db && globalThis.indexedDB) await this.open()
    }
  }
  async load(code: string): Promise<RoomFile | null> {
    const m = this.memory.get(code)
    if (m) return structuredClone(m)
    return this.db ? ((await wait<RoomFile | undefined>(this.db.transaction('games').objectStore('games').get(code))) ?? null) : null
  }
  async list(): Promise<SavedGame[]> {
    const all = new Map<string, SavedGame>()
    if (this.db) for (const g of await wait<SavedGame[]>(this.db.transaction('list').objectStore('list').getAll())) all.set(g.code, g)
    for (const f of this.memory.values()) all.set(f.code, note(f))
    return [...all.values()].map((g) => (this.problems.has(g.code) ? { ...g, problem: this.problems.get(g.code) } : g)).sort((a, b) => b.updated - a.updated)
  }
  async remove(code: string): Promise<void> {
    this.memory.delete(code)
    if (this.db) await this.write((t) => (t.objectStore('games').delete(code), t.objectStore('list').delete(code)))
  }
}
