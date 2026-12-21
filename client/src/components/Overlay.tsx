import type { ReactNode } from 'react'

type OverlayProps = {
  readonly children: ReactNode
}

export function Overlay({ children }: OverlayProps) {
  return (
    <div
      data-testid="overlay"
      className="overlay-backdrop fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/65 p-4 pt-20 backdrop-blur-[2px]"
    >
      <div className="overlay-card flex w-full justify-center">{children}</div>
    </div>
  )
}
