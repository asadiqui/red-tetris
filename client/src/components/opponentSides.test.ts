import { describe, expect, it } from 'vitest'
import { member } from '../test/renderWithStore'
import { splitOpponents } from './opponentSides'

const players = (count: number) =>
  Array.from({ length: count }, (_, index) => member(`p${index + 1}`, `P${index + 1}`))
const names = (list: readonly { playerName: string }[]) => list.map((player) => player.playerName)

describe('splitOpponents', () => {
  it.each([
    [0, [], []],
    [1, ['P1'], []],
    [2, ['P1'], ['P2']],
    [3, ['P1', 'P3'], ['P2']],
    [4, ['P1', 'P3'], ['P2', 'P4']],
  ])('splits %i opponents, the odd one on the left', (count, left, right) => {
    const sides = splitOpponents(players(count))
    expect({ left: names(sides.left), right: names(sides.right) }).toEqual({ left, right })
  })

  it('keeps a player who topped out on the same side', () => {
    const before = players(4)
    const after = before.map((player) =>
      player.playerId === 'p2' ? { ...player, active: false } : player,
    )
    expect(names(splitOpponents(after).right)).toEqual(names(splitOpponents(before).right))
  })

  it('does not change the list it is given', () => {
    const list = players(3)
    const copy = [...list]
    splitOpponents(list)
    expect(list).toEqual(copy)
  })
})
