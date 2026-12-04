import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import PlayerList from './PlayerList.jsx';

const players = [
  { id: 'a', name: 'Ava', isHost: true, connected: true },
  { id: 'b', name: 'Bo', isHost: false, connected: false },
  { id: 'c', name: 'Cy', isHost: false, connected: true, isBot: true,
    cleared: true },
];

describe('PlayerList', () => {
  it('lists players in order', () => {
    render(<PlayerList players={players} selfId={null} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Ava');
    expect(rows[1]).toHaveTextContent('Bo');
    expect(rows[2]).toHaveTextContent('Cy');
  });

  it('marks only the current player with (you)', () => {
    render(<PlayerList players={players} selfId="b" />);
    expect(screen.getAllByText('(you)')).toHaveLength(1);
    const row = screen.getByText('Bo').closest('li');
    expect(within(row).getByText('(you)')).toBeInTheDocument();
  });

  it('shows the Host badge', () => {
    render(<PlayerList players={players} selfId={null} />);
    const row = screen.getByText('Ava').closest('li');
    expect(within(row).getByText('Host')).toBeInTheDocument();
  });

  it('shows Reconnecting and the offline style for disconnected players', () => {
    render(<PlayerList players={players} selfId={null} />);
    const row = screen.getByText('Bo').closest('li');
    expect(within(row).getByText('Reconnecting')).toBeInTheDocument();
    expect(row).toHaveClass('is-offline');
    expect(screen.getByText('Ava').closest('li')).not.toHaveClass('is-offline');
  });

  it('shows Bot and Cleared badges', () => {
    render(<PlayerList players={players} selfId={null} />);
    const row = screen.getByText('Cy').closest('li');
    expect(within(row).getByText('Bot')).toBeInTheDocument();
    expect(within(row).getByText('Cleared')).toBeInTheDocument();
    expect(screen.getAllByText('Bot')).toHaveLength(1);
  });
});
