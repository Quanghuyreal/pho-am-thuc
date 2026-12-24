export type Role = 'chef' | 'waiter' | 'cleaner' | 'cashier' | 'manager'
export type SkillId = 'monNuoc' | 'monNuong' | 'tietKiem' | 'kheoNoi' | 'chamChi' | 'nhanhTay' | 'hamHoc' | 'lanhDao'
export type CustomerType = 'binhDan' | 'giaDinh' | 'sanhAn' | 'khachVoi'
export type Zone = 'ngoaiO' | 'khuPho' | 'trungTam'
export type BuildingType = 'branch' | 'extension' | 'kitchen' | 'garden' | 'parking' | 'takeaway' | 'school'
export type EventType = 'leHoi' | 'muaBao' | 'giaTang' | 'duLich' | 'phebinh'
export type Personality = 'gomDat' | 'chamChut' | 'sanNguoi' | 'thauTom'
export type AiLevel = 'de' | 'vua' | 'kho'
export type WagePolicy = 'thap' | 'chuan' | 'cao'
export type EquipKind = 'kitchen' | 'tables' | 'decor'

export type TaskKind = 'cook' | 'takeOrder' | 'serve' | 'clean' | 'pay'

export interface Task {
  kind: TaskKind
  /** id nhóm khách (hoặc số bàn với việc dọn) */
  target: number
  table: number
  /** thời gian đã làm và tổng thời gian cần */
  t: number
  dur: number
}

export interface Staff {
  id: number
  name: string
  role: Role
  star: number
  level: number
  xp: number
  skill: SkillId | null
  wage: number
  mood: number
  branchId: number
  look: number
  task: Task | null
  /** giây bận rộn trong ngày, dùng để tính khối lượng công việc */
  busy: number
  load: number
  trainedDay: number
}

export interface Candidate {
  id: number
  name: string
  role: Role
  star: number
  level: number
  skill: SkillId | null
  ask: number
  look: number
}

export interface HireOffer {
  candidateId: number
  playerId: number
  branchId: number
  wage: number
  at: number
}

export interface PoachOffer {
  staffId: number
  playerId: number
  branchId: number
  wage: number
}

export type CustomerState = 'queue' | 'order' | 'waitFood' | 'eat' | 'pay'

export interface Customer {
  id: number
  type: CustomerType
  size: number
  look: number
  state: CustomerState
  patience: number
  maxPatience: number
  table: number
  dish: string
  price: number
  /** đơn: chưa nấu -> đang nấu -> xong -> đang bưng */
  food: 'none' | 'queued' | 'cooking' | 'ready' | 'serving'
  quality: number
  costMul: number
  t: number
  claimed: boolean
}

export interface Table {
  large: boolean
  customer: number | null
  dirty: boolean
  claimed: boolean
}

export type LostReason = 'ban' | 'don' | 'goiMon' | 'bep' | 'bung' | 'thuNgan'

export interface DayStats {
  served: number
  groups: number
  revenue: number
  takeaway: number
  ingredients: number
  wages: number
  upkeep: number
  tax: number
  interest: number
  other: number
  lost: Record<LostReason, number>
  dishes: Record<string, number>
  sat: number
}

export interface DayReport {
  day: number
  stats: DayStats
  profit: number
  bottlenecks: string[]
  cash: number
  assets: number
  reputation: number
}

export interface Branch {
  id: number
  owner: number
  lot: number
  name: string
  equip: Record<EquipKind, number>
  priceMul: number
  delegated: boolean
  customers: Customer[]
  tables: Table[]
  stats: DayStats
}

export interface Lot {
  id: number
  x: number
  y: number
  zone: Zone
  owner: number | null
  building: BuildingType | null
  invested: number
  start: boolean
  protectedUntil: number
}

export type Plan =
  | { kind: 'land'; lot: number }
  | { kind: 'build'; lot: number; building: BuildingType }
  | { kind: 'equip'; branch: number; equip: EquipKind }
  | { kind: 'train'; staff: number }

