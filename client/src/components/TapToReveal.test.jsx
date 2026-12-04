import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TapToReveal from './TapToReveal.jsx';

describe('TapToReveal', () => {
  it('does not render the secret while hidden', () => {
    render(<TapToReveal>Top secret</TapToReveal>);
    expect(screen.queryByText('Top secret')).not.toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Tap to reveal')).toBeInTheDocument();
  });

  it('reveals on tap and hides again on a second tap', async () => {
    const user = userEvent.setup();
    render(<TapToReveal>Top secret</TapToReveal>);

    await user.click(screen.getByRole('button'));
    expect(screen.getByText('Top secret')).toBeInTheDocument();
    expect(screen.getByText('Tap to hide')).toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button'));
    expect(screen.queryByText('Top secret')).not.toBeInTheDocument();
    expect(screen.getByText('Tap to reveal')).toBeInTheDocument();
  });

  it('uses custom hint labels', async () => {
    const user = userEvent.setup();
    render(
      <TapToReveal revealLabel="Show me" hideLabel="Cover it">x</TapToReveal>,
    );
    expect(screen.getByText('Show me')).toBeInTheDocument();
    await user.click(screen.getByRole('button'));
    expect(screen.getByText('Cover it')).toBeInTheDocument();
  });
});
