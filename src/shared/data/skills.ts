import type { Role } from '../types.ts'

/** Tác dụng cộng dồn. Nhóm "riêng": chỉ áp cho người có skill. Nhóm "chung": áp cho cả quán, mỗi skill chỉ tính một lần trong quán. */
export interface Fx {
  // riêng
  cook: number; cookNuoc: number; cookNuong: number; cookBot: number; cookBig: number; cost: number; quality: number
  take: number; serve: number; clean: number; cleanBig: number; pay: number; payBig: number; sub: number
  learn: number; tireless: number; loyal: number
  // riêng của tiếp thị
  promoSat: number; promoSpeed: number; promoRest: number; promoDemand: number; promoSpend: number; promoDays: number; promoFee: number; promoRep: number
  // chung
  patience: number; sat: number; satFamily: number; satGourmet: number; satRush: number; tip: number; bill: number; rep: number
  demand: number; teach: number; shopXp: number; upkeep: number; lead: number; mood: number; allCost: number; extraXp: number
}
export type FxKey = keyof Fx
export const SHARED_FX: FxKey[] = ['patience', 'sat', 'satFamily', 'satGourmet', 'satRush', 'tip', 'bill', 'rep', 'demand', 'teach', 'shopXp', 'upkeep', 'lead', 'mood', 'allCost', 'extraXp']

export interface SkillDef { id: string; role: Role; name: string; desc: string; fx: Partial<Fx> }
const s = (role: Role, id: string, name: string, desc: string, fx: Partial<Fx>): SkillDef => ({ role, id, name, desc, fx })

