import { keepsakeId, REGULARS } from './regulars.ts'

export type ShopGroup = 'ban' | 'ghe' | 'bep' | 'san' | 'tuong' | 'latSan' | 'kieuTuong' | 'dongPhuc' | 'bienHieu' | 'matTien' | 'hieuUng' | 'khungTen'
export const SHOP_GROUPS: Record<ShopGroup, string> = { ban: 'Bàn ăn', ghe: 'Ghế ngồi', bep: 'Bếp nấu', san: 'Trang trí sàn', tuong: 'Trang trí tường', latSan: 'Kiểu lát sàn', kieuTuong: 'Kiểu tường', dongPhuc: 'Trang phục nhân viên', bienHieu: 'Biển hiệu', matTien: 'Mặt tiền', hieuUng: 'Hiệu ứng đập thẻ', khungTen: 'Khung tên' }
/** Đồ mua một lần, dùng được cho mọi quán */
export const STYLE_GROUPS: ShopGroup[] = ['latSan', 'kieuTuong', 'dongPhuc', 'bienHieu', 'matTien', 'hieuUng', 'khungTen']
/** Đồ đổi riêng cho từng quán, tên trường tương ứng trong Branch */
export const BRANCH_STYLE: Partial<Record<ShopGroup, 'floor' | 'wall' | 'uniform' | 'sign' | 'facade'>> = { latSan: 'floor', kieuTuong: 'wall', dongPhuc: 'uniform', bienHieu: 'sign', matTien: 'facade' }

export interface ShopItem {
  id: string
  group: ShopGroup
  name: string
  /** trả bằng xu hoặc kim cương, chỉ một trong hai */
  xu?: number
  gem?: number
  /** cấp nhà hàng cần có */
  level?: number
  /** bàn: số ghế tối đa; ghế: thêm kiên nhẫn; bếp: tốc độ */
  seats?: number
  comfort?: number
  /** quà của khách quen: không mua, không bán */
  gift?: boolean
  speed?: number
  look: string
}
const i = (group: ShopGroup, id: string, name: string, look: string, o: Partial<ShopItem>): ShopItem => ({ id, group, name, look, ...o })

