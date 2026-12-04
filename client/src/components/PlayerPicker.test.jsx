import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PlayerPicker from './PlayerPicker.jsx';

const players = [
  { id: 'a', name: 'Ava' },
  { id: 'b', name: 'Bo' },
  { id: 'c', name: 'Cy' },
];

function setup(props = {}) {
  const onPick = vi.fn();
  render(
    <PlayerPicker players={players} selectedIds={[]} onPick={onPick}
      selectedLabel="Target" {...props} />,
  );
  return { onPick, user: userEvent.setup() };
}

describe('PlayerPicker', () => {
  it('renders a button per player', () => {
    setup();
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('calls onPick with the tapped player id', async () => {
    const { onPick, user } = setup();
    await user.click(screen.getByRole('button', { name: /Bo/ }));
    expect(onPick).toHaveBeenCalledWith('b');
  });

  it('marks selected players with aria-pressed and the label', () => {
    setup({ selectedIds: ['a', 'c'] });
    expect(screen.getByRole('button', { name: /Ava/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Bo/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByText('Target')).toHaveLength(2);
  });

  it('marks the current player with (you)', () => {
    setup({ selfId: 'c' });
    expect(screen.getByRole('button', { name: /Cy/ })).toHaveTextContent('(you)');
    expect(screen.getAllByText('(you)')).toHaveLength(1);
  });

  it('disables every choice when disabled', async () => {
    const { onPick, user } = setup({ disabled: true });
    screen.getAllByRole('button').forEach((b) => expect(b).toBeDisabled());
    await user.click(screen.getByRole('button', { name: /Ava/ }));
    expect(onPick).not.toHaveBeenCalled();
  });
});
