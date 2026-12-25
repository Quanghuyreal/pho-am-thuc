// Dựng bản web rồi đăng lên nhánh gh-pages của GitHub: npm run deploy:web
// Dùng chỉ mục git tạm nên không đụng tới tệp hay nhánh đang làm việc
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'web', 'dist')
const remote = process.argv[2] ?? 'origin'
const { build } = await import('vite')
await build({ configFile: join(root, 'web', 'vite.config.ts'), logLevel: 'warn' })
// không cho GitHub xử lý lại các tệp
writeFileSync(join(dist, '.nojekyll'), '')

const tmp = mkdtempSync(join(tmpdir(), 'dang-web-'))
const env = { ...process.env, GIT_INDEX_FILE: join(tmp, 'index') }
const git = (...a) => execFileSync('git', ['-c', 'core.autocrlf=false', ...a], { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
try {
  git('--work-tree', dist, 'add', '-A', '-f', '.')
  const tree = git('write-tree')
  const old = git('ls-remote', remote, 'refs/heads/gh-pages').split('\t')[0]
  if (old) git('fetch', '-q', remote, 'refs/heads/gh-pages')
  if (old && git('rev-parse', `${old}^{tree}`) === tree) console.log('Bản web trên GitHub đã là bản mới nhất.')
  else {
    const commit = git('commit-tree', tree, ...(old ? ['-p', old] : []), '-m', `Bản web từ ${git('rev-parse', '--short', 'HEAD')}`)
    git('push', remote, `${commit}:refs/heads/gh-pages`)
    console.log('Đã đăng bản web lên nhánh gh-pages. GitHub cần chừng một, hai phút để cập nhật.')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
