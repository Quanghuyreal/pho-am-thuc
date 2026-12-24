/**
 * MỌI con số cân bằng của game nằm trong file này.
 * Đơn vị tiền: xu. Đơn vị thời gian: giây trong game (ở tốc độ x1), trừ khi ghi "ngày".
 */
import type { BuildingType, CustomerType, EventType, Personality, Role, Zone } from './types.ts'

export interface CustomerDef {
  name: string
  size: [number, number]
  patience: number
  priceSense: number
  picky: number
  tip: number
  /** thích gọi món thuộc quy mô nào */
  scale: { coBan: number; binhDan: number; trungLuu: number; sangTrong: number; phu: number }
}

export const CONFIG = {
  time: {
    tick: 0.5,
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
    /** Ván dài hơn chuẩn: mọi thứ đắt hơn hẳn để phố không kín đất từ giữa ván */
    costExpLong: 0.75,
    demandExp: 0.3,
    xpExp: -0.65,
    landEndExp: 0.75,
    repExp: -0.3,
    /** Nhịp độ dùng cho chế độ Vô tận (ngày) */
    endlessDays: 100,
    /** Giới hạn tỉ lệ để ván rất ngắn/rất dài không bị cực đoan */
    minRatio: 1 / 3,
    maxRatio: 400 / 60,
  },

  start: {
    cash: 500,
    reputation: 2.5,
    maxPlayers: 4,
    minPlayers: 2,
  },

  staff: {
    rarityStep: 1.2,
    starStep: 0.04,
    levelStep: 0.08,
    maxStar: 5,
    maxLevel: 10,
    /** Bậc độ hiếm: C, B, A, S, SS, SSS, SSS+ */
    skillSlots: [1, 1, 2, 3, 4, 5, 6],
    baseWage: { chef: 40, waiter: 30, cleaner: 21, cashier: 24, manager: 75 } as Record<Role, number>,
    /** Lương tăng chậm hơn tốc độ, nên nâng cấp luôn có lợi */
    wageRarityStep: 1.12,
    wageStarStep: 0.02,
    wageLevelStep: 0.045,
    minWageFactor: 0.5,
    maxWageFactor: 3,
    /** Nâng sao: giá = gốc x sao^mũ x bậc^mũ */
    starUp: { base: 45, starExp: 1.15, rarityMul: 2.05 },
    /** Đập thẻ: giá một lần, tỉ lệ đầu và mức cộng sau mỗi lần thất bại, theo bậc hiện tại */
    enhance: { cost: [80, 200, 520, 1400, 4500, 15000], rate: [0.8, 0.6, 0.4, 0.25, 0.15, 0.08], bonus: [0.1, 0.1, 0.08, 0.06, 0.05, 0.04] },
    /** Thời gian gốc (giây) cho từng việc */
    taskTime: { takeOrder: 2.6, serve: 2.6, clean: 3.8, pay: 2.4 },
    /** Phục vụ làm thay dọn bàn / thu ngân chậm hơn */
    substituteSpeed: 0.6,
    xpBase: 170,
    xpExp: 1.35,
    trainCostBase: 28,
    trainCostLevel: 17,
    /** Một buổi đào tạo = tỉ lệ này của lượng kinh nghiệm cần để lên cấp */
    trainXpFraction: 0.6,
    schoolXpBonus: 0.6,
    schoolTrainDiscount: 0.35,
    manager: { base: 0.05, perRarity: 0.02, perStar: 0.005, perLevel: 0.008 },
    waiterPatience: { perRarity: 0.05, perStar: 0.01, perLevel: 0.012 },
    /** Chợ tuyển dụng: chỉ có C, B, A, S và từ 1 đến 3 sao */
    marketRarity: [60, 27, 10, 3],
    marketStar: [50, 32, 18],
    hireWindow: 8,
    marketBase: 6,
    marketPerPlayer: 3,
    /** Chợ đông hơn khi thành phố có nhiều quán */
    marketPerShop: 0.35,
    marketMax: 40,
    cap: [6, 8, 11, 14, 18],
    poachPayFrom: 3,
    poachPayShare: 0.5,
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

  customers: {
    types: {
      binhDan: { name: 'Bình dân', size: [1, 2], patience: 46, priceSense: 1.5, picky: 0, tip: 0, scale: { coBan: 1, binhDan: 1, trungLuu: 0.4, sangTrong: 0.06, phu: 1 } },
      giaDinh: { name: 'Gia đình', size: [3, 6], patience: 54, priceSense: 1.15, picky: 0.02, tip: 0, scale: { coBan: 0.7, binhDan: 1, trungLuu: 0.9, sangTrong: 0.25, phu: 1 } },
      sanhAn: { name: 'Sành ăn', size: [1, 2], patience: 44, priceSense: 0.45, picky: 0.08, tip: 0.15, scale: { coBan: 0.15, binhDan: 0.4, trungLuu: 1, sangTrong: 1.9, phu: 1 } },
      khachVoi: { name: 'Khách vội', size: [1, 1], patience: 28, priceSense: 0.9, picky: 0, tip: 0, scale: { coBan: 1, binhDan: 1.1, trungLuu: 0.5, sangTrong: 0.05, phu: 1 } },
    } as Record<CustomerType, CustomerDef>,
    familySeats: 4,
    eatTime: 10,
    orderSizeTime: 0.3,
    /** Phần kiên nhẫn hồi lại khi được phục vụ một bước */
    patienceRefill: 0.28,
    payDrain: 0.5,
    maxQueue: 10,
  },

  /** Tính cách từng khu: số nhóm khách mỗi ngày trên mỗi lô, tỉ lệ loại khách, nhu cầu theo giờ */
  zones: {
    ngoaiO: { name: 'Ngoại ô', special: false, price: 380, demand: 5, mix: [55, 28, 5, 12], curve: 'thuong', buildLevel: 0 },
    khuPho: { name: 'Khu phố', special: false, price: 1000, demand: 11, mix: [45, 26, 11, 18], curve: 'thuong', buildLevel: 0 },
    hanhChinh: { name: 'Khu hành chính', special: true, price: 3200, demand: 26, mix: [30, 6, 12, 52], curve: 'trua', buildLevel: 10 },
    nhaGiau: { name: 'Khu nhà giàu', special: true, price: 4200, demand: 20, mix: [10, 24, 58, 8], curve: 'toi', buildLevel: 15 },
    trungTam: { name: 'Trung tâm', special: true, price: 5200, demand: 32, mix: [30, 20, 26, 24], curve: 'thuong', buildLevel: 15 },
  } as Record<Zone, { name: string; special: boolean; price: number; demand: number; mix: [number, number, number, number]; curve: 'thuong' | 'trua' | 'toi'; buildLevel: number }>,

  demand: {
    /** Thành phố đông dần đến cuối ván */
    growth: 1.1,
    outside: 1.15,
    distanceDecay: 2.5,
    reputationExp: 2,
    /** Quán lâu năm và quán có Sao Bếp Vàng được nhiều người biết đến hơn */
    levelPull: 0.05,
    starPull: 0.08,
    fullPenalty: 0.3,
    queuePenalty: 0.15,
    menuVarietyBonus: 0.03,
    /** Quán cùng hướng ở gần nhau chia khách của nhau */
    sameKindNear: 0.12,
    nearDistance: 3,
    /** Quán món phụ có nhóm khách ăn vặt riêng, bằng tỉ lệ này của lượng khách thường */
    snackShare: 0.6,
    /** Nhu cầu theo giờ mở cửa: sáng, trưa, chiều, tối */
    curves: {
      thuong: [0.75, 1.0, 1.5, 1.15, 0.6, 0.75, 1.5, 1.35, 0.7],
      trua: [0.8, 0.8, 2.2, 2.4, 0.8, 0.6, 0.7, 0.5, 0.3],
      toi: [0.4, 0.7, 1.1, 0.9, 0.5, 0.9, 2.0, 2.0, 1.0],
    },
  },

  reputation: {
    max: 5,
    /** Mỗi ngày danh tiếng tiến khoảng bấy nhiêu phần về mức hài lòng thực tế */
    dailyRate: 0.13,
    lostTarget: 1.2,
    minGroupsPerDay: 14,
    /** Quán mới hưởng một phần tiếng tăm của chuỗi */
    inherit: 0.5,
  },

  satisfaction: {
    base: 0.28,
    quality: 0.5,
    wait: 0.27,
    price: 0.5,
    garden: 0.04,
    qualityBase: 0.5,
    qualityRarity: 0.055,
    qualityStar: 0.012,
    qualityLevel: 0.014,
  },

  /** Nhà hàng: cấp, phòng ăn, công nhận và Sao Bếp Vàng */
  shop: {
    maxLevel: 20,
    xpBase: 7,
    xpExp: 1.1,
    menuMin: 4,
    menuMax: 20,
    snackMenuMax: 12,
    scaleLevel: { binhDan: 1, trungLuu: 8 },
    branchLevel: 5,
    /** Phòng ăn: cạnh phòng, giá mở rộng tới mức đó, số bàn và số bếp tối đa */
    rooms: [
      { size: 8, cost: 0, tables: 4, stoves: 2 },
      { size: 10, cost: 300, tables: 6, stoves: 3 },
      { size: 12, cost: 850, tables: 9, stoves: 5 },
      { size: 14, cost: 2000, tables: 14, stoves: 7 },
      { size: 16, cost: 4200, tables: 20, stoves: 9 },
    ],
    floorDecorMax: [6, 8, 10, 12, 14],
    wallDecorMax: [6, 8, 10, 12, 14],
    upkeepBase: 8,
    /** Phí điều hành chuỗi: mỗi cặp quán tốn thêm chừng này mỗi ngày, nên chuỗi càng dài mỗi quán càng kém lời */
    chainUpkeep: 5,
    /** Mỗi quán đang có làm giá mở quán mới đắt thêm */
    chainCost: 0.1,
    upkeepPerRoom: 6,
    upkeepPerStar: 10,
    resale: 0.75,
    itemRefund: 0.5,
    /** Cấp nhà hàng góp vào giá trị khi định giá và thâu tóm */
    levelValue: { base: 22, exp: 1.6 },
    recognize: { level: 15, reputation: 4, inviteCost: 600, wait: 3, minGroups: 8, satisfaction: 0.7 },
    star: { max: 10, cost: 5000, mul: 1.7, gems: 5, perServing: 1 },
  },

  buildings: {
    branch: { name: 'Nhà hàng mới', short: 'Nhà hàng', cost: 1000, upkeep: 0, desc: 'Mở thêm một nhà hàng, có sẵn 2 bàn, 4 ghế, 1 bếp.' },
    snack: { name: 'Quán món phụ', short: 'Quán phụ', cost: 550, upkeep: 0, desc: 'Chè, trà sữa, cà phê, bánh ngọt hoặc kem. Vốn thấp, cần ít người.' },
    kitchen: { name: 'Bếp phụ', short: 'Bếp phụ', cost: 600, upkeep: 8, desc: 'Quán gần nhất đặt thêm được 2 bếp và nấu nhanh hơn 8%.' },
    garden: { name: 'Sân vườn', short: 'Sân vườn', cost: 480, upkeep: 5, desc: 'Khách hài lòng hơn, danh tiếng tăng.' },
    parking: { name: 'Bãi xe', short: 'Bãi xe', cost: 420, upkeep: 5, desc: 'Khách tìm đến quán gần nhất nhiều hơn 20%.' },
    takeaway: { name: 'Quầy mang đi', short: 'Mang đi', cost: 520, upkeep: 6, desc: 'Thu nhập thụ động mỗi ngày, tùy khu và danh tiếng. Mỗi quán chỉ lo nổi 2 quầy.' },
    school: { name: 'Trường đào tạo', short: 'Trường', cost: 850, upkeep: 12, desc: 'Nhân viên lên cấp nhanh hơn 60%, đào tạo rẻ hơn 35%.' },
  } as Record<BuildingType, { name: string; short: string; cost: number; upkeep: number; desc: string }>,
  buildingEffect: {
    kitchenStoves: 2,
    kitchenSpeed: 0.08,
    parkingAttract: 0.2,
    maxStack: 2,
    /** Thu nhập quầy mang đi mỗi ngày theo khu, nhân với danh tiếng/3 */
    takeawayIncome: { ngoaiO: 26, khuPho: 48, hanhChinh: 95, nhaGiau: 80, trungTam: 110 } as Record<Zone, number>,
    demolishRefund: 0.3,
    resale: 0.75,
  },

  land: {
    size: 16,
    /** Đến cuối ván chuẩn 60 ngày, giá đất tăng thêm bấy nhiêu lần giá gốc */
    growthAtEnd: 1.1,
    devPerNeighbor: 0.05,
    /** Thuế đất mỗi ngày trên giá trị lô; tăng dần theo số lô đang giữ */
    taxRate: 0.0035,
    taxPerExtraLot: 0.05,
    taxFreeLots: 1,
    requestWindow: 8,
    /** Lô khởi đầu theo số người chơi. 2 và 4 người: đối xứng, ai cũng có một láng giềng gần; 3 người: cách đều nhau */
    starts: {
      2: [[5, 0], [10, 0]],
      3: [[4, 0], [15, 6], [3, 15]],
      4: [[5, 0], [10, 15], [10, 0], [5, 15]],
    } as Record<number, [number, number][]>,
    /** Bán đất lại cho thành phố */
    sellBack: 0.7,
  },

  auction: {
    seconds: 20,
    minRaise: 0.1,
    bankruptStart: 0.5,
    /** Phiên cố định cho khu đặc biệt: mấy ngày một lần, báo trước mấy ngày, mấy lô */
    everyDays: 5,
    noticeDays: 2,
    lotsBase: 2,
    lotsPerPlayer: 0.5,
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
      duLich: { name: 'Đoàn du lịch', desc: 'Khách trong thành phố đông hơn 50%, nhiều khách sành ăn; ngoại ô không đổi.', days: [1, 2], demand: 1 },
      phebinh: { name: 'Nhà phê bình ẩm thực', desc: 'Ghé từng quán. Quán nấu ngon được cộng danh tiếng, quán dở bị trừ.', days: [1, 1], demand: 1 },
    } as Record<EventType, { name: string; desc: string; days: [number, number]; demand: number }>,
    ingredientFactor: 1.4,
    stormTakeaway: 1.5,
    tourDemand: 1.5,
    criticGood: 0.35,
    criticBad: -0.35,
    criticThreshold: 0.7,
  },

  bank: {
    interestPerDay: 0.02,
    baseLimit: 400,
    /** Hạn mức thêm theo giá trị đất và công trình */
    assetShare: 0.3,
    overdraftInterest: 0.03,
  },

  bankruptcy: { days: 5 },

  win: {
    landShare: 0.5,
    reputationBonus: 200,
  },

  policy: {
    wage: { thap: 0.88, chuan: 1.0, cao: 1.18 } as Record<'thap' | 'chuan' | 'cao', number>,
    minPrice: 0.5,
    maxPrice: 2,
  },

  ai: {
    /** Máy nghĩ mấy lần mỗi ngày, bỏ lỡ bao nhiêu, và ra quyết định chuẩn đến đâu */
    levels: {
      de: { name: 'Dễ', skipDay: 0.45, noise: 0.45, reserve: 0.5, invests: 1 },
      vua: { name: 'Vừa', skipDay: 0.12, noise: 0.2, reserve: 0.3, invests: 2 },
      kho: { name: 'Khó', skipDay: 0, noise: 0.06, reserve: 0.18, invests: 4 },
    },
    /** Tính cách dịu bớt ở ván dài hơn ván chuẩn: 0 = giữ nguyên, 1 = dịu theo đúng tỉ lệ độ dài */
    longGameCalm: 1.4,
    personalities: {
      gomDat: { name: 'Thích gom đất', land: 1.12, care: 0.95, talent: 1.0, raid: 0.4 },
      chamChut: { name: 'Chăm chút nhà hàng', land: 1.0, care: 1.2, talent: 1.0, raid: 0.45 },
      sanNguoi: { name: 'Săn nhân viên giỏi', land: 1.0, care: 1.0, talent: 1.2, raid: 0.6 },
      thauTom: { name: 'Hay thâu tóm', land: 1.12, care: 1.02, talent: 1.02, raid: 1.6 },
    } as Record<Personality, { name: string; land: number; care: number; talent: number; raid: number }>,
  },
}

export const RARITY = ['C', 'B', 'A', 'S', 'SS', 'SSS', 'SSS+'] as const
export const ROLE_NAMES: Record<Role, string> = {
  chef: 'Đầu bếp',
  waiter: 'Phục vụ',
  cleaner: 'Dọn bàn',
  cashier: 'Thu ngân',
  manager: 'Quản lý',
}

export const ZONE_NAMES = Object.fromEntries(Object.entries(CONFIG.zones).map(([k, z]) => [k, z.name])) as Record<Zone, string>
