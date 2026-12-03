import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUTPUT = new URL('../src/pages/stats/patch-hidden-skills.json', import.meta.url)

// 자버프는 "기본/전직 계열 스킬 공격력 증가율"처럼 스킬 공격력을 올리는 줄로 알아본다.
const SELF_BUFF_LINE = /스킬 공격력 증가/

// "베기 공격력 : {value1}%"처럼 증감이 아닌 공격력 줄이 있으면 공격 스킬이다.
const ATTACK_LINE = /공격력/
const NOT_ATTACK_LINE = /증가|감소|비율|변환/

const directories = process.argv.slice(2)

if (directories.length === 0) {
  console.error(
    '사용법: node scripts/generate-patch-hidden-skills.mjs <패치 전 Neople 스킬 상세 폴더> <패치 후 폴더>'
  )
  process.exit(1)
}

function isAttack(optionDesc) {
  const lines = optionDesc.split('\n')

  if (lines.some((line) => SELF_BUFF_LINE.test(line))) {
    return false
  }

  return lines.some((line) => ATTACK_LINE.test(line) && !NOT_ATTACK_LINE.test(line))
}

function isHidden(skill) {
  if (skill.type === 'passive') {
    return true
  }

  const optionDesc = skill.levelInfo?.optionDesc

  return typeof optionDesc !== 'string' || !isAttack(optionDesc)
}

const JOB_ID = /^[0-9a-f]{32}$/

function skillFilesOf(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && JOB_ID.test(entry.name))
    .flatMap((jobEntry) =>
      readdirSync(join(directory, jobEntry.name))
        .filter((name) => name.endsWith('.json'))
        .map((name) => join(directory, jobEntry.name, name))
    )
}

// 폴더는 오래된 것부터 받고, 같은 스킬은 뒤 폴더의 판정을 따른다. 패치로 공격 스킬이 된 자버프를 숨기지 않기 위해서다.
const hiddenByJob = new Map()

for (const path of directories.flatMap(skillFilesOf)) {
  const skill = JSON.parse(readFileSync(path, 'utf8'))
  const hiddenByName = hiddenByJob.get(skill.jobId) ?? new Map()
  hiddenByName.set(skill.name, isHidden(skill))
  hiddenByJob.set(skill.jobId, hiddenByName)
}

function hiddenNamesOf(hiddenByName) {
  return [...hiddenByName]
    .filter(([, hidden]) => hidden)
    .map(([name]) => name)
    .toSorted((left, right) => left.localeCompare(right))
}

const output = Object.fromEntries(
  [...hiddenByJob]
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([jobId, hiddenByName]) => [jobId, hiddenNamesOf(hiddenByName)])
)

writeFileSync(OUTPUT, `${JSON.stringify(output, null, 2)}\n`)
