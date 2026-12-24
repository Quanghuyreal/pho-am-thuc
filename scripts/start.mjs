// Chạy trò chơi bằng một lệnh: tự cài thư viện, tự đóng gói giao diện khi cần, rồi mở máy chủ
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)
// npm nằm cạnh node, kể cả khi PATH chưa được cập nhật sau lúc cài
process.env.PATH = dirname(process.execPath) + delimiter + (process.env.PATH ?? '')
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`Cần Node.js 22.18 trở lên, máy đang có ${process.versions.node}. Tải bản mới ở https://nodejs.org`)
  process.exit(1)
}
if (!existsSync('node_modules/vite') || !existsSync('node_modules/socket.io')) {
  console.log('Lần đầu chạy: đang cài thư viện...')
  // Windows chỉ chạy được npm.cmd qua shell; chuỗi lệnh cố định nên an toàn
  const r = spawnSync('npm install --no-audit --no-fund', { stdio: 'inherit', shell: true })
  if (r.status !== 0) {
    console.error('Cài thư viện không thành công. Hãy kiểm tra mạng rồi chạy lại.')
    process.exit(1)
  }
}
const newest = (p) => {
  const s = statSync(p)
  return s.isDirectory() ? Math.max(0, ...readdirSync(p).map((f) => newest(join(p, f)))) : s.mtimeMs
}
const source = Math.max(...['src/client', 'src/shared', 'index.html', 'vite.config.ts', 'package.json'].map(newest))
if (!existsSync('dist/index.html') || statSync('dist/index.html').mtimeMs < source) {
  console.log('Đang đóng gói giao diện...')
  const { build } = await import('vite')
  await build({ logLevel: 'warn' })
}
await import(pathToFileURL(join(root, 'src/server/index.ts')).href)
// tệp bấm đúp dùng --mo để tự mở trình duyệt
if (process.argv.includes('--mo') && process.platform === 'win32') setTimeout(() => spawn('cmd', ['/c', 'start', '', `http://localhost:${process.env.PORT ?? 3000}`], { detached: true }), 800)
