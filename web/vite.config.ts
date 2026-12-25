import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

/** Thay đúng một đoạn; mã gốc đổi khác thì báo lỗi khi đóng gói chứ không âm thầm bỏ qua */
function swap(code: string, from: string, to: string, file: string) {
  if (code.split(from).length !== 2) throw new Error(`Bản web: không tìm thấy đoạn cần thay trong ${file}: ${from}`)
  return code.replace(from, () => to)
}
const cleanFonts = (css: string) => css.replace(/@font-face\s*{[^}]*devanagari[^}]*}/g, '').replace(/,\s*url\([^)]*\.woff\)\s*format\(["']?woff["']?\)/g, '')
const solo: Plugin = {
  name: 'ban-web-choi-voi-may',
  enforce: 'pre',
  resolveId(id, from) {
    if (id === './net.ts' && from?.replaceAll('\\', '/').endsWith('/src/client/main.ts')) return here('./net.ts')
  },
  transform(code, id) {
    const f = id.replaceAll('\\', '/').split('?')[0]!
    if (f.endsWith('/src/client/ui/home.ts')) {
      // chơi với bạn cần máy chủ, bản web chưa có
      let c = swap(code, `['ban', 'Chơi với bạn'], `, '', f)
      c = swap(c, 'Đang kết nối với máy chủ...', 'Đang chuẩn bị ván chơi...', f)
      return swap(c, 'Ván chơi tự lưu sau mỗi ngày trong game.', 'Ván chơi tự lưu trong trình duyệt này.', f)
    }
    if (f.endsWith('/src/client/state.ts')) return swap(code, `if (S.form.code) S.homeTab = 'ban'`, '', f)
  },
  // phông chữ dự phòng đời cũ và chữ Ấn Độ không bao giờ được tải: khỏi đăng cho nhẹ
  generateBundle(_, bundle) {
    for (const [name, f] of Object.entries(bundle)) {
      if (/\.woff$|devanagari.*\.woff2$/.test(name)) delete bundle[name]
      else if (f.type === 'asset' && name.endsWith('.css')) f.source = cleanFonts(String(f.source))
    }
  },
}

/** Đóng gói: npx vite build -c web/vite.config.ts  (kết quả ở web/dist) */
export default defineConfig({
  root: here('.'),
  base: './',
  plugins: [solo],
  worker: { format: 'es' },
  server: { port: 5180 },
  preview: { port: 5181 },
  build: { outDir: here('./dist'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0, modulePreload: false },
})
