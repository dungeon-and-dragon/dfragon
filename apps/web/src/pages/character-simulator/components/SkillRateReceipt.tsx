import { type SkillIconImage, SkillSprite } from '#entities/catalog'
import type {
  SkillRateBreakdown,
  SkillRateRow
} from '#pages/character-simulator/api/useSkillRatesSimulation'
import { integer, multiplier, oneDecimal, signedPercent, threeDecimals } from './skill-rate-format'

type Cooldown = NonNullable<SkillRateBreakdown['cooldown']>

// 영수증은 스크롤할 수 없어, 타격 종류가 이보다 많은 스킬은 공격력 합만 적는다.
const LISTED_ATTACKS = 6

function percentOf(coefficient: number): string {
  return `${integer.format(coefficient)}%`
}

function secondsOf(seconds: number): string {
  return `${threeDecimals.format(seconds)}초`
}

// 줄어든 비율은 부호 없이 적고, 쿨타임이 늘어난 스킬만 +를 붙여 구분한다.
function shortCooldownOf({ base, steps, seconds }: Cooldown): string {
  const text = `${oneDecimal.format(seconds)}초`

  if (steps.length === 0) {
    return text
  }

  const change = Math.round(Math.abs(seconds / base - 1) * 100)
  const sign = seconds > base && change > 0 ? '+' : ''

  return `${text} (${sign}${percentOf(change)})`
}

function attackTotalOf(attacks: SkillRateBreakdown['attacks']): number {
  return attacks.reduce((total, { coefficient, hits }) => total + coefficient * hits, 0)
}

export function SkillRateReceipt({
  row,
  icon,
  breakdown
}: {
  row: SkillRateRow
  icon: SkillIconImage
  breakdown: SkillRateBreakdown
}): React.JSX.Element {
  const { attacks, multipliers, cooldown } = breakdown
  const bonus = row.level - row.learnedLevel
  const attack = attackTotalOf(attacks)
  const passivesLast = [
    ...multipliers.filter(({ kind }) => kind !== 'passive'),
    ...multipliers.filter(({ kind }) => kind === 'passive')
  ]
  const listsAttacks =
    attacks.length <= LISTED_ATTACKS && (attacks.length > 1 || attacks[0]?.hits !== 1)

  return (
    <div className="tooltip-receipt text-xs break-keep whitespace-normal text-fg">
      <header className="flex items-baseline justify-between gap-3 bg-signal px-2 py-1 text-on-signal">
        <span className="min-w-0 text-sm font-semibold">{row.name}</span>
        <span className="num shrink-0 text-sm leading-none">{`Lv ${row.level}`}</span>
      </header>
      <div className="flex">
        <div className="flex min-h-[80px] w-[80px] shrink-0 items-center justify-center border-r border-signal bg-surface">
          <div className="scale-200 [image-rendering:pixelated]">
            <SkillSprite icon={icon} />
          </div>
        </div>
        <dl className="m-0 grid min-w-0 grow grid-cols-2 gap-px bg-line">
          {row.perCooldown !== null && (
            <Field name="퍼쿨" value={integer.format(row.perCooldown)} main />
          )}
          <Field
            name="최종 계수"
            value={percentOf(row.coefficient)}
            main={row.perCooldown === null}
          />
          {cooldown !== null && <Field name="최종 쿨타임" value={shortCooldownOf(cooldown)} />}
          {bonus > 0 && (
            <Field name="스킬 레벨" value={`${row.learnedLevel} + (추가 ${bonus})`} wide />
          )}
        </dl>
      </div>
      <Section title="계수">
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
        {passivesLast.map(({ name, rate }, index) => {
          const value = passivesLast
            .slice(0, index + 1)
            .reduce((total, applied) => total * applied.rate, attack)

          return (
            <Line
              key={index}
              name={name}
              change={`×${multiplier.format(rate)}`}
              value={percentOf(value)}
            />
          )
        })}
        <Total name="최종 계수" value={percentOf(row.coefficient)} />
      </Section>
      {cooldown !== null && <CooldownLines cooldown={cooldown} />}
      {row.perCooldown !== null && cooldown !== null && cooldown.divisor !== null && (
        <footer className="border-t border-signal px-2 py-1">
          {quotientsOf(row.coefficient, attacks, cooldown, cooldown.divisor).map(
            (quotient, index) => (
              <div key={index} className="tooltip-receipt-code">
                <span>{index > 0 ? `+ ${quotient}` : quotient}</span>
              </div>
            )
          )}
        </footer>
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
  const castSeconds = divisorOf(cooldown, divisor)
  const total = attackTotalOf(attacks)
  const groups = Map.groupBy(attacks, ({ repeatSeconds }) =>
    repeatSeconds !== undefined ? threeDecimals.format(repeatSeconds) : castSeconds
  )

  return [...groups].map(([seconds, group]) => {
    const share = groups.size > 1 ? attackTotalOf(group) / total : 1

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
    <Section title="쿨타임">
      <Line name={baseName} value={secondsOf(base)} />
      {steps.map((step, index) => (
        <Line
          key={index}
          name={step.name}
          change={signedPercent.format(step.change)}
          value={secondsOf(step.seconds)}
        />
      ))}
      <Total
        name="최종 쿨타임"
        change={steps.length > 0 ? signedPercent.format(seconds / base - 1) : undefined}
        value={secondsOf(seconds)}
      />
    </Section>
  )
}

function Field({
  name,
  value,
  main = false,
  wide = main
}: {
  name: string
  value: string
  main?: boolean
  wide?: boolean
}): React.JSX.Element {
  return (
    <div className={`bg-canvas px-2 py-1 ${wide ? 'col-span-2' : ''}`}>
      <dt className="text-2xs text-fg-muted">{name}</dt>
      <dd className={`num m-0 ${main ? 'text-xl font-bold' : ''}`}>{value}</dd>
    </div>
  )
}

function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="border-t border-signal px-2">
      <div className="py-px text-2xs text-fg-muted">{title}</div>
      {children}
    </section>
  )
}

type LineProps = { name: string; change?: string; value: string }

function Line(props: LineProps): React.JSX.Element {
  return (
    <div className="flex items-baseline gap-2 border-t border-line py-px">
      <LineCells {...props} />
    </div>
  )
}

function Total(props: LineProps): React.JSX.Element {
  return (
    <div className="flex items-baseline gap-2 -mx-2 bg-surface px-2 py-1 font-bold">
      <LineCells {...props} />
    </div>
  )
}

function LineCells({ name, change, value }: LineProps): React.JSX.Element {
  return (
    <>
      <span className="min-w-0 grow">{name}</span>
      {change !== undefined && <span className="num shrink-0 text-fg-muted">{change}</span>}
      <span className="num w-[80px] shrink-0 text-right">{value}</span>
    </>
  )
}
