// Chạy server game và Vite cùng lúc khi phát triển
import { spawn } from 'node:child_process'
import { createServer } from 'vite'

const srv = spawn(process.execPath, ['--watch', '--watch-preserve-output', 'src/server/index.ts'], { stdio: 'inherit', env: { ...process.env, PORT: process.env.GAME_PORT ?? '3000', DEV: '1' } })
const stop = () => {
  srv.kill()
  process.exit()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
const vite = await createServer()
await vite.listen()
vite.printUrls()
