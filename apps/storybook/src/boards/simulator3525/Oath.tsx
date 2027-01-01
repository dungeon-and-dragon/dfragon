import {
  oathCrystalVariantsOf,
  oathSets,
  oathUpgradeSteps,
  oathVariantsOf
} from '@dfragon/lib/equipment-variants'
import { Button, NumberField } from '@dfragon/ui'
import { ItemIcon, type ItemRarity, tuneNumeral } from '#entities/character'
import { useState } from 'react'
import { Choice, Segments } from './Controls'
import { Tune } from './Equipment'
import { type Crystal, type EditProps, EMPTY, GRADES } from './simulator.fixture'

const SETS = oathSets()
const BASIC_GRADES = GRADES.slice(0, 3)
const MIST = oathVariantsOf(null).map(({ item, rarity }) => `${item.itemName} (${rarity})`)
const PRIME: Crystal = { grade: '태초', tune: 0 }
const CRYSTAL_RARITY: Record<string, ItemRarity> = {
  유니크: 'unique',
  레전더리: 'legendary',
  에픽: 'epic',
  태초: 'primordial'
}

export function Oath({ draft, edit, exchange }: EditProps & { exchange: boolean }) {
  const { crystals, set, body } = draft
  const [slot, setSlot] = useState(exchange ? 7 : 0)
  const [swapSource, setSwapSource] = useState(exchange ? crystals : null)
  const swapping = swapSource === crystals
  const [grade, setGrade] = useState(
    crystals.find((c) => BASIC_GRADES.includes(c.grade))?.grade ?? '에픽'
  )
  const [tune, setTune] = useState(3)
  const current = crystals[slot]
  const primes = crystals.filter((c) => c.grade === '태초').length
  const count = crystals.filter((c) => c.grade !== EMPTY).length
  const setId = SETS.find((s) => s.name === set)?.setId ?? null
  const variants = oathVariantsOf(setId)
  const crystalVariants = setId !== null ? oathCrystalVariantsOf(setId) : []
  const bodies = variants.map(({ item }) => item.itemName)
  function changeSet(name: string) {
    const rarity = variants.find((v) => v.item.itemName === body)?.rarity
    const next = oathVariantsOf(SETS.find((s) => s.name === name)?.setId ?? null).find(
      (v) => v.rarity === rarity
    )
    edit({ set: name, body: next?.item.itemName ?? body })
  }
  function combine(target: number, final: boolean) {
    const occupied = crystals
      .map((crystal, index) => ({ crystal, index }))
      .filter(({ crystal }) => final || crystal.grade !== EMPTY)
    const keep = occupied.filter(({ crystal }) => crystal.grade === '태초')
    const rest = occupied.filter(({ crystal }) => crystal.grade !== '태초')
    const chosen = new Set([...keep, ...rest].slice(0, target).map((row) => row.index))
    const normal = { grade: final ? '에픽' : grade, tune: final ? 3 : tune }
    const next = crystals.map((crystal, index) => {
      if (!final && crystal.grade === EMPTY) {
        return crystal
      }

      if (chosen.has(index)) {
        return PRIME
      }

      return normal
    })
    const best = variants.find((v) => v.rarity === '태초')
    edit(final ? { body: best?.item.itemName ?? body, crystals: next } : { crystals: next })
    if (final) {
      setGrade('에픽')
      setTune(3)
    }
    setSwapSource(null)
  }
  function update(crystal: Crystal) {
    if (crystal.grade === '태초' && current.grade !== '태초' && primes === 3) {
      setSwapSource(crystals)

      return
    }
    edit({ crystals: crystals.map((old, i) => (i === slot ? crystal : old)) })
  }
  function pick(index: number) {
    if (swapping) {
      edit({
        crystals: crystals.map((old, i) => {
          if (i === index) {
            return current
          }

          if (i === slot) {
            return PRIME
          }

          return old
        })
      })
      setSwapSource(null)

      return
    }
    setSlot(index)
  }
  const fillEmpty = () =>
    edit({ crystals: crystals.map((c) => (c.grade === EMPTY ? { grade, tune } : c)) })
  const complete = () => combine(3, true)
  const chooseBody = (body: string) => edit({ body })
  const setPrimeCount = (next: number) => combine(next, false)
  const applyCombination = () => combine(primes, false)
  const cancelSwap = () => setSwapSource(null)
  const startSwap = () => setSwapSource(crystals)
  const changeGrade = (grade: string) =>
    update({ grade, tune: grade === '태초' ? 0 : current.tune })
  const changeTune = (tune: number) => update({ ...current, tune })

  return (
    <section className="site-panel sim-oath" aria-label="서약">
      <header className="sim-heading">
        <h2 className="section-title">서약</h2>
        {count < 11 && (
          <Button size="sm" disabled={body === EMPTY} onClick={fillEmpty}>
            빈칸 채우기
          </Button>
        )}
        <Button size="sm" onClick={complete}>
          서약 종결
        </Button>
      </header>
      <div className="sim-fields">
        <div className="sim-field">
          세트
          <Choice
            label="서약 세트"
            options={SETS.map((s) => s.name)}
            value={set}
            change={changeSet}
          />
        </div>
        <div className="sim-field">
          본체
          <Choice
            label="서약 본체"
            options={[...bodies, ...MIST]}
            value={body}
            change={chooseBody}
          />
        </div>
      </div>
      <div className="sim-composer">
        <div className="sim-heading">
          <strong>광휘 결정</strong>
          <span className="num text-xs text-fg-muted">{count} / 11</span>
        </div>
        <div className="sim-field">
          태초
          <NumberField
            min={0}
            max={Math.min(3, count)}
            value={primes}
            aria-label="태초 개수"
            onValueChange={setPrimeCount}
          />
        </div>
        <div className="sim-field">
          나머지
          <Choice label="나머지 등급" options={BASIC_GRADES} value={grade} change={setGrade} />
          <Tune label="나머지 조율" value={tune} change={setTune} />
          <Button size="sm" disabled={!count} onClick={applyCombination}>
            적용
          </Button>
        </div>
      </div>
      <div className="sim-crystals">
        {crystals.map(({ grade, tune }, index) => {
          const target = swapping && grade === '태초'
          const number = index + 1
          const chooseCrystal = () => pick(index)
          const variant = crystalVariants.find((v) => v.rarity === grade)

          return (
            <button
              type="button"
              key={number}
              className="sim-crystal"
              data-target={target}
              aria-pressed={!swapping && slot === index}
              disabled={swapping && !target}
              onClick={chooseCrystal}
              aria-label={`결정 ${number} ${grade}${target ? ' 교환' : ''}`}
            >
              {grade === EMPTY ? (
                <strong className="text-xs">빈칸</strong>
              ) : (
                <ItemIcon
                  itemId={variant?.item.itemId ?? null}
                  rarity={CRYSTAL_RARITY[grade] ?? null}
                />
              )}
              {tune > 0 && <span className="text-xs">{tuneNumeral(tune)}</span>}
            </button>
          )
        })}
      </div>
      <div className="sim-crystal-edit">
        <strong className="num">결정 {slot + 1}</strong>
        {swapping && (
          <>
            <span>태초 교환</span>
            <Button size="sm" variant="ghost" onClick={cancelSwap}>
              취소
            </Button>
          </>
        )}
        {!swapping && body === EMPTY && <span className="text-xs text-fg-muted">미착용</span>}
        {!swapping && body !== EMPTY && (
          <>
            <Choice
              label={`결정 ${slot + 1} 등급`}
              value={current.grade}
              options={GRADES}
              change={changeGrade}
            />
            {BASIC_GRADES.includes(current.grade) && (
              <Tune label={`결정 ${slot + 1} 조율`} value={current.tune} change={changeTune} />
            )}
            {current.grade !== '태초' && primes === 3 && (
              <Button size="sm" onClick={startSwap}>
                태초 교환
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

export function Secondary({ example, draft, edit }: EditProps) {
  const { switching, worn } = example
  const { step } = draft
  const chooseAvatar = (avatar: string) => edit({ avatar })
  const changeBuff = (buff: number) => edit({ buff })
  const changePieces = (pieces: number) => edit({ pieces })

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="site-panel">
        <header className="sim-heading">
          <h2 className="section-title">묵언의 진의</h2>
          <span className="num text-fg-muted">{step} / 9</span>
        </header>
        <div className="sim-track">
          {oathUpgradeSteps().map(({ step: number }) => {
            const selectStep = () => edit({ step: number === step ? step - 1 : number })

            return (
              <button
                key={number}
                type="button"
                className="num"
                aria-label={`진의 ${number}단계`}
                aria-pressed={number <= step}
                disabled={worn.body === EMPTY}
                onClick={selectStep}
              >
                {number}
              </button>
            )
          })}
        </div>
      </section>
      <section className="site-panel">
        <header className="sim-heading">
          <h2 className="section-title">아바타</h2>
        </header>
        <div className="sim-fields">
          <Segments
            label="아바타"
            options={['현재 착용 아바타', '종결 아바타와 엠블렘']}
            value={draft.avatar}
            change={chooseAvatar}
          />
        </div>
      </section>
      {switching && (
        <section className="site-panel">
          <header className="sim-heading">
            <h2 className="section-title">스위칭</h2>
            <span className="text-xs text-fg-muted">{switching.skillName}</span>
          </header>
          <div className="sim-fields">
            <div className="sim-field">
              버프 강화
              <NumberField
                aria-label="스위칭 레벨"
                value={draft.buff}
                min={switching.min}
                max={switching.max}
                onValueChange={changeBuff}
              />
            </div>
            {switching.equipment && (
              <div className="sim-field">
                짙편린
                <NumberField
                  aria-label="짙편린 부위 수"
                  value={draft.pieces}
                  min={0}
                  max={switching.equipment.max}
                  onValueChange={changePieces}
                />
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
