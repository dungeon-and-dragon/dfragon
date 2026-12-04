// 모험가 명성 표와 공식이다. 게임 데이터(2026-12-03 패치 뒤)에서 옮겼고, 운영 DB의 장비 변경 앞뒤 명성 차이로 대조했다.

/** Neople 상태, 세트 효과 응답에서 모험가 명성을 담는 항목 이름이다. */
export const FAME_STATUS = '모험가 명성'

export const ITEM_RARITIES = [
  '커먼',
  '언커먼',
  '레어',
  '유니크',
  '에픽',
  '크로니클',
  '레전더리',
  '신화',
  '태초'
] as const

export type UpgradeKind = 'normal' | 'amplify'

type FameStep = readonly [threshold: number, fame: number]

const f = Math.fround

// 게임은 명성을 float32로 계산하므로 같은 자리에서 반올림한다.
const RARITY_FACTOR = [0.5, 0.55, 0.6, 0.65, 1.0, 0.65, 0.72, 1.25, 1.25].map(f)
const LEVEL_120 = 120
const LEVEL_115 = 115
const LEVEL_105 = 105
const LEVEL_106 = 106

function ceil32(x: number): number {
  const truncated = Math.trunc(x)

  if (f(truncated) !== x && x >= 0) {
    return truncated + 1
  }

  return truncated
}

function floor32(x: number): number {
  const truncated = Math.trunc(x)

  if (f(truncated) !== x && x < 0) {
    return truncated - 1
  }

  return truncated
}

function powf(base: number, exponent: number): number {
  return f(f(base) ** f(exponent))
}

function stepFactor(step: number): number {
  if (step <= 7) {
    return f(0.2)
  }

  if (step <= 9) {
    return f(0.3)
  }

  if (step === 10) {
    return f(0.38)
  }

  if (step === 11) {
    return f(0.68)
  }

  return f(1.0)
}

// 106~110레벨은 5레벨 구간을 한 칸 앞으로 당겨 센다.
function adjustedLevel(level: number): number {
  if (level < LEVEL_106 || level >= LEVEL_106 + 5) {
    return level
  }

  const offset = level - LEVEL_105
  const quotient = Math.max(Math.trunc(offset / 5), 0)
  const steps = offset % 5 < 1 ? quotient : quotient + 1

  return level - 5 * steps
}

/** 강화(normal)나 증폭(amplify) 단계까지의 누적 명성이다. */
export function upgradeFame(
  level: number,
  rarity: number,
  isWeapon: boolean,
  kind: UpgradeKind,
  step: number
): number {
  const rarityFactor = RARITY_FACTOR[rarity]

  if (rarityFactor === undefined || step < 1) {
    return 0
  }

  const stepScale = stepFactor(step)
  const kindScale = kind === 'normal' ? f(0.9) : f(1.0)
  const slotScale = isWeapon ? f(1.06) : f(0.34)

  if (level >= LEVEL_120) {
    const base = ceil32(f(rarityFactor * f(714.0)))
    const scaled = f(
      f(f(f(f(f(base) * f(step)) * stepScale) * f(0.083333336)) * kindScale) * slotScale
    )

    return floor32(f(f(ceil32(scaled)) * powf(1.01, 2 * level - 220)))
  }

  if (level >= LEVEL_115) {
    const perStep = isWeapon ? f(74.41667) : f(59.5)
    const scaled = ceil32(f(f(f(f(f(step) * perStep) * stepScale) * kindScale) * slotScale))

    return floor32(f(f(scaled) * powf(1.01, level - LEVEL_105)))
  }

  const band = Math.trunc(adjustedLevel(level) / 5) + 1
  const levelBase = ceil32(f(powf(0.65, f(21.0) - f(band)) * f(464.0)))
  const base = ceil32(f(f(levelBase) * rarityFactor))

  return ceil32(
    f(f(f(f(f(f(base) * f(step)) * stepScale) * f(0.083333336)) * kindScale) * slotScale)
  )
}

// 재련 단계를 강화 단계로 바꾸는 표다.
const REFINE_TO_UPGRADE_STEP_115: readonly number[] = [0, 2, 3, 5, 7, 8, 10, 11, 13]
const REFINE_TO_UPGRADE_STEP: readonly number[] = [0, 2, 4, 7, 8, 10, 11, 12, 13]

export function refineUpgradeStep(level: number, refine: number): number {
  const steps = level >= LEVEL_115 ? REFINE_TO_UPGRADE_STEP_115 : REFINE_TO_UPGRADE_STEP
  const step = steps[Math.min(refine, steps.length - 1)]

  if (step === undefined) {
    return 0
  }

  return step
}

