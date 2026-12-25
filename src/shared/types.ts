import type { Cuisine, SnackKind } from './data/dishes.ts'

export type { Cuisine, SnackKind }
export type ShopKind = Cuisine | SnackKind
export type Role = 'chef' | 'waiter' | 'cleaner' | 'cashier' | 'manager' | 'marketer'
/** Chương trình của nhân viên tiếp thị */
export type PromoKind = 'pheBinh' | 'quangBa' | 'danhTieng'
export type SkillId = string
export type CustomerType = 'binhDan' | 'giaDinh' | 'sanhAn' | 'khachVoi'
export type Zone = 'ngoaiO' | 'sinhVien' | 'khuPho' | 'hanhChinh' | 'nhaGiau' | 'trungTam'
export type ProjectType = 'daiHoc' | 'khuCongNghiep' | 'thuongMai' | 'congVien' | 'suaDuong' | 'giaiToa'
export type BuildingType = 'branch' | 'snack' | 'kitchen' | 'garden' | 'parking' | 'takeaway' | 'school'
export type EventType = 'leHoi' | 'muaBao' | 'giaTang' | 'duLich' | 'phebinh'
export type Personality = 'gomDat' | 'chamChut' | 'sanNguoi' | 'thauTom'
export type AiLevel = 'de' | 'vua' | 'kho'
/** Những phần của game mở dần theo cấp nhà hàng đầu tiên */
export type Feature = 'cuaHang' | 'banDo' | 'nangSao' | 'moRong' | 'tiepThi' | 'khuDacBiet' | 'thauTom'
/** Nguồn điểm của cấp nhà đầu tư */
export type XpSource = 'khach' | 'haiLong' | 'moQuan' | 'capQuan' | 'saoQuan' | 'nhanVien' | 'mon' | 'duAn' | 'thanhTuu'
export type WagePolicy = 'thap' | 'chuan' | 'cao'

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
  /** bậc độ hiếm 0..6: C, B, A, S, SS, SSS, SSS+ */
  rarity: number
  star: number
  level: number
  xp: number
  skills: SkillId[]
  /** số lần đập thẻ thất bại liên tiếp ở bậc hiện tại */
  fails: number
  /** xu đã bỏ ra để nâng sao, đập thẻ, đào tạo */
  invested: number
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
  rarity: number
  star: number
  level: number
  skills: SkillId[]
  ask: number
  look: number
}

export interface ManagerTip { day: number; staff: number; candidate: number; wage: number; text: string }

export interface HireOffer {
  /** nhận được người này thì cho nhân viên kia nghỉ */
  replace?: number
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
  /** đã trừ tiền nguyên liệu; bếp phải nấu lại giữa chừng thì không trừ lần nữa */
  charged?: boolean
  trip: Trip
  /** khách quen: số thứ tự trong danh sách khách quen */
  reg?: number
  /** nhóm khách đầu tiên của ván: món nấu và ăn nhanh hơn */
  first?: boolean
}

/** Một chuyến đi ăn của một nhóm khách */
export interface Trip {
  /** độ đói còn lại */
  hunger: number
  /** tiền còn lại của mỗi người */
  budget: number
  /** thu nhập nơi nhóm này ở */
  income: number
  /** số quán đã ăn */
  stops: number
  /** những quán đã ghé, kể cả quán bỏ về */
  seen: number[]
}
/** Nhóm khách đang đi bộ sang quán kế tiếp */
export interface Walker extends Pick<Customer, 'id' | 'type' | 'size' | 'look'> {
  trip: Trip
  from: number
  to: number
  /** giây đã đi và tổng thời gian đi */
  t: number
  dur: number
  /** bỏ quán trước vì chờ lâu */
  quit: boolean
}

