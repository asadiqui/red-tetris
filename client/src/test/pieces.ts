import { PIECE_TYPES, type PieceType } from '../engine/types'

// A random() for createLocalPieceSource that always picks the given piece type.
export const alwaysPick =
  (type: PieceType): (() => number) =>
  () =>
    (PIECE_TYPES.indexOf(type) + 0.5) / PIECE_TYPES.length

// A promise whose settlement the test controls.
export const deferred = <T>() => {
  let resolve: (value: T) => void = () => {}
  let reject: (error: unknown) => void = () => {}
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