// 무기 조율 명성은 무기가 속한 장비 그룹의 조율 단계별 누적값이다. 115레벨 레어 "백에 하나 나온다는", 유니크 "유일무이한" 무기가 한
// 그룹이고, 에픽 무기, 레전더리 "전설 속의 전승"과 이름 있는 무기, 태초 "태초의 별"과 이름 있는 무기가 다른 그룹이다. 그룹에 들지
// 않는 무기(검은 질병의 태초 무기, 그 밖의 레전더리 무기)는 0이다. 태초 무기는 관측 109쌍이 모두 맞고, 나머지는 게임 데이터로만 정했다.
const LOW_TUNE_FAME: readonly number[] = [0, 300, 700, 1000]
const HIGH_TUNE_FAME: readonly number[] = [0, 500, 1000, 1500]
const LOW_TUNE_PREFIXES: readonly string[] = ['백에 하나 나온다는 ', '유일무이한 ']
const HIGH_TUNE_PREFIXES: readonly string[] = ['전설 속의 전승 - ', '태초의 별 - ']
const EPIC_RARITY = 4
const TUNE_WEAPON_LEVEL = 115

const HIGH_TUNE_NAMES: ReadonlySet<string> = new Set([
  'Brutal-Saw',
  'Burst-Saw',
  '眞 : 흑룡언월도',
  '나스카 : 영혼의 속삭임',
  '나스카 : 영혼의 심판',
  '넨 스텔라',
  '넨 아스트론',
  '노블레스 오브 레인저',
  '대룡검 발뭉',
  '대지파괴자',
  '더체스 벳즈',
  '레디언트 윙, 이카루스',
  '레인저의 길',
  '로드 오브 테러',
  '로드 오브 호러',
  '리리스, 디 이블',
  '리리스의 슬픔',
  '리턴드 스나이퍼 오브 블랙 로즈',
  '리턴드 스나이퍼 오브 파이어',
  '마나 서플라이',
  '만월 : 월광야천도',
  '멸룡검 발뭉',
  '멸망의 근원',
  '무영흑단살',
  '무영흑적살',
  '무형검 - 고수',
  '무형검 - 생사경',
  '미스트 트래블러',
  '미스트 파이오니어',
  '미완성 코스믹 건틀릿',
  '미완성 플래닛 건틀릿',
  '범작 금인도',
  '봉인된 지식',
  '샤이닝 인페르노',
  '성장군 : 유성계',
  '성장군 : 유성광',
  '소울 스토커',
  '소울 프레데터',
  '시크릿 솔로',
  '시크릿 콘서트',
  '악도의 수레바퀴',
  '앱솔루트 제로',
  '양얼의 나뭇가지 : 강',
  '양얼의 나뭇가지 : 초',
  '양치기의 마지막 진실',
  '양치기의 첫번째 거짓말',
  '얼어버린 불꽃의 살',
  '얼어붙은 불꽃의 살',
  '에볼루션 오토매틱 건',
  '엠프레스 벳즈',
  '여제의 영롱한 은장도',
  '여제의 화려한 은장도',
  '역작 금인필살도',
  '영광의 올리브 나무 십자가',
  '영원한 올리브 나무 십자가',
  '오버클럭 하트',
  '오케아누스 타이드',
  '오케아누스 프라이모디어',
  '우르반의 걸작',
  '웨이빙 인페르노',
  '육도의 수레바퀴',
  '이노베이션 오토매틱 건',
  '익스터미네이터',
  '인요의 새벽',
  '인요의 황혼',
  '전장의 지배자',
  '전장의 투신',
  '젊은 우르반의 치기',
  '제1형 - 공식, 필중의 운검',
  '칠흑의 기도',
  '칠흑의 저주',
  '케세라세라 : 포츈',
  '코멧 로저리',
  '코어 오리진',
  '특형 - 호위무신의 운검',
  '파운더 오브 마나',
  '파트너 팔케',
  '패밀리 팔케',
  '페이드 윙, 이카루스',
  '폭군의 본의',
  '폭군의 친절',
  '폴링 스타 로저리',
  '하쿠나마타타 : 원더풀',
  '해방된 지식',
  '현월야천도',
  '흑룡언월도'
])

function tuneFameTable(itemName: string, rarity: number): readonly number[] {
  if (LOW_TUNE_PREFIXES.some((prefix) => itemName.startsWith(prefix))) {
    return LOW_TUNE_FAME
  }

  const high =
    rarity === EPIC_RARITY ||
    HIGH_TUNE_PREFIXES.some((prefix) => itemName.startsWith(prefix)) ||
    HIGH_TUNE_NAMES.has(itemName)

  if (high) {
    return HIGH_TUNE_FAME
  }

  return []
}

