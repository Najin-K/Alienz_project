import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ScreenLayout from './ScreenLayout.jsx';
import { useSound } from '../hooks/useSound.js';

vi.mock('../hooks/useSound.js', () => ({ useSound: vi.fn() }));

beforeEach(() => {
  useSound.mockReturnValue({
    musicOn: true, sfxOn: true, musicVolume: 0.5, sfxVolume: 0.5,
    setMusicOn: vi.fn(), setSfxOn: vi.fn(),
    setMusicVolume: vi.fn(), setSfxVolume: vi.fn(),
    previewChime: vi.fn(),
  });
});

const roleList = [{ id: 'hunter', name: 'Hunter', copies: 1 }];

describe('ScreenLayout', () => {
  it('renders the title and body', () => {
    render(<ScreenLayout title="Night"><p>Pick a player</p></ScreenLayout>);
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Night' })).toBeInTheDocument();
    expect(screen.getByText('Pick a player')).toBeInTheDocument();
  });

  it('renders the subtitle and footer only when given', () => {
    const { rerender } = render(<ScreenLayout title="Day">x</ScreenLayout>);
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();

    rerender(
      <ScreenLayout title="Day" subtitle="Talk it out" footer={<button type="button">Ready</button>}>
        x
      </ScreenLayout>,
    );
    expect(screen.getByText('Talk it out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ready' })).toBeInTheDocument();
  });

  it('always has a Sound button', () => {
    render(<ScreenLayout title="Lobby">x</ScreenLayout>);
    expect(screen.getByRole('button', { name: 'Sound' })).toBeInTheDocument();
  });

  it('has no Roles button without a role list', () => {
    render(<ScreenLayout title="Lobby">x</ScreenLayout>);
    expect(screen.queryByRole('button', { name: 'Roles' })).not.toBeInTheDocument();
  });

  it('opens and closes the Roles sheet', async () => {
    const user = userEvent.setup();
    render(<ScreenLayout title="Day" roleList={roleList}>x</ScreenLayout>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Roles' }));
    expect(screen.getByRole('dialog', { name: 'Roles' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the Sound sheet', async () => {
    const user = userEvent.setup();
    render(<ScreenLayout title="Day">x</ScreenLayout>);
    await user.click(screen.getByRole('button', { name: 'Sound' }));
    expect(screen.getByRole('dialog', { name: 'Sound' })).toBeInTheDocument();
  });
});
