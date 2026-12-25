/**
 * Bảng bên trên màn hình rộng: nội dung chia hai cột cho vừa một màn hình. Dài hơn nữa thì lật trang như quyển sổ, không phải kéo xuống.
 * Trình duyệt tự dàn cột (CSS columns): phần không vừa tràn sang cột kế tiếp ở bên phải, lật trang là dời ngang đúng một trang.
 */
let page = 0
let pages = 1

const body = (panel: Element) => panel.querySelector<HTMLElement>('.body')
export const inPages = (el: Element) => getComputedStyle(el).columnCount !== 'auto'
/** Số trang và bề rộng một lần lật, tính từ bề rộng thật của nội dung */
export function pageCount(scrollWidth: number, width: number, gap: number) {
  return Math.max(1, Math.ceil((scrollWidth + gap - 8) / (width + gap)))
}
const stepOf = (el: HTMLElement) => el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0)

/** Gọi sau mỗi lần vẽ lại bảng */
export function fitPages(panel: HTMLElement, pager: HTMLElement) {
  const el = body(panel)
  const on = !!el && inPages(el)
  const count = () => pageCount(el!.scrollWidth, el!.clientWidth, stepOf(el!) - el!.clientWidth)
  panel.classList.remove('tight')
  pages = on ? count() : 1
  // chưa vừa một trang: cho phép hộp dài tách sang cột bên và thu bớt khoảng trống, miễn là đỡ được trang nào
  if (pages > 1) {
    panel.classList.add('tight')
    const n = count()
    if (n < pages) pages = n
    else panel.classList.remove('tight')
  }
  page = Math.min(page, pages - 1)
  if (on) moveTo(el)
  const html = pages < 2 ? '' : `<button data-do="page" data-d="-1" ${page ? '' : 'disabled'} aria-label="Trang trước">‹</button><span aria-live="polite">Trang ${page + 1} / ${pages}</span><button data-do="page" data-d="1" ${page < pages - 1 ? '' : 'disabled'} aria-label="Trang sau">›</button>`
  if (pager.innerHTML !== html) pager.innerHTML = html
}
function moveTo(el: HTMLElement) {
  const x = Math.min(page * stepOf(el), el.scrollWidth - el.clientWidth)
  if (Math.abs(el.scrollLeft - x) > 1) el.scrollLeft = x
}
export function firstPage(panel: HTMLElement) {
  page = 0
  body(panel)?.scrollTo(0, 0)
}
/** Lật tới hoặc lui, trả về có lật được không */
export function turnPage(d: number) {
  const to = Math.max(0, Math.min(pages - 1, page + d))
  if (to === page) return false
  page = to
  return true
}
/** Mở trang có phần này */
export function showPart(panel: HTMLElement, part: Element | null) {
  const el = body(panel)
  if (!el || !part) return
  if (!inPages(el)) return part.scrollIntoView({ block: 'start' })
  goto(el, part)
}
function goto(el: HTMLElement, part: Element) {
  const x = part.getClientRects()[0]!.left - el.getBoundingClientRect().left + el.scrollLeft
  page = Math.max(0, Math.min(pages - 1, Math.floor((x + 8) / stepOf(el))))
  moveTo(el)
}
/** Cuộn chuột thì lật trang; bấm Tab tới nút ở trang khác thì mở trang đó */
export function watchPages(panel: HTMLElement, redraw: () => void) {
  let last = 0
  panel.addEventListener('wheel', (e) => {
    const el = body(panel)
    if (!el || pages < 2 || !inPages(el)) return
    e.preventDefault()
    const now = performance.now()
    // bàn di chuột bắn sự kiện liên tục, một cú vuốt chỉ lật một trang
    const fresh = now - last > 260
    last = now
    if (fresh && turnPage(Math.sign(e.deltaY || e.deltaX))) redraw()
  }, { passive: false })
  panel.addEventListener('focusin', (e) => {
    const el = body(panel)
    if (!el || !inPages(el) || !el.contains(e.target as Node)) return
    const was = page
    goto(el, e.target as Element)
    if (was !== page) redraw()
  })
}