/** 무기 조율 명성이다. 조율 단계가 표보다 높으면 null이다. */
export function weaponTuneFame(
  itemName: string,
  level: number,
  rarity: number,
  tuneLevel: number
): number | null {
  if (tuneLevel === 0) {
    return 0
  }

  const table = level === TUNE_WEAPON_LEVEL ? tuneFameTable(itemName, rarity) : []

  if (table.length === 0) {
    return 0
  }

  const fame = table[tuneLevel]

  if (fame === undefined) {
    return null
  }

  return fame
}

// 해방 무기의 명성에 더하는 해방 수치 명성이다. 해방 수치 1마다 15씩 오르고, 25, 50, 75에서는 60, 100에서는 180 오른다. 해방
// 무기는 억압 상태와 해방 상태의 아이템 명성이 같고 이 값만 다르다.
const WEAPON_RELEASE_FAME: readonly number[] = [
  0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270, 285, 300,
  315, 330, 345, 360, 420, 435, 450, 465, 480, 495, 510, 525, 540, 555, 570, 585, 600, 615, 630,
  645, 660, 675, 690, 705, 720, 735, 750, 765, 780, 840, 855, 870, 885, 900, 915, 930, 945, 960,
  975, 990, 1005, 1020, 1035, 1050, 1065, 1080, 1095, 1110, 1125, 1140, 1155, 1170, 1185, 1200,
  1260, 1275, 1290, 1305, 1320, 1335, 1350, 1365, 1380, 1395, 1410, 1425, 1440, 1455, 1470, 1485,
  1500, 1515, 1530, 1545, 1560, 1575, 1590, 1605, 1620, 1800
]

export function weaponReleaseFame(release: number): number {
  const fame = WEAPON_RELEASE_FAME[release]

  if (fame === undefined) {
    return 0
  }

  return fame
}

/** 직업 분류다. 키는 Neople 직업 이름, 값은 전직 번호별 분류다. */
const JOB_TYPES: Readonly<Record<string, Readonly<Record<number, number>>>> = {
  아처: { 1: 5, 2: 1, 3: 1, 4: 2, 5: 3 },
  '격투가(남)': { 1: 2, 2: 1, 3: 5, 4: 1, 5: 0 },
  '거너(여)': { 1: 1, 2: 1, 3: 2, 4: 5, 5: 5 },
  '마법사(남)': { 1: 2, 2: 2, 3: 1, 4: 1, 5: 4 },
  '프리스트(여)': { 1: 4, 2: 1, 3: 2, 4: 2, 5: 1 },
  '귀검사(여)': { 1: 1, 2: 2, 3: 1, 4: 1, 5: 3 },
  크리에이터: { 0: 4 },
  마창사: { 1: 1, 2: 1, 3: 2, 4: 2, 5: 0 },
  다크나이트: { 0: 5 },
  '격투가(여)': { 1: 2, 2: 1, 3: 5, 4: 3, 5: 0 },
  총검사: { 1: 1, 2: 1, 3: 1, 4: 2, 5: 0 },
  '거너(남)': { 1: 1, 2: 1, 3: 2, 4: 5, 5: 1 },
  제국기사: { 1: 1 },
  나이트: { 1: 1, 2: 4, 3: 1, 4: 3, 5: 0 },
  '마법사(여)': { 1: 2, 2: 2, 3: 5, 4: 4, 5: 4 },
  '프리스트(남)': { 1: 5, 2: 1, 3: 5, 4: 2, 5: 0 },
  '귀검사(남)': { 1: 1, 2: 2, 3: 3, 4: 4, 5: 1 },
  도적: { 1: 1, 2: 2, 3: 2, 4: 1, 5: 0 }
}

// Neople jobGrowId 앞 8자리로 전직 번호를 안다.
const GROW_INDEX: Readonly<Record<string, number>> = {
  '37495b94': 1,
  '61832602': 2,
  '6d459bc7': 3,
  c9b49203: 4,
  '92da05ec': 5,
  '0a49d9c8': 0
}

