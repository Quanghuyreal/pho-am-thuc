import { DISH } from '../../shared/data/dishes.ts'
import { FEATURE_INFO } from '../../shared/rules/unlock.ts'
import type { Feature } from '../../shared/types.ts'
import type { ClientView } from '../../shared/view.ts'
import { S, type PanelId } from '../state.ts'

interface Step {
  title: string
  text: string
  nav?: PanelId
  /** tự sang bước sau khi điều kiện đúng */
  done?: (v: ClientView) => boolean
}
/** Hướng dẫn ngắn cho người mới, bỏ qua được bất cứ lúc nào. Các phần mở sau được giới thiệu riêng lúc vừa mở. */
export const TUTORIAL: Step[] = [
  { title: 'Chào ông bà chủ!', text: 'Khách đầu tiên đang vào quán. Nhân viên tự ghi món, nấu, bưng và thu tiền, bạn chỉ việc ra quyết định. Thẻ Mục tiêu ở góc trên bên trái luôn chỉ việc nên làm tiếp.' },
  { title: 'Tuyển thêm người', text: 'Phục vụ đang phải kiêm dọn bàn và thu ngân nên chậm. Mở Nhân sự, sang Chợ việc và mời một người Dọn bàn. Mấy ngày đầu bạn chưa phải trả lương.', nav: 'nhansu', done: (v) => v.me.staff.length > 2 || v.market.some((m) => m.myOffer !== null) },
  { title: 'Học món mới', text: 'Quán mới có vài món cơ bản. Mở Thực đơn, sang Học món để mua thêm món của hướng ẩm thực mình chọn. Lên cấp thì bán được nhiều món hơn.', nav: 'thucdon', done: (v) => v.me.owned.some((id) => DISH[id]!.learn > 0) },
  { title: 'Đọc báo cáo', text: 'Khi đóng cửa, sổ thu chi cho biết lãi lỗ và điểm nghẽn. Sửa đúng điểm nghẽn là cách lớn nhanh nhất. Phục vụ khách thì nhà hàng lên cấp và mở thêm nhiều phần mới.', nav: 'baocao' },
]
export function coach(v: ClientView): string {
  const f = S.unlocks[0]
  if (f) return unlockCard(f)
  const t = TUTORIAL[S.tut]
  if (!t) return ''
  if (t.done?.(v)) {
    S.tut++
    return coach(v)
  }
  const last = S.tut === TUTORIAL.length - 1
  return `<div class="coach"><div class="row sp"><h3>${t.title}</h3><span class="small soft">${S.tut + 1}/${TUTORIAL.length}</span></div><p style="margin:6px 0 10px">${t.text}</p><div class="row"><button class="good grow" data-do="tutnext">${last ? 'Bắt đầu thôi' : 'Tiếp'}</button>${last ? '' : '<button data-do="tutskip">Bỏ qua</button>'}</div></div>`
}

const TIPS: Record<Feature, { nav: PanelId; tip: string }> = {
  cuaHang: { nav: 'cuahang', tip: 'Bàn bán theo bộ, có sẵn ghế. Mỗi đầu bếp cần một bếp. Mua xong đồ tự vào chỗ, muốn kéo lại thì bấm Sắp xếp.' },
  banDo: { nav: 'bando', tip: 'Lô viền xanh lá là lô bạn mua được. Mua khi đóng cửa, hoặc lên kế hoạch từ lúc đang mở cửa.' },
  nangSao: { nav: 'nhansu', tip: 'Lên sao luôn thành công. Đủ 5 sao thì đập thẻ để lên bậc, trượt chỉ mất xu.' },
  moRong: { nav: 'bando', tip: 'Muốn mở quán thứ hai thì mua một lô kề bên rồi chọn loại quán. Thiếu vốn thì ghé Ngân hàng.' },
  tiepThi: { nav: 'nhansu', tip: 'Người tiếp thị không chiếm chỗ của quán. Tuyển ở Chợ việc, rồi vào Nhà hàng, mục Tiếp thị để chọn chương trình và ngày chạy.' },
  khuDacBiet: { nav: 'bando', tip: 'Lịch đấu giá nằm trong bảng Bản đồ. Quán của nhà đầu tư nhỏ kề đất bạn thì hỏi mua được, giữ nguyên quán và nhân viên.' },
  thauTom: { nav: 'bando', tip: 'Từ giờ đối thủ cũng thâu tóm được đất của bạn. Trả phí giữ đất thì giữ lại được, còn lô khởi đầu luôn an toàn.' },
}
function unlockCard(f: Feature) {
  const more = S.unlocks.length - 1
  return `<div class="coach new"><div class="row sp"><span class="tag hot">Vừa mở</span>${more ? `<span class="small soft">còn ${more} phần nữa</span>` : ''}</div><h3 style="margin-top:6px">${FEATURE_INFO[f].name}</h3><p style="margin:6px 0 10px">${FEATURE_INFO[f].desc} ${TIPS[f].tip}</p><div class="row"><button class="good grow" data-do="unlockgo" data-k="${TIPS[f].nav}">Xem ngay</button><button data-do="unlockskip">Để sau</button></div></div>`
}
