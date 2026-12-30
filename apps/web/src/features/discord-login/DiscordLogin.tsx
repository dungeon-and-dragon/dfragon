import { useLocation } from '@tanstack/react-router'
import { type AccountProfile, discordLoginHref } from '#entities/account'
import { isMultisearchPath, NEW_TAB_LINK } from '#shared/lib/navigation'

import { profileName } from './profile-name'

export function ProfileAvatar({
  profile,
  large = false
}: {
  profile: AccountProfile
  large?: boolean
}): React.JSX.Element {
  const name = profileName(profile)
  const className = `inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-signal font-semibold text-on-signal ${large ? 'size-8 text-sm' : 'size-6 text-xs'}`

  return (
    <span data-clarity-mask="true" aria-hidden="true" className={className}>
      <span className="[grid-area:1/1]">{Array.from(name)[0]}</span>
      {profile.avatarUrl !== null && (
        <img
          alt=""
          src={profile.avatarUrl}
          referrerPolicy="no-referrer"
          className="size-full [grid-area:1/1]"
        />
      )}
    </span>
  )
}

const LOGIN_LABEL = 'Discord로 로그인'

export function DiscordLogin({
  compact = false,
  size = 'sm'
}: {
  compact?: boolean
  size?: 'sm' | 'md'
}): React.JSX.Element {
  const { href, pathname } = useLocation()
  const returnTo = href.startsWith('/account/consent') ? '/' : href

  return (
    <a
      className={`btn btn-primary btn-${size}${compact ? ' px-2' : ''}`}
      href={discordLoginHref(returnTo)}
      {...(isMultisearchPath(pathname) ? NEW_TAB_LINK : undefined)}
      aria-label={compact ? LOGIN_LABEL : undefined}
      title={compact ? LOGIN_LABEL : undefined}
    >
      <svg
        aria-hidden="true"
        className="size-icon-sm shrink-0"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M19.54 5.38A16.3 16.3 0 0 0 15.5 4.1c-.18.31-.38.73-.52 1.07a15.1 15.1 0 0 0-4.54 0c-.14-.34-.35-.76-.53-1.07a16.2 16.2 0 0 0-4.05 1.28C3.31 9.21 2.61 12.95 2.96 16.64a16.5 16.5 0 0 0 4.96 2.52c.4-.55.76-1.14 1.06-1.76-.59-.22-1.15-.5-1.68-.81.14-.1.28-.21.41-.32 3.24 1.51 6.76 1.51 9.96 0 .13.11.27.22.41.32-.53.31-1.09.59-1.68.81.3.62.66 1.21 1.06 1.76a16.4 16.4 0 0 0 4.96-2.52c.41-4.27-.7-7.98-2.88-11.26ZM9.53 14.37c-.96 0-1.75-.88-1.75-1.97 0-1.08.77-1.97 1.75-1.97.98 0 1.76.89 1.75 1.97 0 1.09-.77 1.97-1.75 1.97Zm6.36 0c-.96 0-1.75-.88-1.75-1.97 0-1.08.77-1.97 1.75-1.97.98 0 1.75.89 1.75 1.97 0 1.09-.77 1.97-1.75 1.97Z" />
      </svg>
      {compact ? '로그인' : LOGIN_LABEL}
    </a>
  )
}
