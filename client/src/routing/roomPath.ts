// Builds room addresses for the landing page. The address stays the only way into a room.

// No 0/O or 1/I, so a code read aloud or copied by hand cannot be mistaken.
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 4

// `random` returns a number in [0, 1), like Math.random; tests pass a fixed sequence.
export const generateRoomCode = (random: () => number = Math.random): string =>
  Array.from({ length: ROOM_CODE_LENGTH }, () => {
    const index = Math.min(
      Math.floor(random() * ROOM_CODE_ALPHABET.length),
      ROOM_CODE_ALPHABET.length - 1,
    )
    return ROOM_CODE_ALPHABET[index]
  }).join('')

// Browsers remove "." and ".." path segments (encoded or not), so such a value can never
// reach the router as a room or a name.
export const fitsInAddress = (value: string): boolean => value !== '.' && value !== '..'

// Encoded once: the router decodes each segment exactly once.
export const roomPath = (room: string, playerName: string): string =>
  `/${encodeURIComponent(room)}/${encodeURIComponent(playerName)}`
