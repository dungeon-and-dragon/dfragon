import type {
  SkillRateBreakdown,
  SkillRateRow
} from '#pages/character-simulator/api/useSkillRatesSimulation'
import { integer, multiplier, signedPercent, threeDecimals } from './skill-rate-format'

type Multiplier = SkillRateBreakdown['multipliers'][number]
type Cooldown = NonNullable<SkillRateBreakdown['cooldown']>

// 영수증은 스크롤할 수 없어, 타격 종류가 이보다 많은 스킬은 공격력 합만 적는다.
const LISTED_ATTACKS = 6
const RULE = 'my-3 border-0 border-t border-dashed border-line-input'
const TOTAL = 'mt-2 text-sm font-bold'

function percentOf(coefficient: number): string {
  return `${integer.format(coefficient)}%`
}

function secondsOf(seconds: number): string {
  return `${threeDecimals.format(seconds)}초`
}

function attackTotalOf(attacks: SkillRateBreakdown['attacks']): number {
  return attacks.reduce((total, { coefficient, hits }) => total + coefficient * hits, 0)
}

export function SkillRateReceipt({
  row,
  breakdown
}: {
  row: SkillRateRow
  breakdown: SkillRateBreakdown
}): React.JSX.Element {
  const { attacks, multipliers, cooldown } = breakdown
  const bonus = row.level - row.learnedLevel
  const attack = attackTotalOf(attacks)
  const own = multipliers.filter(({ kind }) => kind !== 'passive')
  const passives = multipliers.filter(({ kind }) => kind === 'passive')
  const ownTotal = own.reduce((total, { rate }) => total * rate, attack)
  const listsAttacks =
    attacks.length <= LISTED_ATTACKS && (attacks.length > 1 || attacks[0]?.hits !== 1)

  return (
    <div className="tooltip-receipt text-xs break-keep whitespace-normal text-fg">
      <div className="text-center text-xl font-bold">{row.name}</div>
      <div className="text-center text-fg-muted">
        {bonus > 0
          ? `Lv ${row.level} (찍은 레벨 ${row.learnedLevel} + 추가 ${bonus})`
          : `Lv ${row.level}`}
      </div>
      <div className={RULE} />
      <div className="mb-1 font-bold">계수</div>
      {listsAttacks &&
        attacks.map(({ coefficient, hits }, index) => (
          <Line
            key={index}
            name={`타격 ${index + 1}`}
            change={`${percentOf(coefficient)} ×${hits}`}
            value={percentOf(coefficient * hits)}
          />
        ))}
      <Line name={`스킬 공격력 Lv ${row.level}`} value={percentOf(attack)} />
      <Multipliers title="강화, 장비" multipliers={own} before={attack} />
      <Multipliers title="패시브" multipliers={passives} before={ownTotal} />
      <Line name="최종 계수" value={percentOf(row.coefficient)} className={TOTAL} />
      {cooldown !== null && <CooldownLines cooldown={cooldown} />}
      {row.perCooldown !== null && (
        <>
          <div className={RULE} />
          {cooldown !== null &&
            cooldown.divisor !== null &&
            quotientsOf(row.coefficient, attacks, cooldown, cooldown.divisor).map(
              (quotient, index) => (
                <div key={index} className="text-right text-fg-muted">
                  {index > 0 ? `+ ${quotient}` : quotient}
                </div>
              )
            )}
          <div className="flex items-baseline justify-between text-xl font-bold">
            <span className="text-base">퍼쿨</span>
            <span>{integer.format(row.perCooldown)}</span>
          </div>
        </>
      )}
    </div>
  )
}

// 시전과 무관하게 반복되는 공격은 줄어든 쿨타임이 아니라 자기 주기로 나누므로, 나누는 초마다 식을 따로 적는다.
function quotientsOf(
  coefficient: number,
  attacks: SkillRateBreakdown['attacks'],
  cooldown: Cooldown,
  divisor: number
): string[] {
  const periods = [...new Set(attacks.map(({ repeatSeconds }) => repeatSeconds))]
  const total = attackTotalOf(attacks)

  return periods.map((period) => {
    const group = attacks.filter(({ repeatSeconds }) => repeatSeconds === period)
    const share = periods.length > 1 ? attackTotalOf(group) / total : 1
    const seconds =
      period !== undefined ? threeDecimals.format(period) : divisorOf(cooldown, divisor)

    return `${integer.format(coefficient * share)} ÷ ${seconds}`
  })
}

// 쿨타임이 1초나 스킬마다 정한 하한보다 짧으면 그 하한으로 나눈다.
function divisorOf({ seconds }: Cooldown, divisor: number): string {
  if (divisor > seconds) {
    return `${integer.format(divisor)} (최소 쿨타임)`
  }

  return threeDecimals.format(divisor)
}

function CooldownLines({ cooldown }: { cooldown: Cooldown }): React.JSX.Element {
  const { baseName, base, steps, seconds } = cooldown

  return (
    <>
      <div className={RULE} />
      <div className="mb-1 font-bold">쿨타임</div>
      <Line name={baseName} value={secondsOf(base)} />
      {steps.map((step, index) => (
        <Line
          key={index}
          name={step.name}
          change={signedPercent.format(step.change)}
          value={secondsOf(step.seconds)}
        />
      ))}
      <Line
        name="최종 쿨타임"
        change={steps.length > 0 ? signedPercent.format(seconds / base - 1) : undefined}
        value={secondsOf(seconds)}
        className={TOTAL}
      />
    </>
  )
}

function Multipliers({
  title,
  multipliers,
  before
}: {
  title: string
  multipliers: readonly Multiplier[]
  before: number
}): React.JSX.Element | null {
  if (multipliers.length === 0) {
    return null
  }

  return (
    <>
      <div className="mt-2 text-2xs text-fg-muted">{title}</div>
      {multipliers.map(({ name, rate }, index) => {
        const value = multipliers
          .slice(0, index + 1)
          .reduce((total, applied) => total * applied.rate, before)

        return (
          <Line
            key={index}
            name={name}
            change={`×${multiplier.format(rate)}`}
            value={percentOf(value)}
          />
        )
      })}
    </>
  )
}

function Line({
  name,
  change,
  value,
  className = ''
}: {
  name: string
  change?: string
  value: string
  className?: string
}): React.JSX.Element {
  return (
    <div className={`flex items-baseline gap-2 ${className}`}>
      <span className="min-w-0 grow">{name}</span>
      {change !== undefined && <span className="shrink-0 text-fg-muted">{change}</span>}
      <span className="w-[88px] shrink-0 text-right">{value}</span>
    </div>
  )
}
