/**
 * MỌI con số cân bằng của game nằm trong file này.
 * Đơn vị tiền: xu. Đơn vị thời gian: giây trong game (ở tốc độ x1), trừ khi ghi "ngày".
 */
import type { BuildingType, CustomerType, EventType, Feature, Personality, ProjectType, PromoKind, Role, XpSource, Zone } from './types.ts'
import type { Scale } from './data/dishes.ts'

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
    /** Đối thủ chính (người hoặc máy) */
    minPlayers: 2,
    maxPlayers: 6,
    defaultPlayers: 4,
    /** Nhà đầu tư nhỏ, luôn do máy chơi */
    maxSmall: 8,
    defaultSmall: 6,
    /** Tổng số nhà đầu tư trong một ván */
    maxTotal: 12,
    /** Khách đầu tiên của ván: tới ngay, món nấu và ăn nhanh hơn bấy nhiêu lần */
    firstCook: 0.45,
    firstEat: 0.5,
    /** Chưa phải trả lương tới khi nhà hàng đầu tiên đạt cấp này, hoặc hết ngày này */
    wageFreeLevel: 3,
    wageFreeDays: 3,
  },

  /** "Bà con ủng hộ": trợ lực nhẹ cho đối thủ chính đứng chót và bị bỏ xa ở ván dài. Mỗi lúc tối đa một người. */
  support: {
    /** Công tắc của cả luật */
    on: true,
    /** Chỉ dùng cho ván dài hơn bấy nhiêu ngày; ván Vô tận không dùng */
    overDays: 60,
    /** Xét lần đầu và xét lại sau mỗi bấy nhiêu phần độ dài ván */
    from: 0.15,
    every: 0.05,
    /** Bật khi tài sản dưới mức này so với trung bình các đối thủ chính còn lại, tắt khi đạt mức kia hoặc hết chót */
    onBelow: 0.7,
    offFrom: 0.8,
    /** Sức hút khách của mọi quán tăng thêm */
    demand: 0.15,
    /** Trong lúc được giúp, mọi khoản vay ngân hàng chỉ chịu lãi tối đa mức này mỗi tháng; hết được giúp thì về lãi đã ký, không tính bù */
    loanRate: 0,
    /** Vay ưu đãi không cần thế chấp, tổng nợ tối đa = số lớn hơn giữa phần tài sản này và giá gốc bấy nhiêu nhà hàng; hết đợt thì phần còn nợ tính lãi như khoản có thế chấp */
    aidShare: 0.15,
    aidShops: 1,
  },

  /** Nhà đầu tư nhỏ */
  small: {
    maxShops: 3,
    maxLots: 5,
    /** Quán đầu tiên cách nhà của đối thủ chính ít nhất bấy nhiêu lô */
    startDistance: 5,
    startSpread: 3,
    /** Giá đòi theo giá trị lô: đang lãi từ..tới, làm ăn bình thường, đang khó khăn */
    askGood: [1.3, 1.8],
    askNormal: 1.2,
    askBad: 0.9,
    /** Lãi mỗi ngày trên giá trị quán từ mức này thì đòi giá cao nhất */
    goodYield: 0.12,
    /** Có người gửi đề nghị thì đợi bấy nhiêu giây xem ai khác cũng muốn mua */
    window: 8,
    /** Mỗi đối thủ chính mua lại tối đa một quán trong bấy nhiêu ngày */
    cooldownDays: 5,
    /** Bấy nhiêu ngày sau khi có người rời ván thì có thể có người mới */
    respawnDays: 10,
  },

  /** Cấp nhà hàng đầu tiên cần có để mở từng phần, ở ván chuẩn */
  unlock: {
    cuaHang: 2, banDo: 3, nangSao: 4, moRong: 5, tiepThi: 5, khuDacBiet: 6, thauTom: 8,
  } as Record<Feature, number>,
  /** Ván ngắn hơn chuẩn: mốc cấp giảm theo (độ dài / chuẩn) ^ số mũ này */
  unlockPace: 0.25,

  /** Cấp nhà đầu tư: chỉ để khoe, không tăng sức mạnh */
  investor: {
    maxRank: 30,
    /** Điểm cần cho cấp kế = gốc x hệ số ^ (cấp - 1): việc làm ăn lớn dần theo cấp số nhân nên điểm cần cũng vậy */
    needBase: 30,
    needGrow: 1.17,
    /** Điểm theo từng nguồn; ván ngắn và ván dài co giãn theo hai số mũ này để ván nào cũng quanh cấp 25-30 */
    paceExp: -1.9,
    paceExpLong: -1.2,
    xp: { khach: 0.12, haiLong: 0.08, moQuan: 45, capQuan: 8, saoQuan: 60, nhanVien: 9, mon: 9, duAn: 40, thanhTuu: 1 } as Record<XpSource, number>,
    /** Khách hài lòng tính từ mức này */
    happyFrom: 0.7,
    gems: 2,
    gemsBig: 5,
    bigEvery: 5,
    titles: [[1, 'Chủ quán nhỏ'], [5, 'Tay buôn khu phố'], [10, 'Ông chủ mát tay'], [15, 'Nhà đầu tư sành sỏi'], [20, 'Trùm ẩm thực'], [25, 'Đại gia thành phố'], [30, 'Huyền thoại Phố Ẩm Thực']] as [number, string][],
  },

  /** Mục tiêu tiếp theo: thưởng xu nhỏ */
  goal: {
    reward: 45,
    perDay: 4,
    maxReward: 240,
    /** Cùng một loại mục tiêu chỉ quay lại sau bấy nhiêu ngày; mục tiêu cũ quá hạn thì đổi */
    repeatDays: 2,
    staleDays: 5,
  },

  /** Khách quen */
  regular: {
    /** Phần nhóm khách mới là khách quen, và cộng thêm theo mức thân với từng người */
    chance: 0.03,
    perBond: 0.006,
    maxChance: 0.09,
    /** Số lần phục vụ tốt để nghe từng đoạn chuyện; đoạn cuối kèm quà kỷ niệm */
    steps: [2, 5, 9],
    happyFrom: 0.62,
    /** Khách thân rủ thêm một người bạn và để lại tiền thưởng nhỏ */
    friendFrom: 5,
    tip: 0.08,
  },

  staff: {
    rarityStep: 1.2,
    starStep: 0.04,
    levelStep: 0.08,
    maxStar: 5,
    maxLevel: 10,
    /** Bậc độ hiếm: C, B, A, S, SS, SSS, SSS+ */
    skillSlots: [1, 1, 2, 3, 4, 5, 6],
    baseWage: { chef: 40, waiter: 30, cleaner: 21, cashier: 24, manager: 75, marketer: 55 } as Record<Role, number>,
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
    marketMax: 52,
    /** số ngày đầu chợ việc có nhiều người dọn bàn, thu ngân */
    marketEarlyDays: 3,
    cap: [6, 8, 11, 14, 18],
    poachPayFrom: 3,
    poachPayShare: 0.5,
  },

  /** Nhân viên tiếp thị và các chương trình. Tác dụng ghi [người mới vào nghề, người giỏi nhất]. */
  marketing: {
    /** Mỗi chừng này quán được một người, ít nhất một */
    perShops: 4,
    /** Chợ việc mỗi ngày luôn có chừng này người tiếp thị */
    market: 3,
    recentDays: 5,
    /** Hẹn trước nhiều nhất mấy ngày */
    maxAhead: 5,
    /** Bàn có khách từ mức này trở lên thì báo quán đã gần kín */
    fullFrom: 0.85,
    /** Tốc độ của người giỏi nhất, để quy tay nghề về 0..1 */
    topSpeed: 5,
    /** Phần thời gian bận khi đang chạy và khi rảnh */
    load: { on: 0.7, off: 0.25 },
    /** `rest`: số ngày nghỉ trước khi người đó, quán đó chạy lại cùng chương trình */
    kinds: {
      pheBinh: { sat: [0.03, 0.055], satMax: 0.06, speed: [0.08, 0.15], tired: 6, rest: 2 },
      // `spend`: khách tới nhờ lời mời gọi thêm món, hoá đơn cả quán cao hơn chừng này; nhờ vậy quán kín bàn cũng có lợi
      quangBa: { demand: [0.2, 0.4], spend: [0.08, 0.16], days: 2, cost: 160, rest: 3 },
      danhTieng: { rep: [1, 2.4], days: 3, rest: 3 },
    } satisfies Record<PromoKind, object> as { pheBinh: { sat: [number, number]; satMax: number; speed: [number, number]; tired: number; rest: number }; quangBa: { demand: [number, number]; spend: [number, number]; days: number; cost: number; rest: number }; danhTieng: { rep: [number, number]; days: number; rest: number } },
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
    /** Ăn món bình dân nhanh nên bàn xoay vòng nhiều lượt, món sang ăn lâu */
    eatTime: { coBan: 6, binhDan: 4, trungLuu: 12, sangTrong: 16, phu: 6 } as Record<Scale, number>,
    /** Số lượt khách một bàn phục vụ được mỗi ngày khi quán đủ người, dùng để ước tính */
    turns: { coBan: 5.8, binhDan: 6.6, trungLuu: 4.6, sangTrong: 3.8, phu: 6 } as Record<Scale, number>,
    orderSizeTime: 0.3,
    /** Phần kiên nhẫn hồi lại khi được phục vụ một bước */
    patienceRefill: 0.28,
    payDrain: 0.5,
    maxQueue: 10,
  },

  /**
   * Tính cách từng khu. `demand` = số nhóm khách mỗi ngày trên mỗi lô (mật độ), `income` = mức thu nhập 0-100.
   * Từng lô chênh nhẹ quanh hai con số này. `mix` = tỉ lệ bình dân, gia đình, sành ăn, khách vội.
   */
  zones: {
    ngoaiO: { name: 'Ngoại ô', special: false, price: 350, demand: 2.2, income: 28, mix: [55, 28, 5, 12], curve: 'thuong', buildLevel: 0 },
    sinhVien: { name: 'Khu sinh viên và công nhân', special: false, price: 420, demand: 41, income: 36, mix: [62, 6, 4, 28], curve: 'chieu', buildLevel: 0 },
    khuPho: { name: 'Khu phố', special: false, price: 1050, demand: 6.8, income: 50, mix: [45, 27, 11, 17], curve: 'thuong', buildLevel: 0 },
    hanhChinh: { name: 'Khu hành chính', special: true, price: 1900, demand: 33, income: 64, mix: [30, 6, 12, 52], curve: 'trua', buildLevel: 10 },
    trungTam: { name: 'Trung tâm', special: true, price: 2700, demand: 42, income: 68, mix: [30, 20, 26, 24], curve: 'khuya', buildLevel: 15 },
    nhaGiau: { name: 'Khu nhà giàu', special: true, price: 3200, demand: 11, income: 92, mix: [8, 24, 62, 6], curve: 'toi', buildLevel: 15 },
  } as Record<Zone, { name: string; special: boolean; price: number; demand: number; income: number; mix: [number, number, number, number]; curve: 'thuong' | 'chieu' | 'trua' | 'toi' | 'khuya'; buildLevel: number }>,

  /** Mật độ và thu nhập của từng lô */
  city: {
    /** Chênh ngẫu nhiên giữa các lô cùng khu */
    densitySpread: 0.1,
    incomeSpread: 5,
    /** Lô góc và lô mặt đường lớn đông hơn */
    cornerDensity: 0.06,
    avenueDensity: 0.12,
    /** Giá đất theo mật độ và thu nhập (số mũ), và mỗi ngày giá đuổi kịp chỉ số bao nhiêu phần */
    priceDensityExp: 0.5,
    priceIncomeExp: 0.5,
    priceLag: 0.22,
    /** Khách thu nhập khác nhau thích món quy mô khác nhau: (thu nhập / 50) ^ số mũ */
    taste: { coBan: -0.6, binhDan: -0.35, trungLuu: 0.7, sangTrong: 2.6, phu: 0 },
    /** Thực đơn hợp hay lệch thu nhập quanh quán làm lượng khách đổi trong khoảng này */
    fitRange: [0.12, 1.5],
    /** Mức giá khách thấy vừa phải so với giá gợi ý: (thu nhập / 50) ^ số mũ */
    fairPriceExp: 0.2,
    /** Người thu nhập thấp để ý giá hơn */
    priceSenseExp: 0.4,
    /** Quầy mang đi: thu nhập mỗi ngày = gốc + hệ số x mật độ x căn(thu nhập/60), nhân danh tiếng/3 */
    takeaway: { base: 8, perDensity: 5.8 },
    /** Nhiều loại quán khác nhau gần nhau làm cả khu đông thêm, mỗi loại một ít */
    mixBonus: 0.02,
    mixMax: 0.1,
  },

  /** Dự án quy hoạch của thành phố */
  projects: {
    firstDay: [3, 5],
    gapDays: [8, 10],
    noticeDays: [3, 5],
    chance: [60, 90],
    radius: 3,
    densityRange: [0.5, 1.8],
    /** `during` = lúc đang làm, `after` = khi xong. Mật độ tính theo phần, thu nhập cộng thẳng vào chỉ số */
    defs: {
      daiHoc: { name: 'Trường đại học', desc: 'Khách trẻ đông hẳn lên, mức chi thấp hơn một chút.', zones: ['sinhVien', 'khuPho', 'ngoaiO'], days: 3, during: [-0.05, 0], after: [0.35, -4] },
      khuCongNghiep: { name: 'Khu công nghiệp', desc: 'Công nhân đông, thích món bình dân.', zones: ['ngoaiO', 'sinhVien'], days: 3, during: [-0.05, 0], after: [0.32, -5] },
      thuongMai: { name: 'Trung tâm thương mại', desc: 'Khách đông và chịu chi hơn.', zones: ['khuPho', 'trungTam', 'hanhChinh'], days: 4, during: [-0.08, 0], after: [0.22, 7] },
      congVien: { name: 'Công viên', desc: 'Khu ở đẹp lên, thu nhập tăng.', zones: ['khuPho', 'nhaGiau', 'sinhVien', 'ngoaiO'], days: 3, during: [0, 0], after: [0.08, 9] },
      suaDuong: { name: 'Sửa đường', desc: 'Lúc thi công vắng khách, làm xong thì đông hơn trước.', zones: ['khuPho', 'trungTam', 'hanhChinh', 'ngoaiO', 'sinhVien'], days: 4, during: [-0.28, 0], after: [0.14, 2] },
      giaiToa: { name: 'Giải tỏa', desc: 'Dân dời đi, khu này vắng một thời gian dài. Đất và quán của bạn không bị thu hồi.', zones: ['khuPho', 'ngoaiO', 'sinhVien'], days: 12, during: [-0.35, -2], after: [0.05, 4] },
    } as Record<ProjectType, { name: string; desc: string; zones: Zone[]; days: number; during: [number, number]; after: [number, number] }>,
  },

  /** Khách đi ăn nhiều quán trong một chuyến */
  trip: {
    on: true,
    maxStops: 3,
    radius: 3,
    /** Độ đói lúc ra khỏi nhà = từ + khoảng x ngẫu nhiên ^ mũ; khách ăn vặt đói ít hơn */
    hunger: { from: 86, span: 96, exp: 1.2, snackLess: 48 },
    hungerType: { binhDan: 1, giaDinh: 1, sanhAn: 1.12, khachVoi: 0.7 } as Record<CustomerType, number>,
    tourHunger: 1.12,
    /** Một suất làm no bao nhiêu */
    fill: { coBan: 54, binhDan: 58, trungLuu: 52, sangTrong: 42, phu: 24 },
    /** Còn đói từ mức này thì đi tiếp */
    hungryFrom: 12,
    /** Tiền mang theo mỗi người = (gốc + hệ số x thu nhập) x ngẫu nhiên trong khoảng */
    budget: { base: 26, perIncome: 1.5, range: [0.75, 1.5] },
    /** Sau món chính thì thích quán món phụ hơn */
    snackAfterMain: 3,
    mainWhenLight: 0.35,
    sameOwner: 1.5,
    happyFrom: 0.6,
    /** Sức kéo của việc về nhà luôn */
    goHome: 0.02,
    /** Quán hết bàn thì khách đi tiếp ngại ghé hơn */
    crowded: 0.45,
    walk: { base: 2, perLot: 1.5 },
  },

  demand: {
    /** Thành phố đông dần đến cuối ván */
    growth: 1,
    outside: 0.5,
    distanceDecay: 1.5,
    reputationExp: 2,
    /** Quán lâu năm và quán có Sao Bếp Vàng được nhiều người biết đến hơn */
    levelPull: 0.05,
    starPull: 0.08,
    fullPenalty: 0.3,
    queuePenalty: 0.15,
    menuVarietyBonus: 0.03,
    /** Quán cùng hướng ở gần nhau chia khách của nhau; khác quy mô món thì chia ít hơn */
    sameKindNear: 0.12,
    otherTierNear: 0.4,
    nearDistance: 3,
    /** Quán món phụ có nhóm khách ăn vặt riêng, bằng tỉ lệ này của lượng khách thường */
    snackShare: 0.9,
    /** Nhu cầu theo giờ mở cửa: sáng, trưa, chiều, tối */
    curves: {
      chieu: [0.4, 0.6, 0.9, 0.8, 0.8, 1.3, 2.1, 1.6, 0.9],
      khuya: [0.6, 0.7, 1.1, 0.9, 0.7, 1.0, 1.8, 1.9, 1.2],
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
    /** Quán mới của chuỗi được thừa kinh nghiệm: cấp bắt đầu = 1 + phần này của (cấp quán cao nhất - 1) */
    startShare: 0.4,
    /** Phòng ăn: cạnh phòng, giá mở rộng tới mức đó, số bàn và số bếp tối đa */
    rooms: [
      { size: 8, cost: 0, tables: 4, stoves: 2 },
      { size: 10, cost: 300, tables: 6, stoves: 3 },
      { size: 12, cost: 850, tables: 9, stoves: 5 },
      { size: 14, cost: 2000, tables: 14, stoves: 7 },
      { size: 16, cost: 4200, tables: 20, stoves: 9 },
    ],
    /**
     * Tầng lầu, xây sau khi phòng đã rộng hết mức của lô. `cost` là giá tầng 2 theo mức phòng, mỗi tầng cao hơn đắt thêm `mul` lần; `upkeep` là phí mỗi ngày của tầng 2, 3, 4.
     * Mỗi tầng cho thêm số bàn, đồ trang trí như tầng trệt, thêm `stoves` bếp, thêm `staff` lần mức nhân viên của phòng, và cần thêm `beauty` lần điểm đẹp.
     * Việc ở tầng lầu chậm hơn `slow` mỗi tầng. `sure`: lời thật thường chỉ bằng chừng này phần lời tính ra, dùng cho ước tính trước khi xây.
     * Đổi số thì chạy lại `node scripts/storeys.ts`.
     */
    storey: { cost: [0, 0, 5000, 8000, 13500], mul: 1.25, upkeep: [16, 22, 28], stoves: 1, staff: 0.5, beauty: 0.25, slow: 0.05, sure: 0.75 },
    /** Bộ bàn kèm ghế, 4 cấp: gỗ, mây, nệm, nhung. `price` là giá bộ gỗ theo số chỗ, `perSeat` là phần đắt thêm mỗi chỗ so với bộ gỗ */
    sets: {
      price: { 2: 73, 4: 156, 6: 274 } as Record<number, number>,
      perSeat: [0, 14, 28, 41],
      /** khách ngồi êm thì kiên nhẫn hơn */
      comfort: [0, 0.04, 0.08, 0.13],
      level: [1, 4, 9, 15],
      /** bộ 6 chỗ cần nhà hàng cấp này */
      bigLevel: 3,
    },
    /**
     * Độ thoáng của phòng, 0 (chật) tới 1 (rất thoáng), 0,5 là vừa phải. Lấy số nhỏ hơn trong hai số: số bàn so với mức `rooms.tables` của phòng,
     * và phần trống thật quanh từng bàn. Nhờ vậy kéo tay cũng được tính đúng, và dồn bàn vào một góc thì không được coi là thoáng.
     */
    space: {
      /** ba kiểu tự xếp: số bàn so với mức chuẩn của phòng */
      ratio: [1.2, 1, 0.8],
      /** phần ô trống quanh bàn ứng với độ thoáng 0; 0,5; 1 */
      gap: [0.2, 0.36, 0.55],
      /** ở mức hết cỡ: khách bớt hài lòng khi chật, hài lòng thêm khi thoáng, nhân với độ để ý của từng loại khách */
      satTight: 0.04,
      satAiry: 0.04,
      /**
       * Ngồi chật thì gia đình và khách sành ăn gọi bớt món, ngồi thoáng thì gọi thêm; khách vội không để ý. Quán đông lúc nào cũng kín bàn,
       * nên thêm bớt 20% số bàn là thêm bớt gần 20% khách: hai cột này phải đủ lớn thì mới có khu hợp xếp dày, có khu hợp thoáng đẹp.
       * Đổi số thì chạy lại `node scripts/layouts.ts`.
       */
      billTight: { binhDan: 0, giaDinh: 0.11, sanhAn: 0.24, khachVoi: 0 } as Record<CustomerType, number>,
      billAiry: { binhDan: 0.01, giaDinh: 0.12, sanhAn: 0.42, khachVoi: 0 } as Record<CustomerType, number>,
      care: { binhDan: 0.6, giaDinh: 1, sanhAn: 1.6, khachVoi: 0.3 } as Record<CustomerType, number>,
    },
    /** Trang trí, độ thoáng và chương trình tiếp thị cộng lại không làm khách hài lòng thêm quá mức này */
    moodCap: 0.12,
    /**
     * Độ đẹp: đồ trang trí, kiểu sàn, kiểu tường và bàn ghế cấp cao cho điểm. Đủ `cap` điểm (theo cỡ phòng) thì được trọn phần thưởng, chưa đủ thì được theo tỉ lệ.
     * Mua đủ bằng xu được; đồ kim cương chỉ ngang một món xu hạng vừa. Cùng một món thì món sau chỉ còn `again` lần món trước.
     * `set` là điểm của mỗi bộ bàn ghế theo cấp; cả quán thì bàn ghế góp nhiều nhất `setShare` mức cần, phần còn lại phải nhờ trang trí.
     */
    beauty: { bill: 0.08, sat: 0.03, cap: [14, 30, 66, 90, 140], again: 0.6, gem: 4, gift: 2, style: 2, set: [0, 1, 2, 3], setShare: 0.6 },
    floorDecorMax: [6, 8, 10, 12, 14],
    wallDecorMax: [6, 8, 10, 12, 14],
    upkeepBase: 8,
    /** Phí điều hành chuỗi: mỗi cặp quán tốn thêm chừng này mỗi ngày, nên chuỗi càng dài mỗi quán càng kém lời */
    chainUpkeep: 5,
    /** Quán món phụ dễ trông coi, chỉ tính bằng phần này của một nhà hàng trong phí điều hành và giá mở quán */
    snackChain: 0.4,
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
    branch: { name: 'Nhà hàng mới', short: 'Nhà hàng', cost: 1000, upkeep: 0, desc: 'Mở thêm một nhà hàng, có sẵn 2 bộ bàn ghế, 1 bếp.' },
    snack: { name: 'Quán món phụ', short: 'Quán phụ', cost: 380, upkeep: 0, desc: 'Chè, trà sữa, cà phê, bánh ngọt hoặc kem. Vốn thấp, cần ít người.' },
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
    demolishRefund: 0.3,
    resale: 0.75,
  },

  land: {
    size: 16,
    /**
     * Diện tích lô: nhỏ, vừa, lớn. `room` là mức phòng ăn rộng nhất (thứ tự trong shop.rooms: 12x12, 14x14, 16x16), `storeys` là số tầng cao nhất kể cả tầng trệt:
     * lô nhỏ xây cao, lô lớn trải rộng, tổng diện tích gần bằng nhau nên giá đất không khác. `share` là phần lô nhỏ và phần lô lớn của mỗi khu, còn lại là lô vừa. Mọi lô khởi đầu đều cỡ `start`.
     */
    sizes: {
      names: ['Nhỏ', 'Vừa', 'Lớn'],
      room: [2, 3, 4],
      storeys: [4, 3, 2],
      start: 1,
      share: { ngoaiO: [0.2, 0.45], sinhVien: [0.35, 0.3], khuPho: [0.4, 0.25], hanhChinh: [0.45, 0.2], trungTam: [0.45, 0.2], nhaGiau: [0.2, 0.45] } as Record<Zone, [number, number]>,
    },
    /** Đến cuối ván chuẩn 60 ngày, giá đất tăng thêm bấy nhiêu lần giá gốc */
    growthAtEnd: 1.1,
    devPerNeighbor: 0.05,
    /** Thuế đất mỗi ngày trên giá trị lô; tăng dần theo số lô đang giữ */
    taxRate: 0.0035,
    taxPerExtraLot: 0.05,
    taxFreeLots: 1,
    requestWindow: 8,
    /**
     * Lô khởi đầu theo số đối thủ chính, mỗi ván bốc thăm ai ngồi đâu. Chọn bằng mô phỏng 300 ván mỗi bộ: chỗ gần đại lộ đông khách hơn,
     * chỗ xa đối thủ dễ mở rộng hơn, nên hai điều này phải bù cho nhau. Đổi số nào thì chạy lại `npm run simulate -- 300 h=1 n=5`.
     */
    starts: {
      1: [[5, 1]],
      2: [[5, 1], [10, 1]],
      3: [[5, 1], [14, 3], [5, 14]],
      4: [[5, 1], [10, 14], [10, 1], [5, 14]],
      5: [[4, 1], [11, 1], [4, 14], [11, 14], [1, 5]],
      6: [[4, 1], [11, 1], [4, 14], [11, 14], [1, 5], [14, 10]],
    } as Record<number, [number, number][]>,
    /** Bán đất lại cho thành phố */
    sellBack: 0.7,
  },

  auction: {
    seconds: 20,
    minRaise: 0.1,
    bankruptStart: 0.5,
    /** Phiên cố định cho khu đặc biệt: mấy ngày một lần, báo trước mấy ngày, mấy lô */
    everyDays: 4,
    noticeDays: 2,
    lotsBase: 3,
    lotsPerPlayer: 0.5,
  },

  takeover: {
    priceFactor: 2,
    defendSeconds: 30,
    defendFee: 0.3,
    cooldownDays: 3,
    protectDays: 5,
    /** Mỗi chủ đất nhận tối đa một đề nghị trong bấy nhiêu ngày, tính chung mọi đối thủ */
    targetDays: 3,
    /** Vừa trả phí giữ đất trong bấy nhiêu ngày thì lần sau chỉ trả phần này */
    defendRepeatDays: 10,
    defendRepeat: 0.5,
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
    /** Một tháng là mấy ngày; lãi cộng dồn mỗi ngày, trừ một lần vào cuối tháng */
    monthDays: 10,
    noticeDays: 2,
    /** Hạn mức = phần này của giá đất và phần này của công trình đem thế chấp */
    landShare: 0.15,
    buildingShare: 0.05,
    /** Vay không cần thế chấp */
    unsecuredMax: 100,
    unsecuredRate: 0.18,
    minLoan: 50,
    /** Lãi mỗi tháng theo số tiền khoản vay; mốc co giãn theo độ dài ván */
    tiers: [[0, 0.15], [1000, 0.12], [5000, 0.09], [20000, 0.07]] as [number, number][],
    mergeFee: 0.02,
    /** Thiếu tiền lãi: có bấy nhiêu ngày tự xoay xở rồi ngân hàng bán tài sản */
    graceDays: 2,
    saleStart: 0.7,
    /** Nợ vượt phần này của giá trị thế chấp thì cảnh báo, quá hạn thì xử lý */
    marginCall: 0.85,
    marginDays: 5,
    /** Tiền lãi chiếm bao nhiêu phần lợi nhuận tháng: tới mức đầu là an toàn, quá mức sau là nguy hiểm */
    risk: [0.2, 0.5],
    /** Nợ trên giá trị thế chấp: tới mức đầu là an toàn, quá mức sau là nguy hiểm */
    riskValue: [0.45, 0.7],
    /** Tiền mặt âm bị tính thêm mỗi ngày */
    overdraftInterest: 0.03,
  },

  bankruptcy: { days: 5 },

  win: {
    /** Phần lô phải có để thắng ngay, theo số đối thủ chính */
    landShare: { 1: 0.5, 2: 0.5, 3: 0.5, 4: 0.5, 5: 0.4, 6: 0.35 } as Record<number, number>,
    reputationBonus: 200,
  },

  /** Quản lý được giao việc tuyển người */
  hiring: {
    /** Mỗi tác dụng của skill đáng bao nhiêu lần phần tốc độ tăng thêm của một người */
    worth: {
      cook: 1, cookNuoc: 1, cookNuong: 1, cookBot: 1, cookBig: 0.35, cost: 0.6, quality: 1.2, take: 0.45, serve: 0.45, clean: 1, cleanBig: 0.5, pay: 0.7, payBig: 0.45,
      sub: 0.2, learn: 0.1, tireless: 0.05, patience: 0.6, sat: 2, satFamily: 0.7, satGourmet: 0.7, satRush: 0.7, tip: 1, bill: 1.5, rep: 0.4, demand: 1,
      shopXp: 0.4, upkeep: 0.15, lead: 3, mood: 0.005, allCost: 1.2, teach: 0.2, extraXp: 0.1,
    } as Record<string, number>,
    /** Coi trọng giá rẻ đến đâu theo mức lương chung: 1 là tính đúng tiền lương */
    wageCare: { thap: 1.25, chuan: 1, cao: 0.8 } as Record<'thap' | 'chuan' | 'cao', number>,
    /** Bận từ mức này là quá tải; bận vừa vừa thì phải có khách bỏ về vì khâu đó mới tuyển thêm */
    busy: 0.78,
    fair: 0.6,
    lostShare: 0.03,
    /** Thêm người mà cả nhóm còn bận dưới mức này thì không tuyển */
    idle: 0.35,
    /** Tăng năng suất thì giữ lại được bấy nhiêu phần khách đang bỏ về vì khâu đó; khâu quá tải thì khách tăng theo bấy nhiêu phần, nhiều nhất `maxShare` */
    save: 0.6,
    overShare: 0.5,
    maxShare: 2,
    /** Một bàn tiếp được chừng này nhóm mỗi ngày; quán đã gần mức đó thì thêm người cũng không thêm khách */
    turns: 9,
    /** Theo bậc quản lý: chấm người sai lệch tối đa bấy nhiêu */
    noise: [0.35, 0.25, 0.15, 0.08, 0.04, 0.02, 0],
    /** Nhìn lại mấy ngày gần nhất */
    lookback: 2,
    /** Luôn để dành từng này ngày lương của cả chuỗi */
    fundDays: 3,
    perDay: 4,
    repeatDays: 3,
    log: 6,
    /** Gợi ý thay khi làm được việc hơn từng này lần, và lời thêm mỗi ngày ít nhất bấy nhiêu phần lương */
    replaceUse: 1.15,
    replaceGain: 0.5,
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
    /** Mỗi ngày phải chờ để dành làm một khoản đầu tư kém hấp dẫn đi chừng này */
    waitCost: 0.3,
    personalities: {
      gomDat: { name: 'Thích gom đất', land: 1.12, care: 0.95, talent: 1.0, raid: 0.4, debt: 0.9 },
      chamChut: { name: 'Chăm chút nhà hàng', land: 1.0, care: 1.26, talent: 1.05, raid: 0.45, debt: 0.7 },
      sanNguoi: { name: 'Săn nhân viên giỏi', land: 1.0, care: 1.0, talent: 1.13, raid: 0.6, debt: 0.65 },
      thauTom: { name: 'Hay thâu tóm', land: 1.12, care: 1.02, talent: 1.02, raid: 1.6, debt: 1.0 },
    } as Record<Personality, { name: string; land: number; care: number; talent: number; raid: number; debt: number }>,
  },
}

export const RARITY = ['C', 'B', 'A', 'S', 'SS', 'SSS', 'SSS+'] as const
export const ROLE_NAMES: Record<Role, string> = {
  chef: 'Đầu bếp',
  waiter: 'Phục vụ',
  cleaner: 'Dọn bàn',
  cashier: 'Thu ngân',
  manager: 'Quản lý',
  marketer: 'Tiếp thị',
}

export const ZONE_NAMES = Object.fromEntries(Object.entries(CONFIG.zones).map(([k, z]) => [k, z.name])) as Record<Zone, string>
