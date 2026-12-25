import { afterEach, describe, expect, it, vi } from 'vitest'
import { muteToggled, roundStarted, volumeChosen } from '../store/actions'
import { makeStore } from '../store/store'
import { attachSound } from './attachSound'

const start = (roundId: string) => roundStarted({ roundId, players: [] })

let detach = () => {}
const setup = () => {
  const store = makeStore()
  const player = { unlock: vi.fn(), play: vi.fn() }
  detach = attachSound(store, player)
  return { store, player }
}

const click = (html: string, selector: string) => {
  document.body.innerHTML = html
  document.body.querySelector<HTMLElement>(selector)!.click()
}

afterEach(() => {
  detach()
  document.body.innerHTML = ''
})

describe('attachSound', () => {
  it('plays a change once, at the chosen volume', () => {
    const { store, player } = setup()
    store.dispatch(volumeChosen(80))
    player.play.mockClear()
    store.dispatch(start('r1'))
    store.dispatch({ type: 'unrelated' })
    expect(player.play.mock.calls).toEqual([['roundStart', 80]])
  })

  it('plays nothing while muted', () => {
    const { store, player } = setup()
    store.dispatch(muteToggled())
    store.dispatch(start('r1'))
    expect(player.play).not.toHaveBeenCalled()
  })

  it.each(['pointerdown', 'keydown'])('unlocks the audio on %s', (type) => {
    const { player } = setup()
    window.dispatchEvent(new Event(type))
    expect(player.unlock).toHaveBeenCalledOnce()
  })

  it.each([
    ['a button', '<button>Go</button>', 'button', true],
    ['the text inside a button', '<button><span>Go</span></button>', 'span', true],
    ['a link', '<a href="#home">Home</a>', 'a', true],
    ['a disabled button', '<button disabled>Go</button>', 'button', false],
    ['plain text', '<p>Hello</p>', 'p', false],
    ['a radio', '<input type="radio" />', 'input', false],
  ])('on a click on %s', (_label, html, selector, plays) => {
    const { player } = setup()
    click(html, selector)
    expect(player.play.mock.calls).toEqual(plays ? [['click', 50]] : [])
  })

  it('hears a click whose event a dialog stops', () => {
    const { player } = setup()
    document.body.innerHTML = '<div><button>Close</button></div>'
    document.querySelector('div')!.addEventListener('click', (event) => event.stopPropagation())
    document.querySelector('button')!.click()
    expect(player.play).toHaveBeenCalledOnce()
  })

  it('is silent for clicks while muted', () => {
    const { store, player } = setup()
    store.dispatch(muteToggled())
    click('<button>Go</button>', 'button')
    expect(player.play).not.toHaveBeenCalled()
  })

  it('gives only the sample, not a click too, when a button turns the sound back on', () => {
    const { store, player } = setup()
    store.dispatch(muteToggled())
    document.body.innerHTML = '<button>Unmute</button>'
    const button = document.querySelector('button')!
    button.addEventListener('click', () => store.dispatch(muteToggled()))
    button.click()
    expect(player.play.mock.calls).toEqual([['rotate', 50]])
  })

  it('stops playing and listening once detached', () => {
    const { store, player } = setup()
    detach()
    store.dispatch(start('r1'))
    window.dispatchEvent(new Event('keydown'))
    click('<button>Go</button>', 'button')
    expect(player.play).not.toHaveBeenCalled()
    expect(player.unlock).not.toHaveBeenCalled()
  })
})
