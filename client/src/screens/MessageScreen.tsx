import type { ReactNode } from 'react'

type MessageScreenProps = {
  readonly title: string
  readonly children?: ReactNode
}

export function MessageScreen({ title, children }: MessageScreenProps) {
  return (
    <section className="flex max-w-md flex-col items-center gap-2 text-center">
      <h2 className="text-crt-accent">{title}</h2>
      {children}
    </section>
  )
}