export interface Table {
  /** id món đồ tương ứng trong Branch.items */
  item: number
  seats: number
  customer: number | null
  dirty: boolean
  claimed: boolean
  /** tầng lầu của bàn; không ghi = tầng trệt */
  f?: number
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
  /** nhóm khách ghé tiếp: đến từ quán nào, còn đói thì sang quán nào, bao nhiêu nhóm ở lại trong chuỗi */
  tripIn: Record<string, number>
  tripOut: Record<string, number>
  tripKept: number
  /** cộng dồn từng giây: phần bàn đang có khách, và số giây không còn bàn trống nào */
  busy: number
  packed: number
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

export type Rotation = 0 | 1 | 2 | 3
/** Một món đồ trong quán. Bàn ghế chiếm một khung gồm cả ghế; đồ treo tường dùng x = vị trí, y = bức tường. */
export interface Placed {
  id: number
  t: string
  x: number
  y: number
  /** quay mặt: 0 về phía cửa, rồi xoay theo chiều kim đồng hồ 90° mỗi nấc */
  r: Rotation
  /** false = đang cất kho */
  on: boolean
  /** tầng lầu 1, 2, 3; không ghi = tầng trệt */
  f?: number
}

export interface Branch {
  id: number
  owner: number
  lot: number
  name: string
  kind: ShopKind
  level: number
  xp: number
  reputation: number
  yesterdayGroups: number
  /** ngày mở cửa gần nhất đã xong: phần thời gian bàn có khách, phần thời gian kín bàn, số khách bỏ về vì hết bàn; null = chưa đo */
  lastFull: [number, number, number] | null
  /** số nhóm, độ hài lòng trung bình, số khách bỏ về theo lý do của mấy ngày mở cửa gần nhất */
  recent: { day: number; groups: number; sat: number; lost: Record<LostReason, number> }[]
  recognized: boolean
  /** Sao Bếp Vàng, 0..10 */
  stars: number
  /** ngày nhà phê bình hẹn tới chấm; 0 = không hẹn */
  criticDay: number
  criticWait: number
  /** mức phòng ăn 0..4 */
  room: number
  items: Placed[]
  /** kiểu tự xếp: 0 xếp dày, 1 cân bằng, 2 thoáng đẹp; null = tự bày tay */
  autoLayout: number | null
  /** kiểu xếp của từng tầng lầu đã xây; rỗng = quán một tầng */
  upper: (number | null)[]
  floor: string
  wall: string
  welcome: string
  menu: string[]
  priceMul: number
  delegated: boolean
  /** sổ của quản lý được giao việc, dòng mới nhất trước */
  managerLog: { day: number; key: string; text: string }[]
  /** gợi ý đổi người, chủ quán tự quyết */
  managerTip: ManagerTip | null
  /** đồ làm đẹp đang dùng: đồng phục, biển hiệu, mặt tiền; rỗng = kiểu mặc định */
  uniform: string
  sign: string
  facade: string
  customers: Customer[]
  tables: Table[]
  stats: DayStats
}

export interface Lot {
  id: number
  x: number
  y: number
  zone: Zone
  /** diện tích: 0 nhỏ, 1 vừa, 2 lớn; quyết định phòng ăn rộng nhất và số Sao Bếp Vàng cao nhất */
  size: number
  owner: number | null
  building: BuildingType | null
  invested: number
  start: boolean
  protectedUntil: number
  /** mật độ: số nhóm khách mỗi ngày (chưa nhân đà lớn của thành phố) */
  density: number
  /** thu nhập 0-100 */
  income: number
  /** hệ số giá đất theo hai chỉ số trên, đuổi theo chậm vài ngày */
  priceMul: number
}

/** Dự án quy hoạch: tin -> đang làm -> xong, hoặc bị hủy */
export interface Project {
  id: number
  type: ProjectType
  lot: number
  announced: number
  startDay: number
  doneDay: number
  /** khả năng thành, phần trăm */
  chance: number
  status: 'tin' | 'dangLam' | 'xong' | 'huy'
}

export interface Loan {
  id: number
  principal: number
  /** lãi mỗi tháng, cố định khi ký */
  rate: number
  /** các lô thế chấp; rỗng = vay không thế chấp */
  lots: number[]
  day: number
  /** ngày bị cảnh báo nợ vượt giá trị thế chấp; 0 = không */
  warned: number
  /** khoản vay ưu đãi của đợt Bà con ủng hộ */
  aid?: true
}

/** Một chương trình đã hẹn hoặc đang chạy */
export interface Promo {
  id: number
  kind: PromoKind
  staff: number
  branch: number
  /** ngày bắt đầu và ngày cuối */
  day: number
  end: number
  paid: number
}

export type Plan =
  | { kind: 'land'; lot: number }
  | { kind: 'build'; lot: number; building: BuildingType; shop?: ShopKind }
  | { kind: 'expand'; branch: number }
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
  loans: Loan[]
  /** lãi đã cộng dồn, chờ trừ cuối tháng */
  accrued: number
  /** tiền ngân hàng đang đòi: còn thiếu bao nhiêu và hạn chót */
  overdue: { amount: number; by: number } | null
  gems: number
  achievements: string[]
  negativeDays: number
  bankrupt: boolean
  /** món đã mua, dùng chung cho mọi quán cùng hướng */
  owned: string[]
  /** kiểu sàn, kiểu tường đã mua */
  styles: string[]
  firstBranch: number
  served: number
  auctionsWon: number
  prices: Record<string, number>
  wagePolicy: WagePolicy
  staff: Staff[]
  plans: Plan[]
  promos: Promo[]
  /** ngày chạy lại được: khóa là người hoặc quán, kèm loại chương trình */
  promoRest: Record<string, number>
  lastTakeover: number
  reports: DayReport[]
  nextThink: number
  history: { day: number; assets: number }[]
  /** nhà đầu tư nhỏ: mã nhân vật; null = đối thủ chính */
  small: string | null
  /** ngày vào ván và ngày rời ván (0 = còn chơi) */
  joined: number
  left: number
  /** cấp cao nhất nhà hàng đầu tiên từng đạt; quyết định những phần đã mở */
  best: number
  /** từ ngày này mới phải trả lương */
  wageStart: number
  lastBuyout: number
  /** ngày gần nhất nhận đề nghị thâu tóm, và ngày gần nhất trả phí giữ đất */
  lastTargeted: number
  lastDefend: number
  /** cấp nhà đầu tư 1..30 và điểm đang có của cấp này */
  rank: number
  xp: number
  xpFrom: Record<XpSource, number>
  /** hiệu ứng đập thẻ và khung tên đang dùng */
  cardFx: string
  frame: string
  goal: Goal | null
  goalsDone: number
  /** loại mục tiêu đã xong gần nhất và ngày xong, để không lặp lại ngay */
  goalLog: Record<string, number>
  /** khách quen: số lần được phục vụ tốt; đủ mốc thì kể thêm chuyện */
  regulars: Record<string, number>
  /** khách quen đã gặp hôm nay, và số mục tiêu đã thưởng hôm nay */
  metToday: string[]
  goalsToday: number
}

