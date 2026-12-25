import type { AiLevel, Cuisine, GameState, Personality } from '../shared/types.ts'

/** Nội dung một ván được lưu. Tệp này không dùng gì của Node để bản web (web/) dùng chung được. */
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
/** Nơi cất ván: tệp trên máy chủ, hoặc bộ nhớ trình duyệt ở bản web */
export interface RoomStore {
  save(r: RoomFile): void
}

export const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE = /^[A-HJ-NP-Z2-9]{6}$/
