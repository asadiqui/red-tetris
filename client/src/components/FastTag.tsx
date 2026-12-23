import { MODE_TEXT } from './modeText'

export function FastTag() {
  return (
    <span
      title="Increased gravity"
      className="shrink-0 rounded border border-crt-accent/60 px-1.5 font-sans text-[0.65rem] font-bold uppercase text-crt-accent"
    >
      {MODE_TEXT.increased_gravity.name}
    </span>
  )
}
