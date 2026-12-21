import type { ReactNode } from 'react'
import { Overlay } from '../components/Overlay'
import { PANEL, PANEL_TITLE } from '../theme/ui'

type MessageScreenProps = {
  readonly title: string
  readonly children?: ReactNode
}

export function MessageScreen({ title, children }: MessageScreenProps) {
  return (
    <Overlay>
      <section
        className={`${PANEL} flex w-full max-w-md flex-col items-center gap-3 p-6 text-center font-sans text-neutral-300`}
      >
        <h2 className={PANEL_TITLE}>{title}</h2>
        {children}
      </section>
    </Overlay>
  )
}
