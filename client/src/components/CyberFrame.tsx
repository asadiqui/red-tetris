import type { ReactNode } from 'react'

type CyberFrameProps = {
  readonly size?: 'large' | 'small'
  readonly className?: string
  readonly innerClassName?: string
  readonly children: ReactNode
}

export function CyberFrame({
  size = 'large',
  className = '',
  innerClassName = '',
  children,
}: CyberFrameProps) {
  return (
    <div
      data-testid="cyber-frame"
      className={`cyber-frame ${size === 'small' ? 'cyber-frame-sm' : ''} ${className}`}
    >
      <div className="cyber-frame-border">
        <div className={`cyber-frame-inner ${innerClassName}`}>{children}</div>
      </div>
    </div>
  )
}