export const SHOP: ShopItem[] = [
  i('ban', 'banGo', 'Bàn gỗ nhỏ', '#B9834F', { xu: 45, seats: 2 }),
  i('ban', 'banVuong', 'Bàn vuông 4 chỗ', '#C98F55', { xu: 100, seats: 4 }),
  i('ban', 'banTron', 'Bàn tròn khăn trắng', '#F3EBDD', { xu: 220, seats: 4, level: 6 }),
  i('ban', 'banDai', 'Bàn dài 6 chỗ', '#A66A3A', { xu: 190, seats: 6, level: 3 }),
  i('ban', 'banDa', 'Bàn đá 6 chỗ', '#8C949B', { xu: 420, seats: 6, level: 12 }),
  i('ghe', 'gheGo', 'Ghế gỗ', '#B9834F', { xu: 14, comfort: 0 }),
  i('ghe', 'gheNhua', 'Ghế nhựa đỏ', '#D9432F', { xu: 14, comfort: 0 }),
  i('ghe', 'gheMay', 'Ghế mây', '#D8B06A', { xu: 45, comfort: 0.04, level: 4 }),
  i('ghe', 'gheNem', 'Ghế nệm', '#4C8C4A', { xu: 110, comfort: 0.08, level: 9 }),
  i('ghe', 'gheBoc', 'Ghế bọc nhung', '#7E3B8C', { xu: 260, comfort: 0.13, level: 15 }),
  i('bep', 'bepDon', 'Bếp nấu', '#9AA0A6', { xu: 160, speed: 1 }),
  i('bep', 'bepGas', 'Bếp ga đôi', '#5C7FA3', { xu: 420, speed: 1.15, level: 5 }),
  i('bep', 'bepCongNghiep', 'Bếp công nghiệp', '#6B737A', { xu: 1200, speed: 1.32, level: 10 }),
  i('bep', 'bepVang', 'Bếp hoàng gia', '#C9992E', { xu: 3400, speed: 1.55, level: 16 }),
  i('san', 'chauCau', 'Chậu cau', 'cay', { xu: 60 }),
  i('san', 'chauQuat', 'Chậu quất', 'quat', { xu: 80 }),
  i('san', 'binhGom', 'Bình gốm', 'gom', { xu: 120 }),
  i('san', 'denDung', 'Đèn đứng tre', 'den', { xu: 180 }),
  i('san', 'beCa', 'Bể cá vàng', 'beca', { gem: 8 }),
  i('san', 'honNonBo', 'Hòn non bộ', 'nonbo', { gem: 12 }),
  i('san', 'suTuDa', 'Đôi sư tử đá', 'sutu', { gem: 20 }),
  i('tuong', 'tranhLang', 'Tranh làng quê', 'tranh', { xu: 60 }),
  i('tuong', 'lichTreo', 'Lịch treo tường', 'lich', { xu: 30 }),
  i('tuong', 'dongHo', 'Đồng hồ quả lắc', 'dongho', { xu: 90 }),
  i('tuong', 'nonLa', 'Bộ nón lá', 'non', { xu: 70 }),
  i('tuong', 'denLong', 'Dây đèn lồng', 'denlong', { xu: 160 }),
  i('tuong', 'quatGiay', 'Quạt giấy lớn', 'quat', { gem: 5 }),
  i('tuong', 'khungHoa', 'Khung hoa giấy', 'hoa', { gem: 8 }),
  i('tuong', 'tranhSonMai', 'Tranh sơn mài', 'sonmai', { gem: 15 }),
  i('latSan', 'sanXiMang', 'Nền xi măng', '#D8CDBB,#CFC3AF', { xu: 0 }),
  i('latSan', 'sanGachBong', 'Gạch bông', '#F0D9A8,#4C8C8A', { xu: 200 }),
  i('latSan', 'sanGo', 'Sàn gỗ', '#C48B55,#B77E49', { xu: 260 }),
  i('latSan', 'sanGachTau', 'Gạch tàu đỏ', '#C0623F,#B25736', { xu: 220 }),
  i('latSan', 'sanCaRo', 'Ca rô đen trắng', '#F4F0E8,#5A5048', { gem: 6 }),
  i('latSan', 'sanCamThach', 'Cẩm thạch', '#EFEAE2,#DCD3C6', { gem: 15 }),
  i('kieuTuong', 'tuongVoi', 'Tường vôi kem', '#F6E3BC,#C9992E', { xu: 0 }),
  i('kieuTuong', 'tuongXanh', 'Tường vôi xanh', '#A9CDB4,#4C8C4A', { xu: 160 }),
  i('kieuTuong', 'tuongVang', 'Tường vàng phố cổ', '#F2B84B,#A5542A', { xu: 200 }),
  i('kieuTuong', 'tuongTre', 'Vách tre', '#DDB871,#9B7435', { xu: 240 }),
  i('kieuTuong', 'tuongGach', 'Tường gạch trần', '#B9623F,#7E3B25', { gem: 6 }),
  i('kieuTuong', 'tuongHoa', 'Giấy dán hoa sen', '#F3C9C4,#B0496A', { gem: 10 }),
  // đồng phục: màu áo, màu tạp dề
  i('dongPhuc', 'dpBaBa', 'Áo bà ba nâu', '#7A5234,#F1E2C6', { gem: 2 }),
  i('dongPhuc', 'dpHoaCuc', 'Tạp dề hoa cúc', '#FFF1D4,#F2A922', { gem: 4 }),
  i('dongPhuc', 'dpBien', 'Áo sọc biển', '#4E8FCB,#FFFFFF', { gem: 6 }),
  i('dongPhuc', 'dpSen', 'Hồng cánh sen', '#D9708F,#FFF6E5', { gem: 9 }),
  i('dongPhuc', 'dpDem', 'Dạ phục đen vàng', '#2F2A35,#E0A92E', { gem: 18 }),
  // biển hiệu: màu nền, màu chữ, kiểu
  i('bienHieu', 'bhGo', 'Biển gỗ mộc', '#8A5A34,#FFF1D4,go', { gem: 3 }),
  i('bienHieu', 'bhPhan', 'Bảng phấn', '#2F4A3E,#FFFFFF,go', { gem: 5 }),
  i('bienHieu', 'bhDenDo', 'Biển đèn lồng', '#B8281E,#FFD56B,longDen', { gem: 8 }),
  i('bienHieu', 'bhXanhNgoc', 'Biển men ngọc', '#1F7A74,#E9FFF8,men', { gem: 12 }),
  i('bienHieu', 'bhDenMau', 'Biển đèn màu', '#2B2350,#FF8FB8,denMau', { gem: 20 }),
  // mặt tiền: màu tường, màu mái hiên, kiểu
  i('matTien', 'mtHoaGiay', 'Giàn hoa giấy', '#FBE7C6,#D9438A,hoa', { gem: 6 }),
  i('matTien', 'mtTre', 'Mặt tiền tre', '#DDB871,#6FA05A,tre', { gem: 8 }),
  i('matTien', 'mtPhoCo', 'Phố cổ tường vàng', '#F2B84B,#8A4B2A,phoCo', { gem: 12 }),
  i('matTien', 'mtXanh', 'Cửa xanh giếng trời', '#CFE6E4,#2F7F8C,phoCo', { gem: 16 }),
  i('matTien', 'mtDaiLe', 'Nhà hát nhỏ', '#F6EDE0,#7E1F2B,cot', { gem: 30 }),
  // hiệu ứng đập thẻ: màu chính, màu phụ, kiểu hạt
  i('hieuUng', 'huPhaoGiay', 'Pháo giấy', '#F2A922,#D9432F,giay', { gem: 3 }),
  i('hieuUng', 'huHoaSen', 'Cánh sen bay', '#F29BB7,#FFF1F5,canh', { gem: 7 }),
  i('hieuUng', 'huBongBong', 'Bong bóng trà sữa', '#8FD0EE,#C9A98A,bong', { gem: 9 }),
  i('hieuUng', 'huLua', 'Lửa chảo', '#FF7A2F,#FFD23F,lua', { gem: 14 }),
  i('hieuUng', 'huSaoBang', 'Sao băng', '#7FB2FF,#FFFFFF,sao', { gem: 22 }),
  // khung tên: màu viền, màu nền, họa tiết
  i('khungTen', 'ktLaChuoi', 'Khung lá chuối', '#4C8C4A,#EAF5E3,la', { gem: 2 }),
  i('khungTen', 'ktGom', 'Khung men gốm', '#2F6FA3,#EAF2FA,gom', { gem: 5 }),
  i('khungTen', 'ktDenLong', 'Khung đèn lồng', '#D9432F,#FFE9D6,den', { gem: 8 }),
  i('khungTen', 'ktSongNuoc', 'Khung sóng nước', '#1F7A74,#E2F5F1,song', { gem: 12 }),
  i('khungTen', 'ktVangSon', 'Khung sơn son thếp vàng', '#B8862B,#8E1F1A,vang', { gem: 25 }),
]
/** Quà kỷ niệm của khách quen, treo như đồ trang trí tường */
export const KEEPSAKES: ShopItem[] = REGULARS.map((r) => i('tuong', keepsakeId(r.id), r.gift, `ky,${r.giftLook},${r.color}`, { gift: true }))
export const ITEM: Record<string, ShopItem> = Object.assign(Object.create(null), Object.fromEntries([...SHOP, ...KEEPSAKES].map((x) => [x.id, x])))

