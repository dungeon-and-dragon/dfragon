import { DiscordLogoIcon } from '@dfragon/ui'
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
      <DiscordLogoIcon className="size-icon-sm shrink-0" />
      {compact ? '로그인' : LOGIN_LABEL}
    </a>
  )
}
