import type { ComponentType } from 'react'
import { SpinnerIcon } from './icons'
import { type ForwardedStyle, type PublicProps, withForwardedStyle } from './public-props'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export type ButtonProps = PublicProps<'button'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}

function ButtonImpl({
  variant = 'secondary',
  size = 'md',
  loading = false,
  children,
  className,
  style,
  ...buttonProps
}: ButtonProps & ForwardedStyle) {
  return (
    <button
      data-loading={loading ? '' : undefined}
      {...buttonProps}
      {...withForwardedStyle({ className: `btn btn-${variant} btn-${size}` }, { className, style })}
    >
      {children}
      {loading && <SpinnerIcon className="btn-spinner" />}
    </button>
  )
}

export const Button: ComponentType<ButtonProps> = ButtonImpl
