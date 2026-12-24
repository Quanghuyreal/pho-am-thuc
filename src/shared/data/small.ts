import type { ShopKind } from '../types.ts'

/** Nhà đầu tư nhỏ: mỗi người một sở trường. `look` là kiểu khuôn mặt trong bộ hình nhân vật. */
export interface SmallInvestor {
  id: string
  name: string
  shop: string
  kind: ShopKind
  skill: string
  look: number
  intro: string
}
const s = (id: string, name: string, shop: string, kind: ShopKind, skill: string, look: number, intro: string): SmallInvestor => ({ id, name, shop, kind, skill, look, intro })

export const SMALL_INVESTORS: SmallInvestor[] = [
  s('muoi', 'Cô Mười Nếp', 'Chè Cô Mười', 'che', 'Quán chè', 1, 'Nồi chè đậu của tôi sôi từ lúc gà chưa gáy.'),
  s('phuoc', 'Chú Phước Phở', 'Phở Phước', 'chauA', 'Phở bình dân', 2, 'Nước dùng trong hay đục, nhìn là biết hôm qua tôi ngủ mấy tiếng.'),
  s('trinh', 'Chị Trinh Cơm Trưa', 'Cơm Trưa Chị Trinh', 'chauA', 'Cơm trưa văn phòng', 3, 'Mười một giờ rưỡi là quán tôi đông hơn thang máy tòa nhà.'),
  s('khang', 'Khang Cà Phê', 'Góc Rang Xay', 'caPhe', 'Cà phê rang tay', 4, 'Tôi nói ít thôi, để ly cà phê nói giùm.'),
  s('bichTram', 'Bích Trâm', 'Tiệm Bánh Trâm Anh', 'banhNgot', 'Bánh ngọt nướng sớm', 5, 'Bánh ra lò lúc năm giờ, hết lúc chín giờ, không để qua đêm.'),
  s('ti', 'Anh Tí Kem Dừa', 'Kem Dừa Anh Tí', 'kem', 'Kem dừa', 6, 'Trời càng nắng tôi càng vui, xin lỗi mọi người trước.'),
  s('ngocLan', 'Ngọc Lan', 'Trà Sữa Lan Man', 'traSua', 'Trà sữa', 7, 'Ít đường hay nhiều đường, tôi nhớ hết khách quen.'),
  s('sau', 'Ông Tám Nước Lèo', 'Bún Ông Tám', 'chauA', 'Bún nước', 8, 'Ba đời bán bún, tôi là đời biết tính sổ đầu tiên.'),
  s('giao', 'Cậu Giao Hàng Hải', 'Bếp Xúc Xích Hải', 'chauAu', 'Đồ Âu ăn nhanh', 0, 'Tôi từng giao đồ ăn nên biết khách ghét nhất là chờ.'),
  s('linhBap', 'Linh Bắp Nướng', 'Bắp Nướng Linh', 'chauMy', 'Đồ nướng đường phố', 9, 'Khói bay tới đâu, khách theo tới đó.'),
  s('ram', 'Ông Ram Bánh Dẹt', 'Bếp Bánh Dẹt', 'trungDong', 'Bánh dẹt và đậu gà', 2, 'Bột phải nghỉ đủ giấc, người cũng vậy.'),
  s('ut', 'Dì Út Sương Sáo', 'Sương Sáo Dì Út', 'che', 'Đồ uống mát', 1, 'Khách ngồi quạt tay là tôi bưng ly ra liền.'),
  s('dat', 'Đạt Bánh Kếp', 'Bánh Kếp Đạt', 'banhNgot', 'Bánh kếp', 4, 'Tôi lật bánh bằng một tay, tay kia bấm máy tính.'),
  s('hongYen', 'Hồng Yến', 'Quán Vỉa Hè Yến', 'chauA', 'Đồ cuốn', 3, 'Quán nhỏ, ghế thấp, chuyện dài.'),
]
export const SMALL: Record<string, SmallInvestor> = Object.fromEntries(SMALL_INVESTORS.map((x) => [x.id, x]))
