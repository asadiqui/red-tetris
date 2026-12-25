import { useEffect, useState } from 'react'

type CopyButtonProps = {
  readonly text: string
  readonly label: string
  readonly caption?: string
  readonly className: string
}

type CopyState = 'idle' | 'copied' | 'failed'

export const COPY_FEEDBACK_MS = 1500

export function CopyButton({ text, label, caption = 'Copy', className }: CopyButtonProps) {
  const [copyState, setCopyState] = useState<CopyState>('idle')

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = setTimeout(() => setCopyState('idle'), COPY_FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [copyState])

  const copy = async () => {
    if (!navigator.clipboard) {
      setCopyState('failed')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      setCopyState('copied')
    } catch (error) {
      console.error('Copying failed', error)
      setCopyState('failed')
    }
  }

  const feedback = copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : ''

  return (
    <>
      <button type="button" onClick={copy} aria-label={label} className={className}>
        <span aria-hidden="true">
          {'\u29C9'} {feedback || caption}
        </span>
      </button>
      <span aria-live="polite" className="sr-only">
        {feedback}
      </span>
    </>
  )
}
