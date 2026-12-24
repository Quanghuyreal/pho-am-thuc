/**
 * MỌI con số cân bằng của game nằm trong file này.
 * Đơn vị tiền: xu. Đơn vị thời gian: giây trong game (ở tốc độ x1), trừ khi ghi "ngày".
 */
import type { BuildingType, CustomerType, EventType, Personality, Role, SkillId, Zone } from './types.ts'

export interface DishDef {
  id: string
  name: string
  /** Giá bán gợi ý và giá nguyên liệu cho một phần */
  price: number
  cost: number
  /** Thời gian nấu gốc (giây) */
  time: number
  kind: 'nuoc' | 'kho' | 'cuon' | 'nuong' | 'uong'
  /** Sức hút của món, 1 là trung bình */
  appeal: number
  /** Mở khóa được khi đã qua tỉ lệ này của ván (0 = có sẵn) */
  unlockAt: number
  unlockCost: number
}

export const CONFIG = {
  time: {
    tick: 0.25,
    openSeconds: 120,
    closedSeconds: 60,
    daysPerHour: 20,
    hourPresets: [1, 2, 3, 5, 10],
    defaultHours: 3,
    minHours: 1,
    maxHours: 20,
    extendHours: 1,
    finalStageFraction: 0.1,
    /** Độ dài ván chuẩn (ngày) mà các con số bên dưới được cân theo */
    referenceDays: 60,
    speeds: [1, 2, 4],
    /** Ngừng nhận khách mới khi còn bấy nhiêu giây trước giờ đóng cửa */
    lastCallSeconds: 12,
    /** Giờ hiển thị: mở cửa 6h, đóng cửa 22h */
    openHour: 6,
    closeHour: 22,
  },

  /** Co giãn nhịp độ theo độ dài ván: hệ số = (số ngày / 60) ^ số mũ */
  pace: {
    costExp: 0.6,
    xpExp: -0.65,
    landEndExp: 0.5,
    repExp: -0.3,
    /** Nhịp độ dùng cho chế độ Vô tận (ngày) */
    endlessDays: 100,
    /** Giới hạn tỉ lệ để ván rất ngắn/rất dài không bị cực đoan */
    minRatio: 1 / 3,
    maxRatio: 400 / 60,
  },

  start: {
    cash: 5000,
    reputation: 2.5,
    maxPlayers: 4,
    minPlayers: 2,
  },

  staff: {
    starStep: 0.15,
    levelStep: 0.08,
    maxStar: 5,
    maxLevel: 10,
    baseWage: { chef: 48, waiter: 36, cleaner: 24, cashier: 28, manager: 75 } as Record<Role, number>,
    wageStarStep: 0.32,
    wageLevelStep: 0.06,
    minWageFactor: 0.5,
    maxWageFactor: 3,
    /** Thời gian gốc (giây) cho từng việc */
    taskTime: { takeOrder: 1.8, serve: 1.8, clean: 2.6, pay: 1.6 },
    /** Phục vụ làm thay dọn bàn / thu ngân chậm hơn */
    substituteSpeed: 0.6,
    xpPerBusySecond: 1,
    xpBase: 170,
    xpExp: 1.35,
    trainCostBase: 90,
    trainCostLevel: 55,
    /** Một buổi đào tạo = tỉ lệ này của lượng kinh nghiệm cần để lên cấp */
    trainXpFraction: 0.6,
    schoolXpBonus: 0.6,
    schoolTrainDiscount: 0.35,
    manager: { base: 0.05, perStar: 0.025, perLevel: 0.01 },
    waiterPatiencePerStar: 0.05,
    waiterPatiencePerLevel: 0.012,
    starWeights: [36, 30, 20, 10, 4],
    skillChance: 0.45,
    hireWindow: 8,
    marketBase: 6,
    marketPerPlayer: 3,
    capBase: 5,
    capPerTableLevel: 2,
    capPerExtension: 2,
    capPerKitchen: 1,
  },

  mood: {
    start: 70,
    base: 64,
    wageWeight: 110,
    overworkFrom: 0.72,
    overworkWeight: 70,
    adapt: 0.35,
    slowBelow: 40,
    slowMin: 0.7,
    quitBelow: 22,
    quitChance: 0.35,
    poachBelow: 42,
    /** Lúc chốt lời mời, nếu mức hài lòng đã lên trên ngưỡng này thì nhân viên ở lại */
    poachKeepAbove: 50,
    poachMinRaise: 1.1,
    hardworkingRelief: 0.5,
  },

  skills: {
    monNuoc: { name: 'Chuyên món nước', desc: 'Nấu món nước nhanh hơn 25%', roles: ['chef'], value: 0.25 },
    monNuong: { name: 'Bậc thầy bếp nướng', desc: 'Nấu món nướng và món khô nhanh hơn 20%', roles: ['chef'], value: 0.2 },
    tietKiem: { name: 'Khéo tính toán', desc: 'Giảm 10% tiền nguyên liệu', roles: ['chef'], value: 0.1 },
    kheoNoi: { name: 'Khéo ăn nói', desc: 'Khách kiên nhẫn hơn 15%', roles: ['waiter', 'cashier'], value: 0.15 },
    chamChi: { name: 'Chăm chỉ', desc: 'Nhanh hơn 8%, ít mệt khi việc nhiều', roles: ['chef', 'waiter', 'cleaner', 'cashier', 'manager'], value: 0.08 },
    nhanhTay: { name: 'Nhanh tay', desc: 'Dọn bàn và thu tiền nhanh hơn 20%', roles: ['waiter', 'cleaner', 'cashier'], value: 0.2 },
    hamHoc: { name: 'Ham học', desc: 'Nhận thêm 50% kinh nghiệm', roles: ['chef', 'waiter', 'cleaner', 'cashier', 'manager'], value: 0.5 },
    lanhDao: { name: 'Lãnh đạo', desc: 'Cả chi nhánh nhanh thêm 5%', roles: ['manager'], value: 0.05 },
  } as Record<SkillId, { name: string; desc: string; roles: Role[]; value: number }>,

  customers: {
    /** weight theo vùng: [ngoại ô, khu phố, trung tâm] */
    types: {
      binhDan: { name: 'Bình dân', weight: [55, 45, 30], size: [1, 2], patience: 46, priceSense: 1.5, budget: 1, picky: 0.0, tip: 0 },
      giaDinh: { name: 'Gia đình', weight: [28, 26, 18], size: [3, 4], patience: 54, priceSense: 1.15, budget: 1, picky: 0.03, tip: 0 },
      sanhAn: { name: 'Sành ăn', weight: [5, 11, 24], size: [1, 2], patience: 44, priceSense: 0.45, budget: 1.6, picky: 0.14, tip: 0.18 },
      khachVoi: { name: 'Khách vội', weight: [12, 18, 28], size: [1, 1], patience: 25, priceSense: 0.9, budget: 1, picky: 0.0, tip: 0 },
    } as Record<CustomerType, { name: string; weight: [number, number, number]; size: [number, number]; patience: number; priceSense: number; budget: number; picky: number; tip: number }>,
    largeTableFrom: 3,
    eatTime: 11,
    orderSizeTime: 0.35,
    /** Phần kiên nhẫn hồi lại khi được phục vụ một bước */
    patienceRefill: 0.28,
    payDrain: 0.5,
    maxQueue: 10,
  },

  demand: {
    /** Số nhóm khách tiềm năng mỗi ngày trên mỗi ô đất */
    perLot: { ngoaiO: 5, khuPho: 12, trungTam: 27 } as Record<Zone, number>,
    /** Thành phố đông dần đến cuối ván */
    growth: 0.5,
    outside: 1.35,
    distanceDecay: 1.9,
    reputationExp: 1.7,
    fullPenalty: 0.35,
    queuePenalty: 0.12,
    menuVarietyBonus: 0.03,
    decorBonus: 0.07,
    /** Nhu cầu theo giờ mở cửa: sáng, trưa, chiều, tối */
    curve: [0.75, 1.0, 1.5, 1.15, 0.6, 0.75, 1.5, 1.35, 0.7],
  },

  reputation: {
    max: 5,
    /** Mỗi ngày danh tiếng tiến khoảng bấy nhiêu phần về mức hài lòng thực tế */
    dailyRate: 0.13,
    lostTarget: 0.4,
    minGroupsPerDay: 14,
  },

  satisfaction: {
    base: 0.14,
    quality: 0.55,
    wait: 0.25,
    price: 0.5,
    decor: 0.03,
    garden: 0.05,
    qualityBase: 0.28,
    qualityStar: 0.07,
    qualityLevel: 0.018,
    qualityKitchen: 0.035,
  },

  equipment: {
    maxLevel: 5,
    kitchen: { cost: 700, exp: 1.45, speed: 0.08, stationEvery: 1 },
    tables: { cost: 600, exp: 1.45 },
    decor: { cost: 500, exp: 1.45 },
    /** Số bàn [nhỏ, lớn] theo cấp bàn ghế */
    tableSets: [[3, 1], [4, 2], [5, 3], [6, 4], [7, 5]],
    stationsBase: 1,
    resale: 0.75,
    upkeepPerLevel: 6,
  },

  buildings: {
    branch: { name: 'Chi nhánh mới', short: 'Chi nhánh', cost: 2200, upkeep: 40, desc: 'Mở thêm một quán, có bếp và phòng ăn riêng.' },
    extension: { name: 'Mở rộng phòng ăn', short: 'Phòng ăn', cost: 1300, upkeep: 16, desc: 'Thêm 4 bàn (có 2 bàn lớn) cho quán gần nhất.' },
    kitchen: { name: 'Bếp phụ', short: 'Bếp phụ', cost: 1500, upkeep: 18, desc: 'Thêm 2 chỗ nấu cho quán gần nhất.' },
    garden: { name: 'Sân vườn', short: 'Sân vườn', cost: 1100, upkeep: 10, desc: 'Khách hài lòng hơn, danh tiếng tăng.' },
    parking: { name: 'Bãi xe', short: 'Bãi xe', cost: 900, upkeep: 10, desc: 'Khách tìm đến quán gần nhất nhiều hơn 22%.' },
    takeaway: { name: 'Quầy mang đi', short: 'Mang đi', cost: 1200, upkeep: 14, desc: 'Thu nhập thụ động mỗi ngày, tùy vùng và danh tiếng.' },
    school: { name: 'Trường đào tạo', short: 'Trường', cost: 1900, upkeep: 24, desc: 'Nhân viên lên cấp nhanh hơn 60%, đào tạo rẻ hơn 35%.' },
  } as Record<BuildingType, { name: string; short: string; cost: number; upkeep: number; desc: string }>,
  buildingEffect: {
    extensionTables: [2, 2],
    kitchenStations: 2,
    parkingAttract: 0.22,
    maxStack: 2,
    /** Thu nhập quầy mang đi mỗi ngày theo vùng, nhân với danh tiếng/3 */
    takeawayIncome: { ngoaiO: 75, khuPho: 135, trungTam: 260 } as Record<Zone, number>,
    demolishRefund: 0.3,
    resale: 0.75,
  },

  land: {
    size: 10,
    basePrice: { ngoaiO: 1000, khuPho: 3000, trungTam: 8000 } as Record<Zone, number>,
    /** Đến cuối ván chuẩn 60 ngày, giá đất tăng thêm bấy nhiêu lần giá gốc */
    growthAtEnd: 1.1,
    devPerNeighbor: 0.05,
    /** Thuế đất mỗi ngày trên giá trị lô; tăng dần theo số lô đang giữ */
    taxRate: 0.0035,
    taxPerExtraLot: 0.05,
    taxFreeLots: 1,
    requestWindow: 8,
    /** Lô khởi đầu theo số người chơi. 2 và 4 người: đối xứng gương, ai cũng có một láng giềng gần; 3 người: cách đều nhau */
    starts: {
      2: [[3, 0], [6, 0]],
      3: [[2, 0], [9, 5], [1, 9]],
      4: [[3, 0], [6, 9], [6, 0], [3, 9]],
    } as Record<number, [number, number][]>,
    /** Bán đất lại cho thành phố */
    sellBack: 0.7,
  },

  auction: {
    seconds: 20,
    minRaise: 0.1,
    bankruptStart: 0.5,
  },

  takeover: {
    priceFactor: 2,
    defendSeconds: 30,
    defendFee: 0.3,
    cooldownDays: 3,
    protectDays: 5,
  },

  events: {
    gapDays: [3, 5],
    defs: {
      leHoi: { name: 'Lễ hội đường phố', desc: 'Khách đông hơn 45% trên cả bản đồ.', days: [1, 2], demand: 1.45 },
      muaBao: { name: 'Mưa bão', desc: 'Khách ít đi 45%, quầy mang đi bán gấp rưỡi.', days: [1, 2], demand: 0.55 },
      giaTang: { name: 'Giá nguyên liệu tăng', desc: 'Nguyên liệu đắt hơn 40%.', days: [2, 3], demand: 1 },
      duLich: { name: 'Đoàn du lịch', desc: 'Khách ở trung tâm và khu phố đông hơn 50%, nhiều khách sành ăn.', days: [1, 2], demand: 1 },
      phebinh: { name: 'Nhà phê bình ẩm thực', desc: 'Ghé từng quán. Quán nấu ngon được cộng danh tiếng, quán dở bị trừ.', days: [1, 1], demand: 1 },
    } as Record<EventType, { name: string; desc: string; days: [number, number]; demand: number }>,
    ingredientFactor: 1.4,
    stormTakeaway: 1.5,
    tourDemand: 1.5,
    criticGood: 0.35,
    criticBad: -0.35,
    criticThreshold: 0.68,
  },

  bank: {
    interestPerDay: 0.02,
    baseLimit: 2000,
    /** Hạn mức thêm theo giá trị đất và công trình */
    assetShare: 0.3,
    overdraftInterest: 0.03,
  },

  bankruptcy: { days: 5 },

  win: {
    landShare: 0.5,
    reputationBonus: 1500,
  },

  policy: {
    wage: { thap: 0.88, chuan: 1.0, cao: 1.18 } as Record<'thap' | 'chuan' | 'cao', number>,
    minPrice: 0.5,
    maxPrice: 2,
    maxMenu: 12,
    /** Thực đơn dài quá thì bếp chậm lại */
    menuFreeDishes: 8,
    menuSlow: 0.02,
  },

  ai: {
    /** Máy nghĩ mấy lần mỗi ngày, bỏ lỡ bao nhiêu, và ra quyết định chuẩn đến đâu */
    levels: {
      de: { name: 'Dễ', skipDay: 0.45, noise: 0.45, reserve: 0.5, invests: 1 },
      vua: { name: 'Vừa', skipDay: 0.12, noise: 0.2, reserve: 0.3, invests: 2 },
      kho: { name: 'Khó', skipDay: 0, noise: 0.06, reserve: 0.18, invests: 4 },
    },
    personalities: {
      gomDat: { name: 'Thích gom đất', land: 1.2, care: 0.95, talent: 1.0, raid: 0.4 },
      chamChut: { name: 'Chăm chút nhà hàng', land: 1.0, care: 1.2, talent: 1.0, raid: 0.45 },
      sanNguoi: { name: 'Săn nhân viên giỏi', land: 1.08, care: 1.0, talent: 1.25, raid: 0.6 },
      thauTom: { name: 'Hay thâu tóm', land: 1.05, care: 1.0, talent: 1.0, raid: 1.6 },
    } as Record<Personality, { name: string; land: number; care: number; talent: number; raid: number }>,
  },
}

