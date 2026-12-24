export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Cập nhật cây DOM theo HTML mới mà không phá ô đang nhập, thanh cuộn hay nút đang bấm. */
export function morph(el: Element, html: string) {
  const t = document.createElement('template')
  t.innerHTML = html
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
      if (o.isEqualNode(n)) return
      const keep = o === document.activeElement && (o instanceof HTMLInputElement || o instanceof HTMLSelectElement)
      for (const at of [...o.attributes]) if (!n.hasAttribute(at.name)) o.removeAttribute(at.name)
      for (const at of [...n.attributes]) if (o.getAttribute(at.name) !== at.value) {
        if (keep && at.name === 'value') continue
        o.setAttribute(at.name, at.value)
        if (at.name === 'value' && o instanceof HTMLInputElement) o.value = at.value
      }
      if (o instanceof HTMLInputElement && o.type === 'checkbox') o.checked = n.hasAttribute('checked')
      if (!keep) sync(o, n)
    }
  })
  for (let i = news.length; i < olds.length; i++) olds[i]!.remove()
}

export const pips = (n: number, max: number) => `<span class="pips" role="img" aria-label="Cấp ${n} trên ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</span>`
export const bar = (v: number) => `<div class="bar"><i class="${v < 0.35 ? 'low' : v < 0.6 ? 'mid' : ''}" style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></div>`
export const stars = (n: number) => `<span class="stars" role="img" aria-label="${n} sao">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`
