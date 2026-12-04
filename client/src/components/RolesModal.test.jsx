import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NIGHT_ORDER, ROLE_INFO } from '../../../shared/roles.js';
import RolesModal from './RolesModal.jsx';

const firstRole = Object.values(ROLE_INFO)[0];
const roleList = [{ id: firstRole.id, name: firstRole.name, copies: 2 }];

function setup(list = roleList) {
  const onClose = vi.fn();
  render(<RolesModal roleList={list} onClose={onClose} />);
  return { onClose, user: userEvent.setup(), dialog: screen.getByRole('dialog', { name: 'Roles' }) };
}

describe('RolesModal', () => {
  it('opens as a modal dialog titled Roles and closes it on unmount', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close');
    const onClose = vi.fn();
    const { unmount } = render(<RolesModal roleList={roleList} onClose={onClose} />);
    expect(showModal).toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 2, name: 'Roles' })).toBeInTheDocument();
    unmount();
    expect(close).toHaveBeenCalled();
    showModal.mockRestore();
    close.mockRestore();
  });

  it('shows the public role list for this game', () => {
    const { dialog } = setup();
    const section = dialog.querySelector('.role-list');
    expect(section).toHaveTextContent(firstRole.name);
    expect(section).toHaveTextContent('×2');
    expect(screen.getByText('Converts with no special role are Regular Aliens.')).toBeInTheDocument();
  });

  it('shows a card for every role and highlights only roles in the game', () => {
    const { dialog } = setup();
    expect(dialog.querySelectorAll('li.role-info')).toHaveLength(Object.keys(ROLE_INFO).length);
    const highlighted = dialog.querySelectorAll('li.role-info.is-in-game');
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0]).toHaveTextContent(firstRole.name);
    expect(highlighted[0]).toHaveTextContent('In this game');
  });

  it('highlights nothing when the role list is empty', () => {
    const { dialog } = setup([]);
    expect(dialog.querySelectorAll('li.is-in-game')).toHaveLength(0);
  });

  it('groups roles by team', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Alien team' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Human team' })).toBeInTheDocument();
  });

  it('lists the night order', () => {
    const { dialog } = setup();
    expect(dialog.querySelector('.night-order').children).toHaveLength(NIGHT_ORDER.length);
    expect(screen.getByText(/A role can.t act on the night it.s handed out/)).toBeInTheDocument();
  });

  it('lists the rules', () => {
    const { dialog } = setup();
    expect(dialog.querySelectorAll('.rules-list > li').length).toBeGreaterThan(0);
    expect(screen.getByText(/Never show your screen/)).toBeInTheDocument();
  });

  it('closes with the Close button', async () => {
    const { onClose, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Esc without closing natively', () => {
    const { onClose, dialog } = setup();
    const cancel = new Event('cancel', { bubbles: false, cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a backdrop tap but not on content', async () => {
    const { onClose, user, dialog } = setup();
    await user.click(screen.getByRole('heading', { name: 'Night order' }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