// 게임은 아래 전직의 분류를 다시 정한다. 스트리트파이터, 스핏파이어(남), 배틀메이지, 퇴마사, 다크나이트는 컨버전 스킬로 고른 공격
// 타입에 따라 분류가 갈리는데, Neople API는 그 상태를 주지 않아 값은 될 수 있는 분류 목록이다.
const JOB_TYPE_OVERRIDES: Readonly<Record<string, Readonly<Record<number, readonly number[]>>>> = {
  아처: { 1: [4] },
  '격투가(남)': { 3: [1, 2] },
  '격투가(여)': { 3: [1, 2] },
  '거너(남)': { 4: [1, 2] },
  '거너(여)': { 4: [3, 4], 5: [3] },
  '마법사(여)': { 3: [1, 2] },
  '프리스트(남)': { 1: [4], 3: [1, 2] },
  다크나이트: { 0: [1, 2, 6] }
}

function growOf(jobGrowId: string): number | null {
  const grow = GROW_INDEX[jobGrowId.slice(0, 8)]

  if (grow === undefined) {
    return null
  }

  return grow
}

/** 캐릭터가 될 수 있는 직업 분류 목록이다. 직업을 모르면 null이다. */
export function jobTypesOf(jobName: string, jobGrowId: string): readonly number[] | null {
  const grow = growOf(jobGrowId)

  if (grow === null) {
    return null
  }

  const override = JOB_TYPE_OVERRIDES[jobName]?.[grow]

  if (override !== undefined) {
    return override
  }

  const jobType = JOB_TYPES[jobName]?.[grow]

  if (jobType === undefined) {
    return null
  }

  return [jobType]
}

// 될 수 있는 분류 모두에서 같으면 그 값이고, 분류마다 다르면 정하지 못해 null이다.
function agreed(jobTypes: readonly number[], test: (jobType: number) => boolean): boolean | null {
  const results = new Set(jobTypes.map(test))

  if (results.size !== 1) {
    return null
  }

  return results.has(true)
}

const REFINE_COUNTED_JOB_TYPES: ReadonlySet<number> = new Set([3, 4, 5])

export function countsRefine(jobTypes: readonly number[]): boolean | null {
  return agreed(jobTypes, (jobType) => REFINE_COUNTED_JOB_TYPES.has(jobType))
}

// 운영 값이 분류 규칙과 다르게 나온 전직이다(드래고니안 랜서는 재련을 셌고, 크루세이더(남)는 5쌍 중 1쌍이 세지 않았다). 이 전직의
// 재련은 세는지 정하지 못했다. 값은 전직 번호다.
const REFINE_UNKNOWN_GROWS: Readonly<Record<string, number>> = {
  마창사: 3,
  '프리스트(남)': 1
}

export function isRefineUnknown(jobName: string, jobGrowId: string): boolean {
  return REFINE_UNKNOWN_GROWS[jobName] === growOf(jobGrowId)
}

const ALL_STATS: readonly string[] = ['체력', '정신력', '힘', '지능']

// 직업 분류마다 증폭으로 세는 스탯이다. 분류 0은 늘 증폭으로 센다.
const AMPLIFY_STATS_BY_JOB_TYPE: Readonly<Record<number, readonly string[]>> = {
  0: ALL_STATS,
  1: ['체력', '정신력', '힘'],
  2: ['체력', '정신력', '지능'],
  3: ['체력', '정신력', '힘'],
  4: ['체력', '정신력', '지능'],
  6: ALL_STATS,
  7: ['체력', '정신력']
}

export function countsAmplify(jobTypes: readonly number[], stat: string): boolean | null {
  return agreed(jobTypes, (jobType) => AMPLIFY_STATS_BY_JOB_TYPE[jobType]?.includes(stat) === true)
}

/** 유일 장비 정밀도(0~100) 명성이다. 관측 408쌍 중 403쌍이 맞다. */
export function soleQualityFame(quality: number): number {
  if (quality >= 100) {
    return 1370
  }

  const band = Math.trunc(quality / 25)
  const bandBase = [0, 310, 620, 930][band] ?? 0

  return bandBase + 5 * (quality - 25 * band)
}

/** 이 세트 포인트부터 세트 효과가 켜진다. */
export const SET_ACTIVE_POINT = 750

/** 유일 장비 명성에서 빼는 값이다. 장착한 가장 높은 세트 포인트로 정하며 게임 데이터의 표만 확인했다. */
export function solePenaltyFame(maxSetPoint: number): number {
  if (maxSetPoint <= 2099) {
    return 1400
  }

  if (maxSetPoint <= 2549) {
    return 100
  }

  return 0
}