export const SKILLS: SkillDef[] = [
  s('chef', 'monNuoc', 'Chuyên món nước', 'Nấu món nước nhanh hơn 25%', { cookNuoc: 0.25 }),
  s('chef', 'monNuong', 'Bậc thầy lửa', 'Nấu món nướng, món xào nhanh hơn 25%', { cookNuong: 0.25 }),
  s('chef', 'monBot', 'Khéo tay nhào bột', 'Làm bánh và món cuốn nhanh hơn 25%', { cookBot: 0.25 }),
  s('chef', 'daoThot', 'Dao thớt thần tốc', 'Nấu mọi món nhanh hơn 10%', { cook: 0.1 }),
  s('chef', 'tietKiem', 'Khéo tính nguyên liệu', 'Món mình nấu tốn ít nguyên liệu hơn 12%', { cost: 0.12 }),
  s('chef', 'neoNem', 'Lưỡi vàng nêm nếm', 'Món mình nấu ngon hơn hẳn', { quality: 0.06 }),
  s('chef', 'nauDoan', 'Nấu cỗ', 'Nấu cho nhóm từ 3 khách nhanh hơn 22%', { cookBig: 0.22 }),
  s('chef', 'trinhBay', 'Trình bày đẹp mắt', 'Khách sành ăn hài lòng hơn', { satGourmet: 0.05 }),
  s('waiter', 'ghiNhanh', 'Ghi món như gió', 'Ghi món nhanh hơn 30%', { take: 0.3 }),
  s('waiter', 'bungKheo', 'Bưng bê khéo léo', 'Bưng món nhanh hơn 30%', { serve: 0.3 }),
  s('waiter', 'kheoNoi', 'Khéo ăn nói', 'Khách trong quán kiên nhẫn hơn 10%', { patience: 0.1 }),
  s('waiter', 'daNang', 'Tháo vát', 'Làm thay dọn bàn, thu ngân nhanh hơn 45%', { sub: 0.45 }),
  s('waiter', 'moiMon', 'Khéo mời món', 'Hóa đơn cao hơn 4%', { bill: 0.04 }),
  s('waiter', 'nhoKhach', 'Nhớ mặt khách quen', 'Danh tiếng tăng nhanh hơn 12%', { rep: 0.12 }),
  s('waiter', 'yeuTre', 'Chiều trẻ nhỏ', 'Khách gia đình hài lòng hơn', { satFamily: 0.05 }),
  s('waiter', 'deoDai', 'Dẻo dai', 'Ít mệt khi việc nhiều', { tireless: 0.5 }),
  s('cleaner', 'lauNhanh', 'Lau một đường', 'Dọn bàn nhanh hơn 25%', { clean: 0.25 }),
  s('cleaner', 'banLon', 'Dọn cỗ', 'Dọn bàn từ 4 ghế nhanh hơn 40%', { cleanBig: 0.4 }),
  s('cleaner', 'sachBong', 'Sạch bong kin kít', 'Khách trong quán hài lòng hơn', { sat: 0.02 }),
  s('cleaner', 'nhanhNhen', 'Nhanh nhẹn gọn gàng', 'Khách vội hài lòng hơn', { satRush: 0.05 }),
  s('cleaner', 'giuDo', 'Giữ gìn đồ đạc', 'Phí bảo trì quán giảm 15%', { upkeep: 0.15 }),
  s('cleaner', 'benSuc', 'Bền sức', 'Ít mệt khi việc nhiều', { tireless: 0.5 }),
  s('cleaner', 'tuHoc', 'Vừa làm vừa học', 'Nhận thêm 50% kinh nghiệm', { learn: 0.5 }),
  s('cleaner', 'phanLoai', 'Phân loại đồ thừa', 'Nguyên liệu cả quán giảm 3%', { allCost: 0.03 }),
  s('cashier', 'tinhNhanh', 'Bấm máy không cần nhìn', 'Tính tiền nhanh hơn 25%', { pay: 0.25 }),
  s('cashier', 'thuDoan', 'Chia hóa đơn giỏi', 'Tính tiền cho nhóm từ 3 khách nhanh hơn 40%', { payBig: 0.4 }),
  s('cashier', 'nuCuoi', 'Nụ cười tỏa nắng', 'Khách trong quán hài lòng hơn', { sat: 0.02 }),
  s('cashier', 'tienTip', 'Khéo xin tiền thưởng', 'Khách hài lòng thưởng thêm 4%', { tip: 0.04 }),
  s('cashier', 'theThanhVien', 'Mời làm khách quen', 'Khách tìm đến quán nhiều hơn 3%', { demand: 0.03 }),
  s('cashier', 'soSach', 'Sổ sách rõ ràng', 'Quán nhận thêm 6% kinh nghiệm', { shopXp: 0.06 }),
  s('cashier', 'sangDa', 'Sáng dạ', 'Nhận thêm 50% kinh nghiệm', { learn: 0.5 }),
  s('cashier', 'gacCua', 'Dỗ khách chờ', 'Khách trong quán kiên nhẫn hơn 6%', { patience: 0.06 }),
  s('manager', 'lanhDao', 'Lãnh đạo', 'Cả quán nhanh thêm 5%', { lead: 0.05 }),
  s('manager', 'truyenNghe', 'Truyền nghề', 'Nhân viên trong quán nhận thêm 25% kinh nghiệm', { teach: 0.25 }),
  s('manager', 'khichLe', 'Khích lệ', 'Nhân viên trong quán vui vẻ hơn', { mood: 6 }),
  s('manager', 'quangBa', 'Quảng bá giỏi', 'Khách tìm đến quán nhiều hơn 5%', { demand: 0.05 }),
  s('manager', 'quanKho', 'Quản kho chặt', 'Nguyên liệu cả quán giảm 5%', { allCost: 0.05 }),
  s('manager', 'tietKiemDien', 'Tắt đèn đúng lúc', 'Phí bảo trì quán giảm 25%', { upkeep: 0.25 }),
  s('manager', 'xayDung', 'Gây dựng thương hiệu', 'Quán nhận thêm 10% kinh nghiệm', { shopXp: 0.1 }),
  s('manager', 'dieuPhoi', 'Điều phối bàn', 'Khách trong quán kiên nhẫn hơn 8%', { patience: 0.08 }),
  s('marketer', 'truyenLua', 'Truyền lửa', 'Ngày nhà phê bình tới, khách hài lòng thêm một chút', { promoSat: 0.01 }),
  s('marketer', 'hauCan', 'Hậu cần chu đáo', 'Ngày nhà phê bình tới, cả quán nhanh thêm 5%', { promoSpeed: 0.05 }),
  s('marketer', 'giuSuc', 'Biết giữ sức', 'Sau ngày được chấm, nhân viên chỉ mệt bằng nửa', { promoRest: 0.5 }),
  s('marketer', 'toRoi', 'Tờ rơi khắp phố', 'Quảng bá kéo thêm 8% khách, khách chi thêm 3%', { promoDemand: 0.08, promoSpend: 0.03 }),
  s('marketer', 'giuNhiet', 'Giữ nhiệt', 'Quảng bá kéo dài thêm 1 ngày', { promoDays: 1 }),
  s('marketer', 'matCa', 'Khéo mặc cả', 'Phí quảng bá giảm 30%', { promoFee: 0.3 }),
  s('marketer', 'keChuyen', 'Kể chuyện thương hiệu', 'Chăm danh tiếng tăng nhanh thêm 30%', { promoRep: 0.3 }),
  s('marketer', 'hocHoi', 'Ham học hỏi', 'Nhận thêm 50% kinh nghiệm', { learn: 0.5 }),
]
export const SKILL: Record<string, SkillDef> = Object.assign(Object.create(null), Object.fromEntries(SKILLS.map((x) => [x.id, x])))
export const skillsOf = (role: Role) => SKILLS.filter((x) => x.role === role)
