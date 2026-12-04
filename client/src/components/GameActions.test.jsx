import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GameActions from './GameActions.jsx';

vi.mock('../errorMessages.js', () => ({
  errorMessage: vi.fn((code) => `Error: ${code}`),
}));

function setup({ isHost = false, leaveReply = { ok: true } } = {}) {
  const openPlayers = vi.fn();
  const leaveGame = vi.fn().mockResolvedValue(leaveReply);
  render(
    <GameActions view={{ me: { isHost } }} openPlayers={openPlayers}
      leaveGame={leaveGame} />,
  );
  return { openPlayers, leaveGame, user: userEvent.setup() };
}

describe('GameActions', () => {
  describe('as host', () => {
    it('shows only the Players button, which opens the Players page', async () => {
      const { openPlayers, user } = setup({ isHost: true });
      expect(screen.queryByRole('button', { name: 'Leave game' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Players' }));
      expect(openPlayers).toHaveBeenCalledTimes(1);
    });
  });

  describe('as a regular player', () => {
    it('does not show the Players button', () => {
      setup();
      expect(screen.queryByRole('button', { name: 'Players' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Leave game' })).toBeInTheDocument();
    });

    it('needs a second tap before leaving', async () => {
      const { leaveGame, user } = setup();
      await user.click(screen.getByRole('button', { name: 'Leave game' }));
      expect(leaveGame).not.toHaveBeenCalled();
      expect(screen.getByText(/wait in the lobby/i)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Yes, leave the game' }));
      expect(leaveGame).toHaveBeenCalledTimes(1);
    });

    it('does not leave when cancelled', async () => {
      const { leaveGame, user } = setup();
      await user.click(screen.getByRole('button', { name: 'Leave game' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(leaveGame).not.toHaveBeenCalled();
    });

    it('shows no error when leaving succeeds', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('button', { name: 'Leave game' }));
      await user.click(screen.getByRole('button', { name: 'Yes, leave the game' }));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows the error message when leaving fails', async () => {
      const { user } = setup({ leaveReply: { ok: false, error: 'NOT_ALLOWED' } });
      await user.click(screen.getByRole('button', { name: 'Leave game' }));
      await user.click(screen.getByRole('button', { name: 'Yes, leave the game' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Error: NOT_ALLOWED');
    });
  });
});
