import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PHASES } from '../../../shared/game.js';
import DevPanel from './DevPanel.jsx';

vi.mock('../errorMessages.js', () => ({
  errorMessage: vi.fn((code) => `Error: ${code}`),
}));

function makeDev(overrides = {}) {
  return {
    addBots: vi.fn().mockResolvedValue({ ok: true }),
    revealAll: vi.fn().mockResolvedValue({ ok: true, roles: [] }),
    endGame: vi.fn().mockResolvedValue({ ok: true }),
    skipPhase: vi.fn().mockResolvedValue({ ok: true }),
    ...overrides,
  };
}

function setup(props = {}) {
  const dev = props.dev ?? makeDev();
  const utils = render(
    <DevPanel inGame={false} hostPhase={null} {...props} dev={dev} />,
  );
  return { dev, user: userEvent.setup(), ...utils };
}

describe('DevPanel', () => {
  it('is labelled as developer tools', () => {
    setup();
    expect(screen.getByRole('complementary', { name: 'Developer tools' })).toBeInTheDocument();
  });

  describe('in the lobby', () => {
    it('adds bots and offers no in-game actions', async () => {
      const { dev, user } = setup({ inGame: false });
      expect(screen.queryByRole('button', { name: 'End game' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Add bots up to the minimum' }));
      expect(dev.addBots).toHaveBeenCalledTimes(1);
    });
  });

  describe('in a game', () => {
    it('ends the game', async () => {
      const { dev, user } = setup({ inGame: true });
      await user.click(screen.getByRole('button', { name: 'End game' }));
      expect(dev.endGame).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('button', { name: /Add bots/ })).not.toBeInTheDocument();
    });

    it('shows every role, then hides them again', async () => {
      const dev = makeDev({
        revealAll: vi.fn().mockResolvedValue({
          ok: true,
          roles: [
            { name: 'Sam', role: 'Hunter', team: 'humans', isHead: false },
            { name: 'Zed', role: 'Head Alien', team: 'aliens', isHead: true },
          ],
        }),
      });
      const { user } = setup({ inGame: true, dev });

      await user.click(screen.getByRole('button', { name: 'Show all roles' }));
      expect(await screen.findByText('Sam: Hunter (humans)')).toBeInTheDocument();
      expect(screen.getByText(/Zed: Head Alien \(aliens\)/)).toHaveTextContent('— Head');

      await user.click(screen.getByRole('button', { name: 'Hide all roles' }));
      expect(screen.queryByText('Sam: Hunter (humans)')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Show all roles' })).toBeInTheDocument();
    });

    it('shows an error and no role list when revealing fails', async () => {
      const dev = makeDev({
        revealAll: vi.fn().mockResolvedValue({ ok: false, error: 'BOOM' }),
      });
      const { user } = setup({ inGame: true, dev });
      await user.click(screen.getByRole('button', { name: 'Show all roles' }));
      expect(await screen.findByText('Error: BOOM')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Show all roles' })).toBeInTheDocument();
    });

    it('has no skip button when the player is not the host', () => {
      setup({ inGame: true, hostPhase: null });
      expect(screen.queryByRole('button', { name: /skip|close the vote/i })).not.toBeInTheDocument();
    });

    it.each([
      [PHASES.NIGHT, 'Skip to Dawn', 'Tap again to end the Night now'],
      [PHASES.DAWN, 'Skip to Day', 'Tap again to start the Day now'],
      [PHASES.DAY, 'Skip to Vote', 'Tap again to start the vote now'],
      [PHASES.VOTE, 'Close the vote', 'Tap again to close the vote now'],
    ])('skips the %s phase only after a second tap', async (phase, label, confirm) => {
      const { dev, user } = setup({ inGame: true, hostPhase: phase });
      await user.click(screen.getByRole('button', { name: label }));
      expect(dev.skipPhase).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: confirm }));
      expect(dev.skipPhase).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    });

    it('drops a half-done skip confirmation when the phase changes', async () => {
      const dev = makeDev();
      const { user, rerender } = setup({ inGame: true, hostPhase: PHASES.NIGHT, dev });
      await user.click(screen.getByRole('button', { name: 'Skip to Dawn' }));
      expect(screen.getByRole('button', { name: 'Tap again to end the Night now' })).toBeInTheDocument();

      rerender(<DevPanel inGame hostPhase={PHASES.DAWN} dev={dev} />);
      expect(screen.getByRole('button', { name: 'Skip to Day' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Tap again/ })).not.toBeInTheDocument();
    });
  });
});
