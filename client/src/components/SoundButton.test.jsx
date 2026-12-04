import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SoundButton from './SoundButton.jsx';
import { useSound } from '../hooks/useSound.js';

vi.mock('../hooks/useSound.js', () => ({ useSound: vi.fn() }));

function mockSound(overrides = {}) {
  useSound.mockReturnValue({
    musicOn: true, sfxOn: true, musicVolume: 0.5, sfxVolume: 0.5,
    setMusicOn: vi.fn(), setSfxOn: vi.fn(),
    setMusicVolume: vi.fn(), setSfxVolume: vi.fn(),
    previewChime: vi.fn(),
    ...overrides,
  });
}

describe('SoundButton', () => {
  beforeEach(() => mockSound());

  it('renders a Sound button with the panel closed', () => {
    render(<SoundButton />);
    const button = screen.getByRole('button', { name: 'Sound' });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is not marked off when any sound is on', () => {
    mockSound({ musicOn: true, sfxOn: false });
    render(<SoundButton />);
    expect(screen.getByRole('button', { name: 'Sound' })).not.toHaveClass('is-off');
  });

  it('is marked off when both sounds are off', () => {
    mockSound({ musicOn: false, sfxOn: false });
    render(<SoundButton />);
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveClass('is-off');
  });

  it('opens the Sound panel and closes it again', async () => {
    const user = userEvent.setup();
    render(<SoundButton />);
    await user.click(screen.getByRole('button', { name: 'Sound' }));
    expect(screen.getByRole('dialog', { name: 'Sound' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
