import {
  Button,
  StatusChip,
  TextField,
  TextFieldInput,
  TextFieldLabel,
  WarningIcon
} from '@dfragon/ui'
import { Link, useSearch } from '@tanstack/react-router'
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { MAX_OWNED_ADVENTURES, useAccountSession, useOwnedAdventures } from '#entities/account'
import { ServerBadge } from '#entities/character'
import { itemSlotName } from '#entities/ranking'
import { AccountGate } from '#features/discord-login'
import { CharacterMetric } from '#widgets/character-table'
import { StateMessage } from '#shared/ui/StateMessage'
import {
  type Challenge,
  type VerificationFailure,
  type VerifiedAdventure,
  confirmVerification,
  issueVerification,
  verificationFailure
} from './adventure-verification-api'

const MAX_ATTEMPTS = 10
const ALREADY_OWNED_MESSAGE = '이미 연동한 모험단입니다.'

export function AdventureVerificationPage(): React.JSX.Element {
  const adventureId = useSearch({ strict: false, select: (search) => search.adventureId })

  return (
    <AccountGate>
      {(account) => (
        <AdventureVerification
          key={adventureId ?? 'new'}
          accountId={account.id}
          adventureId={adventureId}
        />
      )}
    </AccountGate>
  )
}

function secondsUntil(at: number, now: number): number {
  return Math.max(0, Math.ceil((at - now) / 1000))
}

function countdown(seconds: number): string {
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}