/** 세트 효과(`setItemInfo[].active.status`)의 명성이다. 키는 세트 포인트다. */
export const SET_GRADE_FAME: readonly FameStep[] = [
  [750, 200],
  [830, 400],
  [910, 600],
  [990, 800],
  [1070, 1000],
  [1200, 3500],
  [1285, 4500],
  [1370, 5500],
  [1455, 6500],
  [1540, 7500],
  [1650, 10000],
  [1735, 11000],
  [1820, 12000],
  [1905, 13000],
  [1990, 14000],
  [2100, 16500],
  [2185, 17500],
  [2270, 18500],
  [2355, 19500],
  [2440, 20500],
  [2550, 23000]
]

const SET_EXPAND_START = 2620
const SET_EXPAND_INTERVAL = 70
const SET_EXPAND_FAME_PER_INTERVAL = 200
const SET_EXPAND_MAX_FAME = 9000

/** 세트 효과 status에는 없고 총 명성에만 더해지는 세트 포인트 확장 명성이다. */
export function setExpandFame(point: number): number {
  if (point < SET_EXPAND_START) {
    return 0
  }

  const intervals = Math.trunc((point - SET_EXPAND_START) / SET_EXPAND_INTERVAL) + 1

  return Math.min(intervals * SET_EXPAND_FAME_PER_INTERVAL, SET_EXPAND_MAX_FAME)
}

/** 서약 세트 명성이다. 키는 서약 세트 포인트다. */
export const OATH_SET_FAME: readonly FameStep[] = [
  [1200, 2500],
  [1285, 3700],
  [1370, 4900],
  [1455, 6100],
  [1540, 7300],
  [1650, 8800],
  [1735, 9700],
  [1820, 10600],
  [1905, 11500],
  [1990, 12400],
  [2100, 13900],
  [2185, 14600],
  [2270, 15300],
  [2355, 16000],
  [2440, 16700],
  [2550, 18000]
]

const BLESSING_INTERVAL = 25

// 가호 명성은 서약 세트 포인트 25마다 오르고, 세트 등급 경계에서 한 번 더 뛴다.
const BLESSING_BANDS: readonly Readonly<{ from: number; base: number; perStep: number }>[] = [
  { from: 25, base: 50, perStep: 50 },
  { from: 750, base: 1650, perStep: 40 },
  { from: 1200, base: 2530, perStep: 40 },
  { from: 1650, base: 3360, perStep: 35 },
  { from: 2100, base: 4105, perStep: 35 },
  { from: 2550, base: 4850, perStep: 60 }
]

const BLESSING_MAX_POINT = 3500

/** 가호 명성이다. 키는 서약 세트 포인트다. */
export function blessingFame(point: number): number {
  const capped = Math.min(point, BLESSING_MAX_POINT)
  const band = BLESSING_BANDS.findLast(({ from }) => capped >= from)

  if (band === undefined) {
    return 0
  }

  const steps = Math.trunc((capped - band.from) / BLESSING_INTERVAL)

  return band.base + steps * band.perStep
}

export const OATH_UPGRADE_FAME = 400

export const MIST_OATH_NAME = '영겁의 안개 서약'

// 안개 융화 단계 파일에는 명성 칸이 없어, 8개 서버에서 단계마다 하나로 정해진 관측값으로 채웠다. 인덱스가 단계다.
const MIST_ASSIMILATION_FAME: readonly number[] = [
  0, 2415, 2465, 2515, 2565, 2665, 2715, 2765, 2815, 2865, 3015, 3065, 3115, 3165, 3215, 3315, 3365,
  3415, 3465, 3515, 3665, 3715, 3765, 3815, 3865, 3965, 4015, 4065, 4115, 4165, 4415, 4430, 4445,
  4460, 4475, 4515, 4530, 4545, 4560, 4575, 4635, 4650, 4665, 4680, 4695, 4735, 4750, 4765, 4780,
  4795, 4855, 4870, 4885, 4900, 4915, 4955, 4970, 4985, 5000, 5015, 5090, 5105, 5120, 5135, 5150,
  5185, 5200, 5215, 5230, 5245, 5300, 5315, 5330, 5345, 5360, 5395, 5410, 5425, 5440, 5455, 5525,
  5540, 5555, 5570, 5585, 5615, 5630, 5645, 5660, 5675, 5725, 5740, 5755, 5770, 5785, 5815, 5830,
  5845, 5860, 5875, 6075
]

/** 서약이 영겁의 안개 서약일 때만 더하는 안개 융화 명성이다. */
export function mistAssimilationFame(level: number): number {
  const fame = MIST_ASSIMILATION_FAME[level]

  if (fame === undefined) {
    return 0
  }

  return fame
}

export function stepFame(table: readonly FameStep[], point: number): number {
  const step = table.findLast(([threshold]) => point >= threshold)

  if (step === undefined) {
    return 0
  }

  return step[1]
}
