import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUTPUT = new URL('../src/pages/stats/patch-hidden-skills.json', import.meta.url)

// 자버프는 "기본/전직 계열 스킬 공격력 증가율"처럼 스킬 공격력을 올리는 줄로 알아본다.
const SELF_BUFF_LINE = /스킬 공격력 증가/

// "베기 공격력 : {value1}%"처럼 증감이 아닌 공격력 줄이 있으면 공격 스킬이다.
const ATTACK_LINE = /공격력/
const NOT_ATTACK_LINE = /증가|감소|비율|변환/

// Neople 스킬 상세에 없어 판정할 수 없는 패시브다. 2026-12-03 통계에서 상세에 없는 스킬은 이 다섯뿐이었다.
const PASSIVES_WITHOUT_DETAIL = {
  '17e417b31686389eebff6d754c3401ea': ['광검 사용 가능'],
  a7a059ebe9e6054c0644b40ef316d6e9: ['경갑 마스터리'],
  afdf3b989339de478e85b614d274d1ef: ['가죽 갑옷 마스터리'],
  b522a95d819a5559b775deb9a490e49a: ['빗자루 다루기'],
  ca0f0e0e9e1d55b5f9955b03d9dd213c: ['자동 장전']
}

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

  return !isAttack(optionDesc)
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
const hiddenByJob = new Map(
  Object.entries(PASSIVES_WITHOUT_DETAIL).map(([jobId, names]) => [
    jobId,
    new Map(names.map((name) => [name, true]))
  ])
)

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
