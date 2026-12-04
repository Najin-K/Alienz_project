import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmButton from './ConfirmButton.jsx';

function setup(props = {}) {
  const onConfirm = vi.fn();
  render(
    <ConfirmButton label="Kick" confirmLabel="Yes, kick" onConfirm={onConfirm}
      {...props} />,
  );
  return { onConfirm, user: userEvent.setup() };
}

describe('ConfirmButton', () => {
  it('starts with only the first button', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Kick' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, kick' })).not.toBeInTheDocument();
  });

  it('does not confirm on the first tap', async () => {
    const { onConfirm, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Kick' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Yes, kick' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('calls onConfirm once after the second tap and resets', async () => {
    const { onConfirm, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Kick' }));
    await user.click(screen.getByRole('button', { name: 'Yes, kick' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Kick' })).toBeInTheDocument();
  });

  it('Cancel goes back without confirming', async () => {
    const { onConfirm, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Kick' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Kick' })).toBeInTheDocument();
  });

  it('shows the note only while waiting for confirmation', async () => {
    const { user } = setup({ note: 'Are you sure?' });
    expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kick' }));
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();
  });

  it('applies the inline size class', async () => {
    const { user } = setup({ inline: true });
    expect(screen.getByRole('button', { name: 'Kick' })).toHaveClass('button-inline');
    await user.click(screen.getByRole('button', { name: 'Kick' }));
    expect(screen.getByRole('button', { name: 'Yes, kick' })).toHaveClass('button-inline');
  });
});
