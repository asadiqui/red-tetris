import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useParams } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { renderWithStore } from '../test/renderWithStore'
import { LandingScreen } from './LandingScreen'

// Shows where Create or Join navigated, decoded the way the real room route reads it.
function RoomProbe() {
  const { room, playerName } = useParams()
  return <p data-testid="probe">{`${room}|${playerName}`}</p>
}

const renderLanding = (lastPlayerName: string | null = null, makeRoomCode = () => '7F3Q') =>
  renderWithStore(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<LandingScreen makeRoomCode={makeRoomCode} />} />
        <Route path="/:room/:playerName" element={<RoomProbe />} />
      </Routes>
    </MemoryRouter>,
    { session: { lastPlayerName } },
  )

const createForm = () => screen.getByRole('form', { name: 'Create game' })
const joinForm = () => screen.getByRole('form', { name: 'Join game' })
const createName = () => within(createForm()).getByLabelText('Your name')
const joinName = () => within(joinForm()).getByLabelText('Your name')
const codeField = () => screen.getByLabelText('Room code')
const createButton = () => screen.getByRole('button', { name: 'Create game' })
const joinButton = () => screen.getByRole('button', { name: 'Join game' })

describe('LandingScreen', () => {
  it('shows the name as text, with no images', () => {
    const { container } = renderLanding()
    expect(screen.getByText('Tetris')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('invites players to star the project on GitHub', () => {
    renderLanding()
    expect(screen.getByRole('link', { name: /give it a star on github/i })).toBeInTheDocument()
  })

  it('opens with an empty name, no errors and both actions disabled', () => {
    renderLanding()
    expect(createName()).toHaveValue('')
    expect(joinName()).toHaveValue('')
    expect(createName()).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText(/is empty/)).not.toBeInTheDocument()
    expect(createButton()).toBeDisabled()
    expect(joinButton()).toBeDisabled()
  })

  it('fills in the name used for the last room this visit', () => {
    renderLanding('Alice')
    expect(createName()).toHaveValue('Alice')
    expect(joinName()).toHaveValue('Alice')
    expect(createButton()).toBeEnabled()
  })

  it('creates a room with a new code and the trimmed name', async () => {
    const makeRoomCode = vi.fn(() => '7F3Q')
    renderLanding(null, makeRoomCode)
    await userEvent.type(createName(), '  Alice  ')
    await userEvent.click(createButton())
    expect(makeRoomCode).toHaveBeenCalledOnce()
    expect(screen.getByTestId('probe')).toHaveTextContent('7F3Q|Alice')
  })

  it('joins the room typed, keeping its case and trimming spaces', async () => {
    renderLanding()
    await userEvent.type(joinName(), 'Bob')
    await userEvent.type(codeField(), ' Red Room ')
    await userEvent.click(joinButton())
    expect(screen.getByTestId('probe')).toHaveTextContent('Red Room|Bob')
  })

  it('joins with Enter in the code field', async () => {
    renderLanding('Bob')
    await userEvent.type(codeField(), 'red{Enter}')
    expect(screen.getByTestId('probe')).toHaveTextContent('red|Bob')
  })

  it('carries slashes and percent signs through the address intact', async () => {
    renderLanding()
    await userEvent.type(joinName(), '100%')
    await userEvent.type(codeField(), 'a/b')
    await userEvent.click(joinButton())
    expect(screen.getByTestId('probe')).toHaveTextContent('a/b|100%')
  })

  it('shows the name error once the player has typed, and links it to the field', async () => {
    renderLanding()
    await userEvent.type(createName(), 'a')
    await userEvent.clear(createName())
    expect(createName()).toHaveAttribute('aria-invalid', 'true')
    expect(createName()).toHaveAccessibleDescription('The player name is empty.')
    expect(createButton()).toBeDisabled()
  })

  it.each([
    ['too long', 'a'.repeat(65), 'longer than 64'],
    ['only spaces', '   ', 'is empty'],
    ['a single dot', '.', 'cannot be "." or ".."'],
    ['two dots', ' .. ', 'cannot be "." or ".."'],
  ])('rejects a name that is %s', async (_label, value, message) => {
    renderLanding()
    await userEvent.type(createName(), value)
    expect(screen.getByText(new RegExp(message))).toBeInTheDocument()
    expect(createButton()).toBeDisabled()
  })

  it('accepts a name of exactly 64 characters', async () => {
    renderLanding()
    await userEvent.type(createName(), 'a'.repeat(64))
    expect(createButton()).toBeEnabled()
  })

  it('keeps Join disabled until the code is valid, with a case hint', async () => {
    renderLanding('Bob')
    expect(codeField()).toHaveAccessibleDescription('Codes are case-sensitive.')
    expect(joinButton()).toBeDisabled()
    await userEvent.type(codeField(), '..')
    expect(codeField()).toHaveAccessibleDescription('The room code cannot be "." or "..".')
    expect(joinButton()).toBeDisabled()
    await userEvent.clear(codeField())
    await userEvent.type(codeField(), '7F3Q')
    expect(joinButton()).toBeEnabled()
  })

  it('keeps Join disabled while the name is invalid, even with a valid code', async () => {
    renderLanding()
    await userEvent.type(codeField(), '7F3Q')
    expect(joinButton()).toBeDisabled()
  })

  it.each([
    ['empty', '', 'empty', ''],
    ['only spaces', '   ', 'only spaces', '  '],
    ['empty', '', 'valid', '7F3Q'],
    ['valid', 'Bob', 'empty', ''],
    ['too long', 'a'.repeat(65), 'empty', ''],
    ['valid', 'Bob', '".."', '..'],
    ['too long', 'a'.repeat(65), '".."', '..'],
  ])(
    'keeps Join disabled with a name that is %s and a code that is %s',
    async (_n, name, _c, code) => {
      renderLanding()
      if (name !== '') await userEvent.type(joinName(), name)
      if (code !== '') await userEvent.type(codeField(), code)
      expect(joinButton()).toBeDisabled()
    },
  )

  it.each([
    ['Create', () => createName(), () => createButton()],
    ['Join', () => joinName(), () => joinButton()],
  ])('refuses a %s name the server would read as a file', async (_label, field, button) => {
    renderLanding()
    await userEvent.type(codeField(), '7F3Q')
    await userEvent.type(field(), 'bob.png')
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveAccessibleDescription(
      'The player name cannot end in ".png": the server would read the address as a file.',
    )
    expect(button()).toBeDisabled()
  })

  it('accepts a room code with a file extension, since only the name ends the address', async () => {
    renderLanding('Bob')
    await userEvent.type(codeField(), 'red.png')
    expect(joinButton()).toBeEnabled()
    await userEvent.click(joinButton())
    expect(screen.getByTestId('probe')).toHaveTextContent('red.png|Bob')
  })

  it('keeps the Create and Join names independent', async () => {
    renderLanding()
    await userEvent.type(createName(), 'Alice')
    expect(joinName()).toHaveValue('')
    expect(createButton()).toBeEnabled()
    await userEvent.type(codeField(), '7F3Q')
    expect(joinButton()).toBeDisabled()
    await userEvent.type(joinName(), 'Bob')
    expect(createName()).toHaveValue('Alice')
    expect(joinButton()).toBeEnabled()
  })

  it('joins with the Join name, not the Create name', async () => {
    renderLanding()
    await userEvent.type(createName(), 'Alice')
    await userEvent.type(joinName(), 'Bob')
    await userEvent.type(codeField(), 'red')
    await userEvent.click(joinButton())
    expect(screen.getByTestId('probe')).toHaveTextContent('red|Bob')
  })

  it('creates with the Create name, not the Join name', async () => {
    renderLanding()
    await userEvent.type(joinName(), 'Bob')
    await userEvent.type(createName(), 'Alice')
    await userEvent.click(createButton())
    expect(screen.getByTestId('probe')).toHaveTextContent('7F3Q|Alice')
  })

  it('creates with Enter in the Create name field', async () => {
    renderLanding()
    await userEvent.type(createName(), 'Alice{Enter}')
    expect(screen.getByTestId('probe')).toHaveTextContent('7F3Q|Alice')
  })

  // A disabled submit button stops the browser, but the forms check again on submit.
  it('does not create when its form is submitted with an invalid name', () => {
    const makeRoomCode = vi.fn(() => '7F3Q')
    renderLanding(null, makeRoomCode)
    fireEvent.submit(createForm())
    expect(makeRoomCode).not.toHaveBeenCalled()
    expect(screen.queryByTestId('probe')).not.toBeInTheDocument()
  })

  it.each([
    ['an invalid name', '', '7F3Q'],
    ['an invalid code', 'Bob', ''],
  ])('does not join when its form is submitted with %s', async (_label, name, code) => {
    renderLanding()
    if (name !== '') await userEvent.type(joinName(), name)
    if (code !== '') await userEvent.type(codeField(), code)
    fireEvent.submit(joinForm())
    expect(screen.queryByTestId('probe')).not.toBeInTheDocument()
  })

  it('does not create on Enter while the Create name is invalid', async () => {
    renderLanding()
    await userEvent.type(createName(), '..{Enter}')
    expect(screen.queryByTestId('probe')).not.toBeInTheDocument()
  })

  it('shows a Join name error only under the Join name field', async () => {
    renderLanding()
    await userEvent.type(joinName(), '.')
    expect(joinName()).toHaveAttribute('aria-invalid', 'true')
    expect(createName()).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('tells phone players a keyboard is needed', () => {
    renderLanding()
    expect(screen.getByText(/You need a keyboard to play/)).toBeInTheDocument()
  })
})