export interface Player {
  id: number
  name: string
  color: number
  isAI: boolean
  /** máy đang quản lý thay vì người chơi mất kết nối */
  substitute: boolean
  aiLevel: AiLevel
  personality: Personality
  cash: number
  debt: number
  reputation: number
  negativeDays: number
  bankrupt: boolean
  unlocked: string[]
  menu: string[]
  prices: Record<string, number>
  wagePolicy: WagePolicy
  staff: Staff[]
  plans: Plan[]
  lastTakeover: number
  reports: DayReport[]
  yesterdayGroups: number
  nextThink: number
  history: { day: number; assets: number }[]
}

export interface LandRequest {
  lot: number
  players: number[]
  endsIn: number
}

export interface Auction {
  id: number
  lot: number
  source: 'empty' | 'bankrupt'
  startPrice: number
  price: number
  leader: number | null
  participants: number[]
  maxBids: Record<string, number>
  endsIn: number
  log: { player: number; amount: number }[]
}

export interface Takeover {
  id: number
  lot: number
  attacker: number
  defender: number
  price: number
  endsIn: number
}

export interface GameEvent {
  type: EventType
  startDay: number
  endDay: number
}

export interface Notice {
  id: number
  day: number
  /** null = cả làng cùng thấy */
  player: number | null
  tone: 'tin' | 'tot' | 'xau'
  text: string
}

export interface Ranking {
  player: number
  assets: number
  cash: number
  land: number
  buildings: number
  reputation: number
  debt: number
  lots: number
}

export interface Milestone {
  day: number
  ranking: Ranking[]
}

export type GameStatus = 'playing' | 'timeUp' | 'ended'
export type EndReason = 'time' | 'land' | 'lastStanding' | 'bankrupt'

export interface GameState {
  version: number
  seed: number
  rng: number
  nextId: number
  /** 0 = Vô tận */
  totalDays: number
  /** số ngày dùng để co giãn nhịp độ, giữ nguyên khi gia hạn */
  paceDays: number
  day: number
  phase: 'open' | 'closed'
  phaseTime: number
  clock: number
  status: GameStatus
  winner: number | null
  endReason: EndReason | null
  players: Player[]
  branches: Branch[]
  lots: Lot[]
  market: Candidate[]
  offers: HireOffer[]
  offerEnds: Record<string, number>
  poaches: PoachOffer[]
  landRequests: LandRequest[]
  auctions: Auction[]
  auctionQueue: number[]
  takeovers: Takeover[]
  event: GameEvent | null
  nextEvent: GameEvent
  notices: Notice[]
  milestones: Milestone[]
}

export type Action =
  | { type: 'hire'; candidate: number; branch: number; wage: number }
  | { type: 'cancelHire'; candidate: number }
  | { type: 'fire'; staff: number }
  | { type: 'setWage'; staff: number; wage: number }
  | { type: 'fairWages' }
  | { type: 'moveStaff'; staff: number; branch: number }
  | { type: 'train'; staff: number }
  | { type: 'poach'; staff: number; branch: number; wage: number }
  | { type: 'setMenu'; dish: string; on: boolean }
  | { type: 'setPrice'; dish: string; price: number }
  | { type: 'unlockDish'; dish: string }
  | { type: 'setBranchPrice'; branch: number; mul: number }
  | { type: 'setWagePolicy'; policy: WagePolicy }
  | { type: 'delegate'; branch: number; on: boolean }
  | { type: 'renameBranch'; branch: number; name: string }
  | { type: 'equip'; branch: number; equip: EquipKind }
  | { type: 'buyLot'; lot: number }
  | { type: 'sellLot'; lot: number }
  | { type: 'build'; lot: number; building: BuildingType }
  | { type: 'demolish'; lot: number }
  | { type: 'cancelPlan'; index: number }
  | { type: 'bid'; auction: number; amount: number }
  | { type: 'maxBid'; auction: number; amount: number }
  | { type: 'takeover'; lot: number }
  | { type: 'defend'; takeover: number; keep: boolean }
  | { type: 'borrow'; amount: number }
  | { type: 'repay'; amount: number }

export type ActionResult = { ok: true; msg?: string } | { ok: false; msg: string }
