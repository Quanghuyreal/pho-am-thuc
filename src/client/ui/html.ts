export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const last = new WeakMap<Element, string>()
let strict = false
/** Cập nhật cây DOM theo HTML mới mà không phá ô đang nhập, thanh cuộn hay nút đang bấm.
 *  `force`: so lại từng ô, dùng sau khi người chơi vừa đổi ô chọn mà yêu cầu có thể bị từ chối. */
export function morph(el: Element, html: string, force = false) {
  // giao diện vẽ lại 5 lần mỗi giây; không đổi thì khỏi làm gì
  if (!force && last.get(el) === html) return
  last.set(el, html)
  const t = document.createElement('template')
  t.innerHTML = html
  strict = force
  sync(el, t.content)
}
function sync(a: Element, b: Element | DocumentFragment) {
  const olds = [...a.childNodes]
  const news = [...b.childNodes]
  news.forEach((n, i) => {
    const o = olds[i]
    if (!o) a.appendChild(n)
    else if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o as Element).id !== (n as Element).id) a.replaceChild(n, o)
    else if (o.nodeType === 3) {
      if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue
    } else if (o instanceof Element && n instanceof Element) {
      if (!strict && o.isEqualNode(n)) return
      const keep = o === document.activeElement && (o instanceof HTMLInputElement || o instanceof HTMLSelectElement)
      // mục gập đang mở là do người chơi bấm, vẽ lại không được tự đóng
      for (const at of [...o.attributes]) if (!n.hasAttribute(at.name) && !(at.name === 'open' && o.nodeName === 'DETAILS')) o.removeAttribute(at.name)
      for (const at of [...n.attributes]) if (o.getAttribute(at.name) !== at.value) {
        if (keep && at.name === 'value') continue
        o.setAttribute(at.name, at.value)
        if (at.name === 'value' && o instanceof HTMLInputElement) o.value = at.value
      }
      if (o instanceof HTMLInputElement && o.type === 'checkbox') o.checked = n.hasAttribute('checked')
      if (o instanceof HTMLOptionElement) o.selected = n.hasAttribute('selected')
      if (!keep) sync(o, n)
    }
  })
  for (let i = news.length; i < olds.length; i++) olds[i]!.remove()
}

/** Hình SVG dài được đổi thành đường dẫn ngắn và nhớ lại, để danh sách hàng trăm hình vẫn nhẹ */
const pics = new Map<string, string>()
export function pic(key: string, gen: () => string, w: number, h = w, alt = '') {
  let u = pics.get(key)
  if (!u) pics.set(key, (u = URL.createObjectURL(new Blob([gen()], { type: 'image/svg+xml' }))))
  return `<img src="${u}" width="${w}" height="${h}" alt="${alt}" draggable="false"/>`
}
export const bar = (v: number) => `<div class="bar"><i class="${v < 0.35 ? 'low' : v < 0.6 ? 'mid' : ''}" style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></div>`
export const stars = (n: number) => `<span class="stars" role="img" aria-label="${n} sao">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`
