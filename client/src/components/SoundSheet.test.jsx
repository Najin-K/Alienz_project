import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SoundSheet from './SoundSheet.jsx';
import { useSound } from '../hooks/useSound.js';

vi.mock('../hooks/useSound.js', () => ({ useSound: vi.fn() }));

let sound;

beforeEach(() => {
  sound = {
    musicOn: true, sfxOn: false, musicVolume: 0.7, sfxVolume: 0.3,
    setMusicOn: vi.fn(), setSfxOn: vi.fn(),
    setMusicVolume: vi.fn(), setSfxVolume: vi.fn(),
    previewChime: vi.fn(),
  };
  useSound.mockReturnValue(sound);
});

function setup() {
  const onClose = vi.fn();
  render(<SoundSheet onClose={onClose} />);
  return { onClose, user: userEvent.setup() };
}

describe('SoundSheet', () => {
  it('opens as a modal dialog titled Sound', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    setup();
    expect(showModal).toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Sound' })).toBeInTheDocument();
    expect(screen.getByText('Saved on this phone.')).toBeInTheDocument();
    showModal.mockRestore();
  });

  it('shows each toggle state with aria-pressed', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Music' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Sound effects' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('toggles music and sound effects', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Music' }));
    expect(sound.setMusicOn).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole('button', { name: 'Sound effects' }));
    expect(sound.setSfxOn).toHaveBeenCalledWith(true);
  });

  it('shows volume as a percent, keeping the level when a sound is off', () => {
    setup();
    expect(screen.getByRole('slider', { name: 'Music volume' })).toHaveValue('70');
    expect(screen.getByRole('slider', { name: 'Music volume' })).toHaveAttribute('aria-valuetext', '70%');
    expect(screen.getByRole('slider', { name: 'Sound effects volume' })).toHaveAttribute('aria-valuetext', 'Off, 30%');
  });

  it('converts slider percent back to a 0-1 volume', () => {
    setup();
    fireEvent.change(screen.getByRole('slider', { name: 'Music volume' }), { target: { value: '50' } });
    expect(sound.setMusicVolume).toHaveBeenCalledWith(0.5);
    fireEvent.change(screen.getByRole('slider', { name: 'Sound effects volume' }), { target: { value: '100' } });
    expect(sound.setSfxVolume).toHaveBeenCalledWith(1);
  });

  it('previews the chime when the effects slider is released', () => {
    setup();
    const slider = screen.getByRole('slider', { name: 'Sound effects volume' });
    fireEvent.pointerUp(slider);
    expect(sound.previewChime).toHaveBeenCalledTimes(1);
    fireEvent.keyUp(slider, { key: 'ArrowRight' });
    expect(sound.previewChime).toHaveBeenCalledTimes(2);
  });

  it('does not preview for non-slider keys or the music slider', () => {
    setup();
    fireEvent.keyUp(screen.getByRole('slider', { name: 'Sound effects volume' }), { key: 'a' });
    fireEvent.pointerUp(screen.getByRole('slider', { name: 'Music volume' }));
    fireEvent.keyUp(screen.getByRole('slider', { name: 'Music volume' }), { key: 'ArrowLeft' });
    expect(sound.previewChime).not.toHaveBeenCalled();
  });

  it('closes with the Close button', async () => {
    const { onClose, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Esc (cancel event) without closing natively', () => {
    const { onClose } = setup();
    const cancel = new Event('cancel', { bubbles: false, cancelable: true });
    fireEvent(screen.getByRole('dialog'), cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a backdrop tap but not on a tap inside', async () => {
    const { onClose, user } = setup();
    await user.click(screen.getByText('Saved on this phone.'));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