/** Thành tựu cho điểm nhà đầu tư, không tặng kim cương trực tiếp */
export interface Achievement { id: string; name: string; desc: string; xp: number }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'khach100', name: 'Đông khách', desc: 'Phục vụ 100 khách', xp: 24 },
  { id: 'khach2000', name: 'Quán quen của phố', desc: 'Phục vụ 2.000 khách', xp: 60 },
  { id: 'khach20000', name: 'Cả thành phố biết tên', desc: 'Phục vụ 20.000 khách', xp: 120 },
  { id: 'quan2', name: 'Có chi nhánh', desc: 'Có 2 quán', xp: 36 },
  { id: 'quan5', name: 'Chuỗi nhỏ', desc: 'Có 5 quán', xp: 72 },
  { id: 'quan15', name: 'Đế chế ẩm thực', desc: 'Có 15 quán', xp: 144 },
  { id: 'congNhan', name: 'Được công nhận', desc: 'Một nhà hàng được công nhận', xp: 60 },
  { id: 'nhanVienS', name: 'Thầy giỏi trò hay', desc: 'Có nhân viên bậc S', xp: 36 },
  { id: 'nhanVienSSS', name: 'Bậc kỳ tài', desc: 'Có nhân viên bậc SSS', xp: 96 },
  { id: 'nhanVienMax', name: 'Huyền thoại', desc: 'Có nhân viên bậc SSS+', xp: 180 },
  { id: 'mon25', name: 'Bếp trưởng ham học', desc: 'Học được 25 món', xp: 48 },
  { id: 'mon100', name: 'Bách khoa ẩm thực', desc: 'Học được 100 món', xp: 144 },
  { id: 'dauGia', name: 'Tiếng búa vàng', desc: 'Thắng một phiên đấu giá khu đặc biệt', xp: 36 },
  { id: 'lai5000', name: 'Hốt bạc', desc: 'Lãi 5.000 xu trong một ngày', xp: 60 },
]