export const DISHES: DishDef[] = [
  { id: 'pho', name: 'Phở bò', price: 30, cost: 10, time: 5.4, kind: 'nuoc', appeal: 1.15, unlockAt: 0, unlockCost: 0 },
  { id: 'banhmi', name: 'Bánh mì', price: 18, cost: 6, time: 3.2, kind: 'kho', appeal: 1, unlockAt: 0, unlockCost: 0 },
  { id: 'comtam', name: 'Cơm tấm sườn', price: 28, cost: 9, time: 5.6, kind: 'nuong', appeal: 1.05, unlockAt: 0, unlockCost: 0 },
  { id: 'goicuon', name: 'Gỏi cuốn', price: 20, cost: 7, time: 3.8, kind: 'cuon', appeal: 0.9, unlockAt: 0, unlockCost: 0 },
  { id: 'cafe', name: 'Cà phê sữa đá', price: 17, cost: 4, time: 2.2, kind: 'uong', appeal: 0.95, unlockAt: 0.03, unlockCost: 250 },
  { id: 'chagio', name: 'Chả giò', price: 24, cost: 8, time: 4, kind: 'cuon', appeal: 1, unlockAt: 0.06, unlockCost: 350 },
  { id: 'buncha', name: 'Bún chả', price: 34, cost: 11, time: 5.4, kind: 'nuong', appeal: 1.12, unlockAt: 0.1, unlockCost: 450 },
  { id: 'hutieu', name: 'Hủ tiếu Nam Vang', price: 33, cost: 11, time: 5, kind: 'nuoc', appeal: 1.05, unlockAt: 0.14, unlockCost: 550 },
  { id: 'banhxeo', name: 'Bánh xèo', price: 36, cost: 11, time: 5.8, kind: 'kho', appeal: 1.08, unlockAt: 0.18, unlockCost: 650 },
  { id: 'bunbo', name: 'Bún bò Huế', price: 38, cost: 13, time: 5.6, kind: 'nuoc', appeal: 1.15, unlockAt: 0.23, unlockCost: 800 },
  { id: 'chebamau', name: 'Chè ba màu', price: 22, cost: 6, time: 2.4, kind: 'uong', appeal: 0.95, unlockAt: 0.28, unlockCost: 850 },
  { id: 'miquang', name: 'Mì Quảng', price: 40, cost: 13, time: 5.6, kind: 'nuoc', appeal: 1.08, unlockAt: 0.33, unlockCost: 1000 },
  { id: 'banhcuon', name: 'Bánh cuốn', price: 32, cost: 9, time: 4.2, kind: 'cuon', appeal: 1.02, unlockAt: 0.38, unlockCost: 1100 },
  { id: 'bokho', name: 'Bò kho', price: 46, cost: 16, time: 6, kind: 'nuoc', appeal: 1.1, unlockAt: 0.43, unlockCost: 1300 },
  { id: 'caolau', name: 'Cao lầu', price: 45, cost: 14, time: 5.4, kind: 'kho', appeal: 1.08, unlockAt: 0.48, unlockCost: 1450 },
  { id: 'cakhoto', name: 'Cá kho tộ', price: 54, cost: 18, time: 6.4, kind: 'kho', appeal: 1.12, unlockAt: 0.53, unlockCost: 1700 },
  { id: 'chaca', name: 'Chả cá Lã Vọng', price: 62, cost: 21, time: 6.4, kind: 'nuong', appeal: 1.15, unlockAt: 0.59, unlockCost: 2000 },
  { id: 'boluclac', name: 'Bò lúc lắc', price: 68, cost: 24, time: 6, kind: 'kho', appeal: 1.15, unlockAt: 0.65, unlockCost: 2300 },
  { id: 'laumam', name: 'Lẩu mắm', price: 78, cost: 27, time: 7.4, kind: 'nuoc', appeal: 1.18, unlockAt: 0.71, unlockCost: 2700 },
  { id: 'cuarangme', name: 'Cua rang me', price: 95, cost: 35, time: 7.6, kind: 'kho', appeal: 1.22, unlockAt: 0.78, unlockCost: 3200 },
]

export const DISH_BY_ID: Record<string, DishDef> = Object.fromEntries(DISHES.map((d) => [d.id, d]))

export const ROLE_NAMES: Record<Role, string> = {
  chef: 'Đầu bếp',
  waiter: 'Phục vụ',
  cleaner: 'Dọn bàn',
  cashier: 'Thu ngân',
  manager: 'Quản lý',
}

export const ZONE_NAMES: Record<Zone, string> = { ngoaiO: 'Ngoại ô', khuPho: 'Khu phố', trungTam: 'Trung tâm' }

export const KIND_NAMES: Record<DishDef['kind'], string> = {
  nuoc: 'Món nước',
  kho: 'Món khô',
  cuon: 'Món cuốn',
  nuong: 'Món nướng',
  uong: 'Tráng miệng, đồ uống',
}
