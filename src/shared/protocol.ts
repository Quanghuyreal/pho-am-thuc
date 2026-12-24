import type { AiLevel, Cuisine, CustomerType, GameEvent, GameStatus, Personality } from './types.ts'
import type { AuctionView, BranchView, ClientView } from './view.ts'

export interface SeatView {
  id: number
  name: string
  shop: string
  isAI: boolean
  level: AiLevel
  personality: Personality
  cuisine: Cuisine
  connected: boolean
  you: boolean
  host: boolean
}
export interface LobbyView {
  code: string
  hours: number
  /** số nhà đầu tư nhỏ sẽ vào ván, và phòng có mở hết tính năng từ đầu không */
  small: number
  openAll: boolean
  seats: SeatView[]
}
export interface VoteView {
  kind: VoteKind
  value: number
  by: number
  yes: number[]
  need: number[]
  endsIn: number
}
export type VoteKind = 'speed' | 'pause' | 'resume' | 'extend'

export interface RoomInfo {
  code: string
  solo: boolean
  speed: number
  /** tốc độ đang chạy thật: tự về x1 khi có đấu giá hoặc thâu tóm liên quan tới người chơi */
  running: number
  paused: boolean
  vote: VoteView | null
  /** ai đã chọn gia hạn khi hết giờ */
  extend: number[]
  connected: number[]
}

/** Gói nhỏ gửi 5 lần mỗi giây */
export interface Live {
  day: number
  phase: 'open' | 'closed'
  phaseTime: number
  status: GameStatus
  cash: number
  gems: number
  reputation: number
  event: GameEvent | null
  branch: BranchView | null
  auctions: AuctionView[]
  takeovers: ClientView['takeovers']
  landRequests: ClientView['landRequests']
  buyouts: ClientView['buyouts']
  /** rỗng khi không mở bản đồ */
  walkers: WalkerView[]
  room: RoomInfo
}

/** Nhóm khách đang đi bộ giữa hai quán; chỉ gửi khi người chơi mở bản đồ */
export interface WalkerView {
  id: number
  type: CustomerType
  look: number
  /** mã lô của quán vừa rời và quán đang tới */
  from: number
  to: number
  t: number
  dur: number
  quit: boolean
}
export interface SavedGame {
  code: string
  solo: boolean
  day: number
  totalDays: number
  status: GameStatus
  names: string[]
  updated: number
  /** lý do không mở được ván này, nếu có */
  problem?: string
}
export interface BotSetup {
  level: AiLevel
  personality: Personality | null
}
export type Reply<T = object> = ({ ok: true } & T) | { ok: false; msg: string }
