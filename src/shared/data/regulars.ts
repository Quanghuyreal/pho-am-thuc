import type { ShopKind } from '../types.ts'

/** Hình món kỷ niệm khi trưng trong quán */
export type KeepsakeLook = 'khung' | 'hop' | 'binh' | 'tuong' | 'sach' | 'den'
export interface Regular {
  id: string
  name: string
  job: string
  /** hay ăn ở loại quán này */
  kind: ShopKind
  /** tên món ưa thích, đúng như trong danh sách món */
  dish: string
  look: number
  story: [string, string, string]
  gift: string
  giftLook: KeepsakeLook
  color: string
}
const r = (id: string, name: string, job: string, kind: ShopKind, dish: string, look: number, story: [string, string, string], gift: string, giftLook: KeepsakeLook, color: string): Regular => ({ id, name, job, kind, dish, look, story, gift, giftLook, color })

export const REGULARS: Regular[] = [
  r('baTu', 'Bà Tư Vé Số', 'Bán vé số', 'chauA', 'Phở bò', 1, ['Bà đi bộ mười hai cây số mỗi ngày và chỉ nghỉ chân ở quán nào có quạt trần.', 'Bà kể có lần bán trúng tờ độc đắc cho một anh xe ôm. Anh quay lại, không phải để khoe mà để trả tiền tờ vé hôm đó mua chịu.', 'Hôm nay bà đem tới một tờ vé cũ ép trong khung: “Tờ này không trúng, nhưng nhờ nó bà mới ghé quán mình lần đầu.”'], 'Tờ vé số ép khung', 'khung', '#D9432F'),
  r('thayLoc', 'Thầy Lộc', 'Dạy toán đã nghỉ hưu', 'chauA', 'Bún chả', 8, ['Thầy luôn ngồi quay lưng ra cửa vì “nhìn xe chạy là lại ngồi tính vận tốc”.', 'Học trò cũ của thầy nay là kỹ sư cầu đường, gọi điện hỏi bài y như hồi lớp bảy.', 'Thầy tặng cây thước gỗ dùng suốt ba mươi năm: “Đo gì cũng được, trừ lòng người.”'], 'Cây thước gỗ của thầy', 'hop', '#B9834F'),
  r('miu', 'Bé Miu', 'Học lớp ba', 'kem', 'Kem dừa', 5, ['Bé tới cùng một con mèo bông, và mèo bông cũng phải có ghế.', 'Bé đang để dành tiền mua cho mèo bông một người em.', 'Mèo bông đã có em. Bé tặng quán chiếc nơ cũ của mèo vì “nó lớn rồi, không đeo nữa”.'], 'Chiếc nơ của mèo bông', 'hop', '#EC6F9A'),
  r('anhHoa', 'Anh Hòa Xe Tải', 'Tài xế đường dài', 'chauMy', 'Bánh mì xúc xích', 2, ['Anh ăn nhanh, đi nhanh, nhưng lần nào cũng gửi lời chào cả bếp.', 'Trên xe anh có cuốn sổ ghi quán ngon của hai mươi tỉnh. Quán bạn vừa được thêm vào.', 'Anh xé tặng đúng trang ghi tên quán, bên cạnh có ba dấu sao vẽ bằng bút bi.'], 'Trang sổ đường dài', 'khung', '#3F74A8'),
  r('coDiep', 'Cô Điệp', 'Thợ may', 'chauAu', 'Bánh mì nướng cà chua', 3, ['Cô nhìn khăn trải bàn trước rồi mới nhìn thực đơn.', 'Hồi trẻ cô may áo cưới cho cả con phố, trừ áo của chính mình.', 'Tháng sau cô cưới. Cô tặng quán mảnh vải thừa của chiếc áo, thêu tên quán ở góc.'], 'Khăn thêu tên quán', 'khung', '#F3C9C4'),
  r('ongTam', 'Ông Tám Cờ', 'Vô địch cờ công viên', 'caPhe', 'Cà phê sữa đá', 8, ['Ông gọi một ly cà phê và ngồi đủ ba ván cờ.', 'Ông chỉ thua đúng một người, là vợ ông, và ông nói bà không biết chơi.', 'Ông để lại quân tướng của bộ cờ cũ: “Bộ đó thiếu một quân thì tôi có cớ mua bộ mới.”'], 'Quân tướng gỗ', 'tuong', '#A66A3A'),
  r('nhuY', 'Như Ý', 'Sinh viên năm nhất', 'traSua', 'Trà sữa trân châu', 7, ['Mỗi lần thi xong là Như Ý tới, thi tốt hay không cũng tới.', 'Bạn học ngành thú y vì hồi nhỏ từng băng bó cho một con vịt.', 'Bạn vừa được nhận thực tập. Quà cho quán là tấm ảnh con vịt năm nào, nay đã béo tròn.'], 'Ảnh con vịt béo', 'khung', '#F2C230'),
  r('bacDung', 'Bác Dũng Loa', 'Tổ trưởng dân phố', 'chauA', 'Cơm tấm sườn', 2, ['Bác nói nhỏ nhất cũng nghe được từ ngoài đường.', 'Loa phường hỏng ba tháng mà không ai biết, vì bác đọc tin tận nhà.', 'Phường có loa mới. Bác tặng quán chiếc loa cũ sơn lại, cắm hoa vào vừa khít.'], 'Loa phường cắm hoa', 'binh', '#8C949B'),
  r('sophie', 'Sophie', 'Khách trọ dài ngày', 'chauAu', 'Súp cà chua lạnh', 9, ['Sophie định ở ba ngày. Bây giờ là tháng thứ bảy.', 'Cô đang học đếm bằng tiếng Việt và luôn dừng ở số mười lăm vì “mười lăm nghe vui quá”.', 'Cô gửi lại quán bản đồ du lịch chi chít chấm đỏ, chấm to nhất là chỗ này.'], 'Bản đồ chấm đỏ', 'khung', '#4C8C8A'),
  r('tuDo', 'Tú Đồ Cổ', 'Mua bán đồ xưa', 'banhNgot', 'Bánh su kem', 4, ['Tú nhấc cái ly nào lên cũng lật xem đáy.', 'Có lần anh mua nhầm chính cái bình nhà mình bán đi mười năm trước.', 'Anh tặng quán một chiếc bình gốm nứt: “Vết nứt này là đắt nhất đấy, tôi không nói đùa.”'], 'Bình gốm nứt', 'binh', '#C98F55'),
  r('chiSen', 'Chị Sen Chợ Hoa', 'Bán hoa', 'che', 'Chè hạt sen long nhãn', 1, ['Chị tới lúc chiều muộn, tay còn thơm mùi hoa huệ.', 'Chị nhớ khách bằng loài hoa họ mua, và gọi bạn là “hoa cúc”.', 'Chị cắm tặng một bình hoa khô, dặn đừng tưới.'], 'Bình hoa khô', 'binh', '#E7C27A'),
  r('khoaBep', 'Khoa Phụ Bếp', 'Phụ bếp quán khác', 'trungDong', 'Viên đậu gà chiên', 6, ['Khoa ăn chậm, vừa ăn vừa viết gì đó lên khăn giấy.', 'Khăn giấy là công thức cậu đoán. Đoán đúng gần hết, trừ một thứ bạn không nói.', 'Khoa mở quán riêng ở quê. Cậu gửi lại xấp khăn giấy đóng thành sách.'], 'Sách khăn giấy', 'sach', '#F6E3BC'),
  r('baNgoai', 'Bà Ngoại Lành', 'Nội trợ', 'che', 'Chè trôi nước', 3, ['Bà nếm một muỗng rồi gật đầu, thế là bếp thở phào.', 'Bà nấu chè cho sáu đứa cháu, mỗi đứa thích một độ ngọt khác nhau.', 'Bà tặng chiếc muỗng gỗ dài, mòn vẹt một bên vì bà thuận tay trái.'], 'Muỗng gỗ mòn', 'hop', '#C48B55'),
  r('minhDem', 'Minh Ca Đêm', 'Bảo vệ tòa nhà', 'caPhe', 'Cà phê trứng', 0, ['Bữa sáng của Minh là lúc mọi người ăn tối.', 'Anh thuộc giờ tắt đèn của từng căn hộ, và biết ai đang ôn thi.', 'Anh tặng chiếc đèn pin cũ: “Cúp điện thì quán mình vẫn có đèn.”'], 'Đèn pin ca đêm', 'den', '#F2A922'),
  r('dienVien', 'Hạ Vy', 'Diễn viên kịch', 'chauAu', 'Khoai tây sốt cay', 5, ['Hạ Vy gọi món bằng ba giọng khác nhau, phục vụ tưởng ba người.', 'Vai lớn nhất của cô đến giờ là một cái cây, nhưng là cái cây có thoại.', 'Đêm diễn chính đầu tiên cô giữ cho quán một tấm vé hàng ghế đầu.'], 'Vé hàng ghế đầu', 'khung', '#7E3B8C'),
  r('ongTay', 'Ông Mateo', 'Nghệ nhân đàn', 'chauMy', 'Bánh phô mai nướng', 8, ['Ông gõ ngón tay xuống bàn gỗ và nói bàn này là gỗ tốt.', 'Cây đàn đầu tiên ông làm chỉ kêu được một nốt, ông vẫn giữ.', 'Ông tặng quán một cây đàn tí hon. Nó cũng chỉ kêu được một nốt.'], 'Cây đàn một nốt', 'tuong', '#A5542A'),
  r('yTa', 'Chị Hậu', 'Điều dưỡng', 'chauA', 'Cháo lòng', 3, ['Chị rửa tay hai lần trước khi ăn và một lần nữa sau khi cầm thực đơn.', 'Chị nhớ tên từng bệnh nhân, còn chìa khóa nhà thì quên hoài.', 'Chị gửi quán giữ chùm chìa khóa dự phòng, kèm một chiếc móc tự đan.'], 'Móc khóa đan tay', 'hop', '#4C8C4A'),
  r('nhomNhac', 'Bảo Trống', 'Tay trống', 'traSua', 'Trà sữa đường đen', 6, ['Bảo gõ đũa lên ly, và lạ là nghe rất hay.', 'Ban nhạc của cậu đổi tên bốn lần trong một tuần.', 'Ban nhạc chốt tên theo món cậu hay gọi ở quán. Đôi dùi trống đầu tiên cậu để lại đây.'], 'Đôi dùi trống', 'hop', '#D8B06A'),
  r('laoNong', 'Bác Năm Vườn', 'Trồng rau ngoại ô', 'trungDong', 'Cà tím nghiền', 2, ['Bác hỏi rau mua ở đâu rồi lắc đầu, lần sau xách theo một bó.', 'Bác nói chuyện với cà chua mỗi sáng và tin là chúng nghe.', 'Bác tặng chậu cây con: “Tưới ít thôi, khen nhiều vào.”'], 'Chậu cây của bác Năm', 'binh', '#6FA05A'),
  r('laptrinh', 'Quân Gõ Phím', 'Viết phần mềm', 'chauMy', 'Bánh kẹp phô mai Mexico', 4, ['Quân gọi đúng một món suốt hai tuần để “giữ nguyên các biến khác”.', 'Cậu làm bảng tính thời gian chờ món. Quán bạn đang đứng nhất.', 'Cậu in bảng xếp hạng, đóng khung, và ghi chú nhỏ: “mẫu còn ít nhưng rất ngon”.'], 'Bảng xếp hạng chờ món', 'khung', '#5C7FA3'),
  r('hoaSi', 'Cụ Vân', 'Họa sĩ', 'banhNgot', 'Bánh flan', 1, ['Cụ vẽ quán mỗi lần ghé, lần nào cũng thiếu cánh cửa.', 'Hỏi thì cụ bảo: “Vẽ cửa vào thì người trong tranh đi mất.”', 'Bức cuối cùng có cửa, và cửa đang mở. Cụ để tranh lại cho quán.'], 'Tranh quán có cửa mở', 'khung', '#C9992E'),
  r('doiGiay', 'Tuấn Marathon', 'Vận động viên phong trào', 'trungDong', 'Đậu tằm hầm', 0, ['Tuấn chạy tới quán, ăn xong đi bộ về.', 'Giải nào cậu cũng về gần chót, và lần nào cũng có người chờ ở vạch đích.', 'Lần này cậu về giữa đoàn. Huy chương cậu treo ở quán vì “đây là trạm tiếp sức”.'], 'Huy chương về giữa', 'tuong', '#F2C230'),
  r('sinhDoi', 'Chị em Mận Đào', 'Bán hàng qua mạng', 'chauAu', 'Bánh mì dẹt dầu ô liu', 7, ['Hai chị em gọi hai món khác nhau rồi đổi cho nhau giữa bữa.', 'Cả hai đều nói mình là chị.', 'Họ tặng quán bức tượng hai con chim giống hệt nhau, dưới đế ghi “chị” ở cả hai.'], 'Tượng đôi chim', 'tuong', '#E08A8A'),
  r('thuyen', 'Ông Hai Đò', 'Lái đò', 'chauA', 'Hủ tiếu Nam Vang', 8, ['Ông chở người qua sông bốn mươi năm mà không biết bơi.', 'Từ ngày có cầu, ông chở khách ngắm hoàng hôn và kể chuyện cái cầu.', 'Ông tặng chiếc đèn bão treo mũi đò: “Tối thì treo lên, có người còn đang về.”'], 'Đèn bão mũi đò', 'den', '#D9432F'),
]
// mỗi người một ngoại hình riêng, khác khách thường (0-9); số lẻ là nữ
REGULARS.forEach((x, i) => (x.look = 10 + (i % 15) * 2 + (x.look % 2)))
export const REGULAR: Record<string, Regular> = Object.fromEntries(REGULARS.map((x) => [x.id, x]))
/** Mã món đồ kỷ niệm khi đặt trong quán */
export const keepsakeId = (id: string) => `ky-${id}`
