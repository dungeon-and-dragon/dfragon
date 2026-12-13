import { appendFileSync } from 'node:fs'

// 가짜 pnpm으로 실행할 때 verify가 workspace를 고르는 --filter 인자는 건너뛴다.
const args = process.argv.slice(2)
const [trace, name, outcome = '0'] = args[0] === '--filter' ? args.slice(2) : args

appendFileSync(trace, `${name}\n`)

if (outcome === 'SIGTERM') {
  process.kill(process.pid, outcome)
} else {
  process.exitCode = Number(outcome)
}
