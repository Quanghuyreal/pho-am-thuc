export type ShopGroup = 'ban' | 'ghe' | 'bep' | 'san' | 'tuong' | 'latSan' | 'kieuTuong'
export const SHOP_GROUPS: Record<ShopGroup, string> = { ban: 'Bàn ăn', ghe: 'Ghế ngồi', bep: 'Bếp nấu', san: 'Trang trí sàn', tuong: 'Trang trí tường', latSan: 'Kiểu lát sàn', kieuTuong: 'Kiểu tường' }

export interface ShopItem {
  id: string
  group: ShopGroup
  name: string
  /** trả bằng xu hoặc đá quý, chỉ một trong hai */
  xu?: number
  gem?: number
  /** cấp nhà hàng cần có */
  level?: number
  /** bàn: số ghế tối đa; ghế: thêm kiên nhẫn; bếp: tốc độ */
  seats?: number
  comfort?: number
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
]
export const ITEM: Record<string, ShopItem> = Object.fromEntries(SHOP.map((x) => [x.id, x]))

export interface Achievement { id: string; name: string; desc: string; gems: number }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'khach100', name: 'Đông khách', desc: 'Phục vụ 100 khách', gems: 2 },
  { id: 'khach2000', name: 'Quán quen của phố', desc: 'Phục vụ 2.000 khách', gems: 5 },
  { id: 'khach20000', name: 'Cả thành phố biết tên', desc: 'Phục vụ 20.000 khách', gems: 10 },
  { id: 'quan2', name: 'Có chi nhánh', desc: 'Có 2 quán', gems: 3 },
  { id: 'quan5', name: 'Chuỗi nhỏ', desc: 'Có 5 quán', gems: 6 },
  { id: 'quan15', name: 'Đế chế ẩm thực', desc: 'Có 15 quán', gems: 12 },
  { id: 'congNhan', name: 'Được công nhận', desc: 'Một nhà hàng được công nhận', gems: 5 },
  { id: 'nhanVienS', name: 'Thầy giỏi trò hay', desc: 'Có nhân viên bậc S', gems: 3 },
  { id: 'nhanVienSSS', name: 'Bậc kỳ tài', desc: 'Có nhân viên bậc SSS', gems: 8 },
  { id: 'nhanVienMax', name: 'Huyền thoại', desc: 'Có nhân viên bậc SSS+', gems: 15 },
  { id: 'mon25', name: 'Bếp trưởng ham học', desc: 'Học được 25 món', gems: 4 },
  { id: 'mon100', name: 'Bách khoa ẩm thực', desc: 'Học được 100 món', gems: 12 },
  { id: 'dauGia', name: 'Tiếng búa vàng', desc: 'Thắng một phiên đấu giá khu đặc biệt', gems: 3 },
  { id: 'lai5000', name: 'Hốt bạc', desc: 'Lãi 5.000 xu trong một ngày', gems: 5 },
]
