// Round ids for offline play. The server makes its own ids once connected.
const LOCAL_ROUND_PREFIX = 'local-'

export const nextLocalRoundId = (current: string | null): string => {
  const previous = current?.startsWith(LOCAL_ROUND_PREFIX)
    ? Number(current.slice(LOCAL_ROUND_PREFIX.length))
    : 0
  return `${LOCAL_ROUND_PREFIX}${Number.isInteger(previous) && previous > 0 ? previous + 1 : 1}`
}
