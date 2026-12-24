import { mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deserialize } from '../shared/rules/save.ts'
import type { SavedGame } from '../shared/protocol.ts'
import type { AiLevel, Cuisine, GameState, Personality } from '../shared/types.ts'

export interface Seat {
  token: string | null
  name: string
  shop: string
  isAI: boolean
  level: AiLevel
  personality: Personality
  cuisine: Cuisine
}
export interface RoomFile {
  code: string
  solo: boolean
  hours: number
  small?: number
  openAll?: boolean
  seats: Seat[]
  updated: number
  state: GameState
}

export const CODE = /^[A-HJ-NP-Z2-9]{6}$/

export class Store {
  dir: string
  index = new Map<string, SavedGame & { tokens: string[] }>()
  constructor(dir: string) {
    this.dir = dir
    mkdirSync(dir, { recursive: true })
    for (const f of readdirSync(dir)) {
      const code = f.replace(/\.json$/, '')
      if (!f.endsWith('.json') || !CODE.test(code)) continue
      try {
        this.note(this.load(code))
      } catch (e) {
        console.warn(`Tệp lưu ${f} không mở được: ${(e as Error).message}`)
        this.noteBroken(code, (e as Error).message)
      }
    }
  }
  private note(r: RoomFile) {
    this.index.set(r.code, {
      code: r.code, solo: r.solo, day: r.state.day, totalDays: r.state.totalDays, status: r.state.status, names: r.seats.map((s) => s.name), updated: r.updated,
      tokens: r.seats.flatMap((s) => (s.token ? [s.token] : [])),
    })
  }
  /** Tệp không mở được vẫn hiện trong danh sách kèm lý do; không bao giờ sửa hay xóa tệp */
  private noteBroken(code: string, problem: string) {
    try {
      const raw = JSON.parse(readFileSync(this.path(code), 'utf8')) as Partial<RoomFile>
      const seats = raw.seats ?? []
      this.index.set(code, {
        code, solo: raw.solo !== false, day: raw.state?.day ?? 0, totalDays: raw.state?.totalDays ?? 0, status: 'ended', names: seats.map((s) => String(s.name)), updated: raw.updated ?? 0, problem,
        tokens: seats.flatMap((s) => (s.token ? [s.token] : [])),
      })
    } catch {
      /* tệp hỏng hẳn, không biết của ai */
    }
  }
  private path(code: string) {
    if (!CODE.test(code)) throw new Error('Mã phòng không hợp lệ.')
    return join(this.dir, `${code}.json`)
  }
  load(code: string): RoomFile {
    const raw = JSON.parse(readFileSync(this.path(code), 'utf8')) as Omit<RoomFile, 'state'> & { state: unknown }
    return { ...raw, code, state: deserialize(JSON.stringify(raw.state)) }
  }
  /** Ghi ra tệp tạm rồi đổi tên để không bao giờ để lại tệp dở dang */
  save(r: RoomFile) {
    const p = this.path(r.code)
    writeFileSync(p + '.tmp', JSON.stringify(r))
    renameSync(p + '.tmp', p)
    this.note(r)
  }
  remove(code: string) {
    this.index.delete(code)
    try {
      unlinkSync(this.path(code))
    } catch {
      /* chưa từng lưu */
    }
  }
  listFor(token: string): SavedGame[] {
    return [...this.index.values()]
      .filter((g) => g.tokens.includes(token))
      .sort((a, b) => b.updated - a.updated)
      .map(({ tokens: _t, ...g }) => g)
  }
}
