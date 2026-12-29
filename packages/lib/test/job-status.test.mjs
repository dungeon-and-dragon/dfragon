import assert from 'node:assert/strict'
import test from 'node:test'
import { jobStatusOf } from '@dfragon/lib/job-status'
import { RANKING_JOBS } from '@dfragon/lib/ranking-jobs'

const jobs = RANKING_JOBS.flatMap((job) =>
  job.grows
    .filter((grow) => grow.role !== 'dealer')
    .map((grow) => {
      const key = [job.jobId, grow.jobGrowId]
      const name = `${job.name} ${grow.name}`
      const profile = jobStatusOf(job.jobId, grow.jobGrowId)

      return { key, name, profile }
    })
)

test('71개 전직은 직업과 전직 ID 조합이 유일하고 공격, 크리티컬, 주 스탯을 모두 판정한다', () => {
  assert.equal(jobs.length, 71)
  const keys = jobs.map(({ key }) => key.join('/'))
  assert.equal(new Set(keys).size, 71)
  const fixed = []
  const magical = []

  for (const { profile, name } of jobs) {
    assert.ok(profile, name)

    if (profile.attackType.includes('independent')) {
      assert.deepEqual(profile.attackType, ['independent'], name)
      fixed.push(name)
    } else {
      assert.deepEqual(profile.attackType, profile.critType, name)
    }

    if (profile.critType.length === 1 && profile.critType[0] === 'magical') {
      magical.push(name)
    } else if (profile.critType.length !== 2) {
      assert.deepEqual(profile.critType, ['physical'], name)
    }

    if (profile.role === 'dealer') {
      assert.deepEqual(
        profile.mainStat,
        profile.critType.map((type) => (type === 'physical' ? '힘' : '지능')),
        name
      )
    }
  }

  assert.deepEqual(fixed, [
    '귀검사(남) 버서커',
    '귀검사(남) 아수라',
    '귀검사(여) 블레이드',
    '격투가(여) 그래플러',
    '거너(여) 스핏파이어',
    '거너(여) 패러메딕',
    '마법사(남) 디멘션워커',
    '마법사(여) 마도학자',
    '마법사(여) 인챈트리스',
    '프리스트(남) 크루세이더',
    '프리스트(여) 크루세이더',
    '나이트 카오스',
    '나이트 드래곤나이트',
    '아처 뮤즈',
    '아처 키메라',
    '크리에이터 크리에이터'
  ])
  assert.deepEqual(magical, [
    '귀검사(남) 소울브링어',
    '귀검사(남) 아수라',
    '귀검사(여) 다크템플러',
    '격투가(남) 넨마스터',
    '격투가(여) 넨마스터',
    '거너(남) 메카닉',
    '거너(여) 메카닉',
    '마법사(남) 엘레멘탈 바머',
    '마법사(남) 빙결사',
    '마법사(남) 디멘션워커',
    '마법사(여) 엘레멘탈마스터',
    '마법사(여) 소환사',
    '마법사(여) 마도학자',
    '마법사(여) 인챈트리스',
    '프리스트(남) 크루세이더',
    '프리스트(남) 어벤저',
    '프리스트(여) 크루세이더',
    '프리스트(여) 무녀',
    '프리스트(여) 미스트리스',
    '도적 사령술사',
    '도적 쿠노이치',
    '나이트 카오스',
    '마창사 드래고니안 랜서',
    '마창사 다크 랜서',
    '총검사 스페셜리스트',
    '아처 뮤즈',
    '아처 비질란테',
    '크리에이터 크리에이터'
  ])
})

test('컨버전 7전직은 양쪽 크리티컬을 쓰고 여성 스핏파이어만 독립 공격을 쓴다', () => {
  const conversions = jobs.filter(({ profile }) => profile.critType.length === 2)
  assert.deepEqual(
    conversions.map(({ name }) => name),
    [
      '격투가(남) 스트리트파이터',
      '격투가(여) 스트리트파이터',
      '거너(남) 스핏파이어',
      '거너(여) 스핏파이어',
      '마법사(여) 배틀메이지',
      '프리스트(남) 퇴마사',
      '다크나이트 다크나이트'
    ]
  )

  for (const { name, profile } of conversions) {
    assert.deepEqual(profile.critType, ['physical', 'magical'], name)
    assert.deepEqual(
      profile.attackType,
      name === '거너(여) 스핏파이어' ? ['independent'] : ['physical', 'magical'],
      name
    )
  }
})

test('버퍼 5전직의 주 스탯과 남성 크루세이더 딜러의 마법 고정 데미지를 구분한다', () => {
  const buffers = jobs.filter(({ profile }) => profile.role === 'buffer')
  assert.deepEqual(
    buffers.map(({ name, profile }) => [name, profile.mainStat]),
    [
      ['거너(여) 패러메딕', ['정신력']],
      ['마법사(여) 인챈트리스', ['지능']],
      ['프리스트(남) 크루세이더', ['체력', '정신력']],
      ['프리스트(여) 크루세이더', ['지능']],
      ['아처 뮤즈', ['정신력']]
    ]
  )
  const { key, profile } = buffers.find(({ name }) => name === '프리스트(남) 크루세이더')
  assert.deepEqual(jobStatusOf(...key, 'buffer'), profile)
  assert.deepEqual(jobStatusOf(...key, 'dealer'), {
    role: 'dealer',
    mainStat: ['지능'],
    attackType: ['independent'],
    critType: ['magical']
  })
})

test('미전직과 알 수 없는 조합은 필터를 적용하지 않도록 null을 반환한다', () => {
  const [jobId, jobGrowId] = jobs[0].key
  assert.equal(jobStatusOf(jobId, '00000000000000000000000000000000'), null)
  assert.equal(jobStatusOf('', jobGrowId), null)
  assert.equal(jobStatusOf(jobId, '0a49d9c8b5e1358efff324e5cb11d41e'), null)
})