export function AdventureVerification({
  accountId,
  adventureId
}: {
  accountId: string
  adventureId?: string
}): React.JSX.Element {
  const { handleError } = useAccountSession()
  const owned = useOwnedAdventures(accountId)
  const [adventureName, setAdventureName] = useState('')
  const [characterName, setCharacterName] = useState('')
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [failure, setFailure] = useState<VerificationFailure | null>(null)
  const [verified, setVerified] = useState<VerifiedAdventure | null>(null)
  const [now, setNow] = useState(Date.now)
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)
  const retryAt = failure?.retryAt ?? 0
  const expiresAt = challenge !== null ? Date.parse(challenge.expiresAt) : 0
  const serverAttemptAt = challenge?.nextAttemptAt ? Date.parse(challenge.nextAttemptAt) : 0
  const remainingSeconds = secondsUntil(expiresAt, now)
  const retrySeconds = secondsUntil(Math.max(retryAt, serverAttemptAt), now)
  const remainingAttempts = challenge?.remainingAttempts ?? MAX_ATTEMPTS
  const unavailable = failure?.code === 'VERIFICATION_REQUEST_NOT_FOUND'
  const expired = challenge !== null && remainingSeconds === 0
  const exhausted = remainingAttempts === 0 || failure?.code === 'VERIFICATION_ATTEMPTS_EXHAUSTED'
  const confirmationError = confirmationFailure(expired, exhausted, failure)
  const target =
    owned.status === 'ready'
      ? owned.adventures.find((adventure) => adventure.adventureId === adventureId)
      : undefined
  const reverify = adventureId !== undefined
  const atLimit =
    !reverify && owned.status === 'ready' && owned.adventures.length >= MAX_OWNED_ADVENTURES
  const name = target?.adventureName ?? adventureName.trim()
  const alreadyLinkedByName =
    !reverify &&
    owned.status === 'ready' &&
    owned.adventures.some(({ adventureName }) => adventureName.trim() === name)
  const alreadyVerifiedTarget = target !== undefined && !target.needsVerification
  const alreadyOwned =
    alreadyLinkedByName || alreadyVerifiedTarget || failure?.code === 'VERIFICATION_ALREADY_OWNED'
  const issueFailure = alreadyOwned ? ALREADY_OWNED_MESSAGE : failure?.message
  const canIssue =
    owned.status !== 'loading' &&
    !alreadyOwned &&
    !atLimit &&
    name !== '' &&
    (!reverify || target !== undefined)

  useEffect(() => () => request.current?.abort(), [])

  const showClock = verified === null && (expiresAt > now || retryAt > now || serverAttemptAt > now)
  useEffect(() => {
    if (!showClock) {
      return
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000)

    return () => window.clearInterval(timer)
  }, [showClock])

  function resetChallenge(): void {
    setChallenge(null)
    setFailure(null)
    setCharacterName('')
  }

  function changeAdventureName(event: ChangeEvent<HTMLInputElement>): void {
    setAdventureName(event.target.value)
    setFailure(null)
  }

  function changeCharacterName(event: ChangeEvent<HTMLInputElement>): void {
    setCharacterName(event.target.value)
  }

  async function verify(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const actionTime = Date.now()
    setNow(actionTime)
    if (
      request.current !== null ||
      actionTime < Math.max(retryAt, serverAttemptAt) ||
      (challenge === null && !canIssue) ||
      (challenge !== null &&
        (actionTime >= expiresAt || unavailable || exhausted || characterName.trim() === ''))
    ) {
      return
    }

    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setFailure(null)
    try {
      if (challenge === null) {
        const selection =
          target !== undefined ? { adventureId: target.adventureId } : { adventureName: name }
        const issued = await issueVerification(accountId, selection, controller.signal)
        setChallenge(issued.challenge)
      } else {
        const result = await confirmVerification(
          accountId,
          challenge.id,
          characterName.trim(),
          controller.signal
        )
        setVerified(result)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        handleError(error)
        const next = verificationFailure(error)
        if (next.challenge !== null && next.challenge.id === challenge?.id) {
          setChallenge(next.challenge)
        }
        setFailure(next)
      }
    } finally {
      request.current = null
      if (!controller.signal.aborted) {
        setNow(Date.now())
        setPending(false)
      }
    }
  }

  if (reverify && owned.status !== 'ready') {
    if (owned.status === 'error') {
      return <StateMessage kind="error">{owned.message}</StateMessage>
    }

    return <StateMessage kind="pending">연동한 모험단 확인 중</StateMessage>
  }

  if (reverify && target === undefined) {
    return <StateMessage kind="error">관리 권한이 있는 모험단을 찾지 못했습니다.</StateMessage>
  }

  if (verified !== null) {
    return (
      <div className="site-panels">
        <section className="site-panel mx-auto w-full max-w-[520px]">
          <div className="section-title">
            <h1>모험단 인증 완료</h1>
          </div>
          <div className="flex items-center justify-between gap-3 p-4 md:p-6">
            <strong>{verified.adventureName}</strong>
            <Link
              className="btn btn-primary btn-md"
              to="/adventures"
              search={{ adventureId: verified.adventureId }}
            >
              내 모험단
            </Link>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="site-panels">
      <section className="site-panel mx-auto w-full max-w-[520px]">
        <div className="section-title">
          <h1>{challenge !== null || reverify ? '모험단 인증' : '모험단 연동'}</h1>
          {challenge === null && owned.status === 'ready' && (
            <span className="section-title-count ml-auto">
              {owned.adventures.length} / {MAX_OWNED_ADVENTURES}
            </span>
          )}
          {challenge !== null && (
            <div className="section-title-actions">
              <StatusChip tone={failure === null && !expired ? 'signal' : 'warning'}>
                {expired ? (
                  '인증 만료'
                ) : (
                  <>
                    남은 시간 <span className="num">{countdown(remainingSeconds)}</span>
                  </>
                )}
              </StatusChip>
            </div>
          )}
        </div>

        <form className="flex flex-col gap-6 p-4 md:p-6" onSubmit={verify}>
          {challenge !== null ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <strong className="text-base text-fg">{name}</strong>
                <span className="badge bg-inset text-fg-muted">캐릭터명 비공개</span>
              </div>
              <ChallengeDetails challenge={challenge} />
              {confirmationError !== undefined && (
                <VerificationNotice message={confirmationError} />
              )}
              {!expired && !exhausted && !unavailable && (
                <>
                  {retrySeconds > 0 && (
                    <span className="num text-xs text-fg-muted">재확인 대기 {retrySeconds}초</span>
                  )}
                  <TextField invalid={failure?.code === 'VERIFICATION_CHARACTER_NAME_MISMATCH'}>
                    <TextFieldLabel>캐릭터명</TextFieldLabel>
                    <TextFieldInput
                      value={characterName}
                      onChange={changeCharacterName}
                      placeholder="장비를 해제한 캐릭터명 입력"
                      autoComplete="off"
                      maxLength={24}
                      disabled={pending}
                    />
                  </TextField>
                </>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <span className="num text-xs text-fg-muted">
                  남은 확인 {remainingAttempts} / {MAX_ATTEMPTS}회
                </span>
                <div className="flex items-center gap-2">
                  <Button type="button" size="sm" disabled={pending} onClick={resetChallenge}>
                    {expired || unavailable ? '다시 인증' : '취소'}
                  </Button>
                  {!expired && !exhausted && !unavailable && (
                    <Button
                      type="submit"
                      variant="primary"
                      loading={pending}
                      disabled={pending || retrySeconds > 0 || characterName.trim() === ''}
                    >
                      확인
                    </Button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-3">
                {reverify ? (
                  <strong className="text-base text-fg">{name}</strong>
                ) : (
                  <TextField invalid={alreadyOwned}>
                    <TextFieldLabel>모험단명</TextFieldLabel>
                    <TextFieldInput
                      value={adventureName}
                      onChange={changeAdventureName}
                      maxLength={40}
                      placeholder="모험단명 입력"
                      disabled={pending || atLimit}
                      autoComplete="off"
                    />
                  </TextField>
                )}
                {atLimit && !alreadyOwned && (
                  <VerificationNotice message="한 계정에 모험단을 최대 10개까지 연동할 수 있습니다." />
                )}
                {issueFailure !== undefined && <VerificationNotice message={issueFailure} />}
                {retrySeconds > 0 && (
                  <span className="num text-xs text-fg-muted">다시 시도까지 {retrySeconds}초</span>
                )}
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={pending}
                    disabled={pending || retrySeconds > 0 || !canIssue}
                  >
                    인증 시작
                  </Button>
                </div>
              </div>
              <dl className="grid gap-3 rounded-panel border border-line bg-surface p-4 text-xs sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <dt className="font-semibold text-fg">1. 대상 추첨</dt>
                  <dd className="text-fg-muted">12부위 착용, 명성 상위 5명</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="font-semibold text-fg">2. 장비 해제</dt>
                  <dd className="text-fg-muted">지정 부위 1곳 해제</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="font-semibold text-fg">3. 수동 확인</dt>
                  <dd className="text-fg-muted">10분 유효, 최대 10회</dd>
                </div>
              </dl>
            </>
          )}
        </form>
      </section>
    </div>
  )
}

function confirmationFailure(
  expired: boolean,
  exhausted: boolean,
  failure: VerificationFailure | null
): string | undefined {
  if (expired) {
    return '인증 요청이 만료되었습니다.'
  }

  if (exhausted) {
    return '남은 확인 횟수가 없습니다. 인증 요청이 만료된 뒤 다시 시도해 주세요.'
  }

  return failure?.message
}

function ChallengeDetails({ challenge }: { challenge: Challenge }): React.JSX.Element {
  return (
    <dl className="grid grid-cols-2 gap-4 rounded-panel border border-line bg-surface p-4">
      <div className="flex flex-col gap-1">
        <dt className="label">서버</dt>
        <dd>
          <ServerBadge serverId={challenge.serverId} />
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="label">직업</dt>
        <dd className="font-semibold text-fg">{challenge.jobName}</dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="label">명성</dt>
        <dd>
          <CharacterMetric kind="fame" value={challenge.fame} />
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="label">해제할 장비</dt>
        <dd>
          <span className="badge bg-inset font-semibold text-fg">
            {itemSlotName(challenge.slotId)}
          </span>
        </dd>
      </div>
    </dl>
  )
}

function VerificationNotice({ message }: { message: string }): React.JSX.Element {
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-control bg-danger-weak px-3 py-2 text-xs text-fg-danger"
    >
      <WarningIcon aria-hidden="true" className="size-icon-sm shrink-0" />
      <span>{message}</span>
    </div>
  )
}
