import { Button, Checkbox, ExternalLinkIcon } from '@dfragon/ui'
import { useNavigate } from '@tanstack/react-router'
import { type FormEvent, useEffect, useState } from 'react'
import {
  type PendingConsent,
  accountErrorMessage,
  notifyAccountChange,
  readPendingConsent,
  submitConsent,
  useAccountSession
} from '#entities/account'
import { DiscordLogin, ProfileAvatar, profileName } from '#features/discord-login'
import { StateMessage } from '#shared/ui/StateMessage'

export function ConsentPage(): React.JSX.Element {
  const { account } = useAccountSession()

  return <PendingConsentScreen key={account?.id ?? 'guest'} />
}

function PendingConsentScreen(): React.JSX.Element {
  const [consent, setConsent] = useState<{ pending: PendingConsent | null; agreed: boolean }>({
    pending: null,
    agreed: false
  })
  const { pending, agreed } = consent
  const [checking, setChecking] = useState(true)
  const [failure, setFailure] = useState<string | null>(null)

  useEffect(() => {
    let request: AbortController | undefined

    function checkConsent(): void {
      request?.abort()
      const controller = new AbortController()
      request = controller
      setChecking(true)
      setFailure(null)
      readPendingConsent(controller.signal).then(
        (consent) => {
          if (!controller.signal.aborted) {
            setConsent((previous) => ({
              pending: consent,
              agreed: previous.pending?.signupId === consent.signupId && previous.agreed
            }))
            setChecking(false)
          }
        },
        (error) => {
          if (!controller.signal.aborted) {
            setConsent({ pending: null, agreed: false })
            setFailure(accountErrorMessage(error))
            setChecking(false)
          }
        }
      )
    }

    function checkVisibleConsent(): void {
      if (document.visibilityState === 'visible') {
        checkConsent()
      }
    }

    function checkRestoredConsent(event: PageTransitionEvent): void {
      if (event.persisted) {
        checkConsent()
      }
    }

    checkConsent()
    document.addEventListener('visibilitychange', checkVisibleConsent)
    window.addEventListener('pageshow', checkRestoredConsent)

    return () => {
      request?.abort()
      document.removeEventListener('visibilitychange', checkVisibleConsent)
      window.removeEventListener('pageshow', checkRestoredConsent)
    }
  }, [])

  function setAgreed(agreed: boolean): void {
    setConsent((previous) => ({ ...previous, agreed }))
  }

  return (
    <div className="site-panels">
      <section className="site-panel mx-auto w-full max-w-[480px]">
        <div className="section-title">
          <h1>Discord 가입</h1>
        </div>
        {pending !== null && !checking && (
          <ConsentForm
            key={pending.signupId}
            pending={pending}
            agreed={agreed}
            onAgree={setAgreed}
          />
        )}
        {failure !== null && (
          <>
            <StateMessage kind="error">{failure}</StateMessage>
            <div className="flex justify-end p-4">
              <DiscordLogin />
            </div>
          </>
        )}
        {checking && <StateMessage kind="pending">Discord 프로필 확인 중</StateMessage>}
      </section>
    </div>
  )
}

function ConsentForm({
  pending,
  agreed,
  onAgree
}: {
  pending: PendingConsent
  agreed: boolean
  onAgree: (agreed: boolean) => void
}): React.JSX.Element {
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const navigate = useNavigate()
  const { refresh } = useAccountSession()

  async function complete(accepted: boolean): Promise<void> {
    if (submitting || (accepted && !agreed)) {
      return
    }
    setSubmitting(true)
    setFailure(null)
    try {
      const { returnTo } = await submitConsent(pending.signupId, accepted)
      if (accepted) {
        notifyAccountChange()
        refresh()
      }
      await navigate({ href: returnTo, replace: true })
    } catch (error) {
      setFailure(accountErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    complete(true)
  }

  function cancel(): void {
    complete(false)
  }

  return (
    <form className="flex flex-col gap-6 p-4 md:p-6" onSubmit={handleSubmit}>
      <div className="flex items-center gap-3 rounded-panel border border-line bg-surface p-3">
        <ProfileAvatar profile={pending.profile} large />
        <div className="flex min-w-0 flex-col">
          <span data-clarity-mask="true" className="truncate font-semibold text-fg">
            {profileName(pending.profile)}
          </span>
          <span className="text-xs text-fg-subtle">Discord 프로필</span>
        </div>
      </div>
      <div className="divide-y divide-line rounded-panel border border-line">
        <div className="flex items-center justify-between gap-3 p-3">
          <label className="flex cursor-pointer items-center gap-3">
            <Checkbox checked={agreed} onCheckedChange={onAgree} disabled={submitting} />
            <span className="font-semibold text-fg">이용약관 동의</span>
            <span aria-hidden="true" className="badge bg-inset text-fg-muted">
              필수
            </span>
          </label>
          <LegalLink href="/terms" label="이용약관 보기" />
        </div>
        <div className="flex items-center justify-between gap-3 p-3">
          <span className="text-fg-muted">개인정보처리방침 확인</span>
          <LegalLink href="/privacy" label="개인정보처리방침 보기" />
        </div>
      </div>
      {failure !== null && (
        <p role="alert" className="text-fg-danger">
          {failure}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        <Button type="button" disabled={submitting} onClick={cancel}>
          취소
        </Button>
        <Button type="submit" variant="primary" disabled={!agreed || submitting}>
          가입하기
        </Button>
      </div>
    </form>
  )
}

function LegalLink({ href, label }: { href: string; label: string }): React.JSX.Element {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className="btn btn-ghost btn-sm"
    >
      보기
      <ExternalLinkIcon aria-hidden="true" className="size-icon-sm" />
    </a>
  )
}
