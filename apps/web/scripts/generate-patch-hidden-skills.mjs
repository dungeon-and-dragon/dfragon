import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUTPUT = new URL('../src/pages/stats/patch-hidden-skills.json', import.meta.url)

// 자버프는 "기본/전직 계열 스킬 공격력 증가율"처럼 스킬 공격력을 올리는 줄로 알아본다.
const SELF_BUFF_LINE = /스킬 공격력 증가/

// "베기 공격력 : {value1}%"처럼 증감이 아닌 공격력 줄이 있으면 공격 스킬이다.
const ATTACK_LINE = /공격력/
const NOT_ATTACK_LINE = /증가|감소|비율|변환/

// 오토 가드, 크라우치처럼 공격이 딸린 보조 스킬을 빼 달라는 저장소 소유자 요청(2026-12-03)을 최대 레벨로 가른다.
// 주력 공격기는 최대 레벨이 50 이상이라, 각성기보다 일찍 배우면서 최대 레벨이 그보다 낮은 액티브를 뺀다.
const MAIN_ATTACK_MAX_LEVEL = 50
const AWAKENING_REQUIRED_LEVEL = 50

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

function isSupport(skill) {
  return skill.maxLevel < MAIN_ATTACK_MAX_LEVEL && skill.requiredLevel < AWAKENING_REQUIRED_LEVEL
}

// 크리에이터의 공격 스킬은 게이지를 쓰는데 Neople이 패시브로 준다. 게이지를 쓰는 패시브만 액티브처럼 공격력 줄로 가른다.
const GAUGE_LINE = /게이지 소모량/

function isHidden(skill) {
  const optionDesc = skill.levelInfo?.optionDesc

  if (typeof optionDesc !== 'string') {
    return true
  }

  if (skill.type === 'passive' && !GAUGE_LINE.test(optionDesc)) {
    return true
  }

  return isSupport(skill) || !isAttack(optionDesc)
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
