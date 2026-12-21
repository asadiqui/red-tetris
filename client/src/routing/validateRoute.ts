// Validates the room and player name React Router matched from `/:room/:playerName`

export const MAX_ROUTE_VALUE_LENGTH = 64

export const ROUTE_USAGE = 'Open the game as /<room>/<player_name>.'

export type Route = {
  readonly room: string
  readonly playerName: string
}

export type RouteResult =
  { readonly ok: true; readonly route: Route } | { readonly ok: false; readonly message: string }

export type ValueResult =
  { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string }

const isControlCharacter = (character: string): boolean => {
  const code = character.charCodeAt(0)
  return code <= 0x1f || code === 0x7f
}

export const validateRouteValue = (raw: string | undefined, label: string): ValueResult => {
  const value = (raw ?? '').trim()
  if (value.length === 0) return { ok: false, message: `The ${label} is empty.` }
  if (value.length > MAX_ROUTE_VALUE_LENGTH) {
    return {
      ok: false,
      message: `The ${label} is longer than ${MAX_ROUTE_VALUE_LENGTH} characters.`,
    }
  }
  if ([...value].some(isControlCharacter)) {
    return { ok: false, message: `The ${label} contains a control character.` }
  }
  return { ok: true, value }
}

export const validateRouteParams = (
  room: string | undefined,
  playerName: string | undefined,
): RouteResult => {
  const roomResult = validateRouteValue(room, 'room name')
  if (!roomResult.ok) return { ok: false, message: `${roomResult.message} ${ROUTE_USAGE}` }
  const nameResult = validateRouteValue(playerName, 'player name')
  if (!nameResult.ok) return { ok: false, message: `${nameResult.message} ${ROUTE_USAGE}` }
  return { ok: true, route: { room: roomResult.value, playerName: nameResult.value } }
}
