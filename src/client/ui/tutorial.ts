import type { ClientView } from '../../shared/view.ts'
import { S, type PanelId } from '../state.ts'

interface Step {
  title: string
  text: string
  nav?: PanelId
  /** tự sang bước sau khi điều kiện đúng */
  done?: (v: ClientView) => boolean
}
/** Hướng dẫn ngắn cho người mới, bỏ qua được bất cứ lúc nào */
export const TUTORIAL: Step[] = [
  { title: 'Chào ông bà chủ!', text: 'Đây là quán đầu tiên của bạn. Khách tự đến, nhân viên tự nấu, bưng, dọn và thu tiền. Bạn chỉ việc ra quyết định.' },
  { title: 'Tuyển thêm người', text: 'Phục vụ đang phải kiêm dọn bàn và thu ngân nên chậm. Mở Nhân sự, sang Chợ việc và mời một người Dọn bàn.', nav: 'nhansu', done: (v) => v.me.staff.length > 2 || v.market.some((m) => m.myOffer !== null) },
  { title: 'Xem thực đơn', text: 'Mở Thực đơn để đổi giá. Giá cao thì lãi nhiều hơn mỗi món nhưng khách ít đến và khó hài lòng.', nav: 'thucdon', done: () => S.panel === 'thucdon' },
  { title: 'Nâng cấp quán', text: 'Mở Nhà hàng và nâng cấp bàn ghế hoặc bếp. Khi quán đang mở cửa, việc này được ghi vào kế hoạch và làm lúc đóng cửa.', nav: 'quan', done: (v) => v.me.plans.length > 0 || v.branches.some((b) => b.equip.kitchen + b.equip.tables + b.equip.decor > 3) },
  { title: 'Nhìn ra thành phố', text: 'Mở Bản đồ. Lô viền xanh lá là lô bạn mua được. Càng gần trung tâm thì càng đắt và càng đông khách.', nav: 'bando', done: () => S.panel === 'bando' },
  { title: 'Đọc báo cáo', text: 'Khi đóng cửa, sổ thu chi cho biết lãi lỗ và điểm nghẽn. Sửa đúng điểm nghẽn là cách lớn nhanh nhất. Chúc bạn đông khách!', nav: 'baocao' },
]
export function coach(v: ClientView): string {
  const t = TUTORIAL[S.tut]
  if (!t) return ''
  if (t.done?.(v)) {
    S.tut++
    return coach(v)
  }
  const last = S.tut === TUTORIAL.length - 1
  return `<div class="coach"><div class="row sp"><h3>${t.title}</h3><span class="small soft">${S.tut + 1}/${TUTORIAL.length}</span></div><p style="margin:6px 0 10px">${t.text}</p><div class="row"><button class="good grow" data-do="tutnext">${last ? 'Bắt đầu thôi' : 'Tiếp'}</button>${last ? '' : '<button data-do="tutskip">Bỏ qua</button>'}</div></div>`
}