export interface Goal {
  kind: string
  /** quán hoặc nhân viên liên quan, nếu có */
  arg: number
  from: number
  target: number
  reward: number
  day: number
}

export interface LandRequest {
  lot: number
  players: number[]
  endsIn: number
}

export interface Auction {
  id: number
  lot: number
  source: 'empty' | 'bankrupt' | 'special' | 'bank' | 'buyout'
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

/** Lời mua lại quán của nhà đầu tư nhỏ đã được đồng ý, chờ xem có ai khác muốn mua không */
export interface Buyout {
  lot: number
  seller: number
  ask: number
  offers: { player: number; price: number }[]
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
  /** tin chung nhưng liên quan trực tiếp tới những người này */
  about?: number[]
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
  /** phiên đấu giá khu đặc biệt sắp tới */
  schedule: { day: number; lots: number[] }
  takeovers: Takeover[]
  buyouts: Buyout[]
  /** mở hết tính năng ngay từ đầu */
  openAll: boolean
  /** số đối thủ chính lúc bắt đầu và số chỗ cho nhà đầu tư nhỏ */
  mains: number
  smalls: number
  event: GameEvent | null
  nextEvent: GameEvent
  projects: Project[]
  /** ngày công bố dự án kế tiếp */
  nextProject: number
  walkers: Walker[]
  /** theo dõi chuyến đi: doanh thu lượt đầu, doanh thu lượt sau, số chuyến 1/2/3 quán hôm nay, hệ số khách ban đầu */
  trips: { first: number; more: number; count: [number, number, number]; scale: number }
  notices: Notice[]
  milestones: Milestone[]
  /** đối thủ chính đang được "Bà con ủng hộ" và ngày bắt đầu; bí mật với người khác */
  support: { player: number; since: number; /** tổng nợ vay ưu đãi tối đa, tính lại mỗi lần xét */ limit: number } | null
}

export type Action =
  | { type: 'hire'; candidate: number; branch: number; wage: number; replace?: number }
  | { type: 'cancelHire'; candidate: number }
  | { type: 'fire'; staff: number }
  | { type: 'setWage'; staff: number; wage: number }
  | { type: 'fairWages' }
  | { type: 'moveStaff'; staff: number; branch: number }
  | { type: 'train'; staff: number }
  | { type: 'poach'; staff: number; branch: number; wage: number }
  | { type: 'starUp'; staff: number }
  /** không có budget: đập một lần; có budget: đập liên tiếp tới khi thành công hoặc hết ngân sách */
  | { type: 'enhance'; staff: number; budget?: number }
  | { type: 'learnSkill'; staff: number; skill: SkillId }
  | { type: 'buyDish'; dish: string; branch?: number }
  | { type: 'setMenu'; branch: number; dish: string; on: boolean }
  | { type: 'autoMenu'; branch: number }
  | { type: 'setPrice'; dish: string; price: number }
  | { type: 'setBranchPrice'; branch: number; mul: number }
  | { type: 'bulk'; branches: number[]; mul?: number; autoMenu?: boolean; delegated?: boolean }
  | { type: 'setWagePolicy'; policy: WagePolicy }
  | { type: 'delegate'; branch: number; on: boolean }
  | { type: 'renameBranch'; branch: number; name: string }
  | { type: 'setWelcome'; branch: number; text: string }
  | { type: 'buyItem'; branch: number; item: string }
  | { type: 'sellItem'; branch: number; id?: number }
  /** nâng các món này lên cấp kế tiếp, giữ nguyên chỗ */
  | { type: 'upgradeItems'; branch: number; ids: number[] }
  | { type: 'buyStyle'; item: string }
  /** item rỗng kèm slot = trả về kiểu mặc định */
  | { type: 'setStyle'; branch: number; item: string; slot?: 'uniform' | 'sign' | 'facade' }
  | { type: 'expandRoom'; branch: number }
  | { type: 'saveLayout'; branch: number; items: Placed[]; floor?: number }
  | { type: 'autoLayout'; branch: number; style: number; floor?: number }
  | { type: 'startPromo'; kind: PromoKind; staff: number; branch: number; day: number }
  | { type: 'cancelPromo'; promo: number }
  | { type: 'buyStar'; branch: number }
  | { type: 'buyLot'; lot: number }
  | { type: 'sellLot'; lot: number }
  | { type: 'build'; lot: number; building: BuildingType; shop?: ShopKind }
  | { type: 'demolish'; lot: number }
  | { type: 'cancelPlan'; index: number }
  | { type: 'bid'; auction: number; amount: number }
  | { type: 'maxBid'; auction: number; amount: number }
  | { type: 'takeover'; lot: number }
  | { type: 'defend'; takeover: number; keep: boolean }
  /** lots rỗng = vay không thế chấp */
  | { type: 'borrow'; amount: number; lots: number[] }
  /** vay ưu đãi khi đang được bà con ủng hộ, không thế chấp */
  | { type: 'borrowAid'; amount: number }
  | { type: 'repay'; loan: number; amount: number }
  | { type: 'mergeLoans'; loans: number[]; lots: number[] }
  | { type: 'setCollateral'; loan: number; lots: number[] }
  | { type: 'payInterest' }
  /** gửi đề nghị mua lại quán của nhà đầu tư nhỏ */
  | { type: 'buyout'; lot: number; price: number }
  /** hiệu ứng đập thẻ và khung tên; rỗng = kiểu mặc định */
  | { type: 'wear'; slot: 'cardFx' | 'frame'; item: string }

export interface EnhanceResult { tries: number; success: boolean; spent: number; rarity: number }
export type ActionResult = { ok: true; msg?: string; enhance?: EnhanceResult } | { ok: false; msg: string }
