import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TEAMS } from '../../../shared/game.js';
import RolePicker from './RolePicker.jsx';

const options = [
  { id: 'hunter', name: 'Hunter', team: TEAMS.HUMANS, summary: 'Sets a trap.',
    available: true, maxCopies: 2 },
  { id: 'doctor', name: 'Doctor', team: TEAMS.HUMANS, summary: 'Cures.',
    available: false, maxCopies: 1 },
  { id: 'twin', name: 'Twin', team: TEAMS.HUMANS, summary: 'Linked.',
    available: true, maxCopies: 1, isPair: true,
    pairedWith: { id: 'twin_b', name: 'Other Twin' } },
  { id: 'hypnotist', name: 'Hypnotist', team: TEAMS.ALIENS,
    summary: 'Hypnotizes.', available: true, maxCopies: 1 },
];

function setup(setupProp = {}, props = {}) {
  const onChange = vi.fn();
  render(
    <RolePicker options={options} setup={setupProp} onChange={onChange}
      {...props} />,
  );
  return { onChange, user: userEvent.setup() };
}

describe('RolePicker', () => {
  it('groups roles under team headings', () => {
    setup();
    const humans = screen.getByRole('heading', { name: 'Human roles' }).closest('section');
    const aliens = screen
      .getByRole('heading', { name: 'Alien roles (the Head hands these out)' })
      .closest('section');
    expect(within(humans).getByText('Hunter')).toBeInTheDocument();
    expect(within(humans).queryByText('Hypnotist')).not.toBeInTheDocument();
    expect(within(aliens).getByText('Hypnotist')).toBeInTheDocument();
  });

  it('shows current copies and the pair note', () => {
    setup({ hunter: 2 });
    const row = screen.getByText('Hunter').closest('li');
    expect(within(row).getByText('2')).toBeInTheDocument();
    expect(screen.getByText('(pair)')).toBeInTheDocument();
    expect(screen.getByText(/Comes with the Other Twin\./)).toBeInTheDocument();
  });

  it('shows "Coming soon" instead of a stepper for unavailable roles', () => {
    setup();
    const row = screen.getByText('Doctor').closest('li');
    expect(within(row).getByText('Coming soon')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More Doctor' })).not.toBeInTheDocument();
  });

  it('adds a copy and sends the whole new setup', async () => {
    const { onChange, user } = setup({ hypnotist: 1 });
    await user.click(screen.getByRole('button', { name: 'More Hunter' }));
    expect(onChange).toHaveBeenCalledWith({ hypnotist: 1, hunter: 1 });
  });

  it('drops roles that reach zero copies', async () => {
    const { onChange, user } = setup({ hunter: 1, hypnotist: 1 });
    await user.click(screen.getByRole('button', { name: 'Fewer Hunter' }));
    expect(onChange).toHaveBeenCalledWith({ hypnotist: 1 });
  });

  it('disables Fewer at zero and More at the maximum', () => {
    setup({ hunter: 2 });
    expect(screen.getByRole('button', { name: 'More Hunter' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Fewer Hunter' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Fewer Hypnotist' })).toBeDisabled();
  });

  it('adds a paired role together with its partner', async () => {
    const { onChange, user } = setup({});
    await user.click(screen.getByRole('button', { name: 'More Twin' }));
    expect(onChange).toHaveBeenCalledWith({ twin: 1, twin_b: 1 });
  });

  it('removes the partner when a paired role goes to zero', async () => {
    const { onChange, user } = setup({ twin: 1, twin_b: 1 });
    await user.click(screen.getByRole('button', { name: 'Fewer Twin' }));
    expect(onChange).toHaveBeenCalledWith({});
  });

  it('keeps an existing partner count when adding a paired role', async () => {
    const { onChange, user } = setup({ twin_b: 1 });
    await user.click(screen.getByRole('button', { name: 'More Twin' }));
    expect(onChange).toHaveBeenCalledWith({ twin_b: 1, twin: 1 });
  });

  it('disables every control when disabled', () => {
    setup({ hunter: 1 }, { disabled: true });
    screen.getAllByRole('button').forEach((b) => expect(b).toBeDisabled());
  });
});
