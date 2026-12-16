import { Button, Switch, TextField, TextFieldInput, TextFieldLabel } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import neopleLogo from '#shared/assets/neople-open-api-gray.png'
import { StateMessage } from '#shared/ui/StateMessage'
import './season-recap.css'

const adventure = '모험단1'
const seasonRange = '중천~천해천'
const starlight = './boards/recap2761/starlight.webp'
const equipment = { primordial: 6, epic: 48 }
const firstWeapon = { name: '태초 무기1', character: '캐릭터1', date: '2025-02-06' }

const seasons = [
  { name: '중천', number: 10, collected: 8, total: 8 },
  { name: '천해천', number: 11, collected: 5, total: 8 }
]

function RecapTitle() {
  return (
    <header className="recap-title">
      <p>{seasonRange}</p>
      <h1>시즌 Recap</h1>
    </header>
  )
}

export function RecapEntry({ initialState }: { initialState: 'entry' | 'loading' | 'failed' }) {
  const [state, setState] = useState(initialState)
  const [name, setName] = useState(adventure)

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    setName(event.currentTarget.value)
  }

  function retry() {
    setState('loading')
  }

  function collect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (name.trim()) {
      setState('loading')
    }
  }

  return (
    <main className="recap-stage">
      <section className="recap-frame recap-entry">
        <img className="recap-art recap-entry-art" src={starlight} alt="" />
        <div className="recap-entry-content">
          <RecapTitle />
          {state === 'entry' ? (
            <form className="recap-entry-fields" onSubmit={collect}>
              <TextField size="lg">
                <TextFieldLabel>모험단 이름</TextFieldLabel>
                <TextFieldInput value={name} autoComplete="off" onChange={changeName} required />
              </TextField>
              <Button type="submit" size="lg" variant="primary" disabled={!name.trim()}>
                기록 받기
              </Button>
            </form>
          ) : (
            <div className="recap-entry-fields">
              <h2>{name.trim()}</h2>
              {state === 'failed' ? (
                <StateMessage kind="error">시즌 기록을 받지 못했습니다</StateMessage>
              ) : (
                <p role="status">시즌 기록 받는 중</p>
              )}
              <ul className="recap-seasons">
                {seasons.map(({ name: season, number, collected, total }) => (
                  <li key={number}>
                    <div className="recap-season-row">
                      <span>
                        {season} 시즌 {number}
                      </span>
                      <span>
                        {collected}/{total}
                      </span>
                    </div>
                    <progress
                      aria-label={`${season} 시즌 ${number}`}
                      value={collected}
                      max={total}
                    />
                  </li>
                ))}
              </ul>
              {state === 'failed' && (
                <Button type="button" size="lg" onClick={retry}>
                  누락 기록 다시 받기
                </Button>
              )}
              <Button type="button" size="lg" variant="primary" disabled>
                시작
              </Button>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

type TempleBeat = 'arrival' | 'records' | 'pause' | 'aftermath'

export function Temple({ beat }: { beat: TempleBeat }) {
  const aftermath = beat === 'aftermath'

  return (
    <main className="recap-stage">
      <section className="recap-frame recap-temple" aria-label="죽음의 여신전">
        <img
          className={beat === 'pause' ? 'recap-art recap-art-still' : 'recap-art'}
          src={
            aftermath
              ? './boards/recap2761/temple-aftermath.webp'
              : './boards/recap2761/temple.webp'
          }
          alt={
            aftermath ? '비시마가 사라진 제단 곁에 무릎 꿇은 세니르' : '제단 곁의 비시마와 세니르'
          }
        />
        {beat === 'arrival' && <h1 className="recap-chapter">죽음의 여신전</h1>}
        {beat === 'records' && (
          <dl className="recap-records">
            <div>
              <dt>최초 태초 무기</dt>
              <dd className="recap-primordial">{firstWeapon.name}</dd>
              <dd className="recap-record-date">
                <span>{firstWeapon.character}</span>
                <time dateTime={firstWeapon.date}>{firstWeapon.date.replaceAll('-', '.')}</time>
              </dd>
            </div>
            <div>
              <dt>태초 장비 획득</dt>
              <dd className="recap-primordial">{equipment.primordial}개</dd>
            </div>
            <div>
              <dt>에픽 장비 획득</dt>
              <dd className="recap-epic">{equipment.epic}개</dd>
            </div>
          </dl>
        )}
      </section>
    </main>
  )
}

const summary = [
  { label: '시즌 캐릭터', value: '8명' },
  { label: '아포칼립스 클리어', value: '204회' },
  { label: '태초 장비 획득', value: `${equipment.primordial}개` },
  { label: '에픽 장비 획득', value: `${equipment.epic}개` }
]

function NeopleMark() {
  return (
    <footer className="recap-neople">
      <a href="https://developers.neople.co.kr">
        <img src={neopleLogo} alt="Neople 오픈 API" width={86} height={24} />
      </a>
    </footer>
  )
}

export function Epilogue({ showCard }: { showCard: boolean }) {
  const [hidden, setHidden] = useState(false)

  return (
    <main className="recap-stage">
      <section className="recap-frame recap-epilogue" aria-label="그 뒤의 세계">
        <img className="recap-art" src={starlight} alt="밤하늘의 별을 바라보는 세리아의 뒷모습" />
        {!showCard && <div className="recap-constellation" aria-hidden="true" />}
        {showCard && (
          <div className="recap-result">
            <article className="recap-card" aria-label="결산 카드">
              <RecapTitle />
              {!hidden && <h2>{adventure}</h2>}
              <dl className="recap-summary">
                {summary.map(({ label, value }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
            <div className="recap-card-actions">
              <label>
                <Switch checked={hidden} onCheckedChange={setHidden} />
                모험단명 숨김
              </label>
              <Button type="button" variant="primary">
                PNG 저장
              </Button>
            </div>
          </div>
        )}
        <NeopleMark />
      </section>
    </main>
  )
}
