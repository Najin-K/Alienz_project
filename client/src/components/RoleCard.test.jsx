import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TEAMS } from '../../../shared/game.js';
import RoleCard from './RoleCard.jsx';

const baseMe = {
  role: { name: 'Civilian', summary: 'Find the Head Alien.' },
  team: TEAMS.HUMANS,
};

async function reveal() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /tap to see your role/i }));
}

describe('RoleCard', () => {
  it('hides the role until tapped', () => {
    render(<RoleCard me={baseMe} headIntel={null} />);
    expect(screen.queryByText('Civilian')).not.toBeInTheDocument();
    expect(screen.getByText('Tap to see your role')).toBeInTheDocument();
  });

  it('shows role name, team and summary once revealed', async () => {
    render(<RoleCard me={baseMe} headIntel={null} />);
    await reveal();
    expect(screen.getByText('Civilian')).toBeInTheDocument();
    expect(screen.getByText('Human team')).toBeInTheDocument();
    expect(screen.getByText('Find the Head Alien.')).toBeInTheDocument();
  });

  it('labels the alien team', async () => {
    render(<RoleCard me={{ ...baseMe, team: TEAMS.ALIENS }} headIntel={null} />);
    await reveal();
    expect(screen.getByText('Alien team')).toBeInTheDocument();
  });

  it('shows a twin, and notes when the twin left', async () => {
    const { unmount } = render(
      <RoleCard me={{ ...baseMe, twin: { name: 'Sam', left: false } }}
        headIntel={null} />,
    );
    await reveal();
    expect(screen.getByText('Your twin is Sam.')).toBeInTheDocument();
    unmount();

    render(
      <RoleCard me={{ ...baseMe, twin: { name: 'Sam', left: true } }}
        headIntel={null} />,
    );
    await reveal();
    expect(screen.getByText('Your twin, Sam, left the game.')).toBeInTheDocument();
  });

  it.each([
    [2, 'You carry an egg. It hatches in 2 nights, at the end of Night 4.'],
    [1, 'You carry an egg. It hatches in 1 night, at the end of Night 4.'],
    [0, 'You carry an egg. It hatches at the end of tonight.'],
  ])('describes an egg with %i nights left', async (nightsLeft, text) => {
    render(
      <RoleCard me={{ ...baseMe, egg: { nightsLeft, hatchRound: 4 } }}
        headIntel={null} />,
    );
    await reveal();
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('shows the hypnotized notice', async () => {
    render(<RoleCard me={{ ...baseMe, hypnotized: true }} headIntel={null} />);
    await reveal();
    expect(screen.getByText(/You are hypnotized/)).toBeInTheDocument();
  });

  it('shows no alien list for non-Head players', async () => {
    render(<RoleCard me={baseMe} headIntel={null} />);
    await reveal();
    expect(screen.queryByText(/Aliens:/)).not.toBeInTheDocument();
    expect(screen.queryByText('No other aliens yet.')).not.toBeInTheDocument();
  });

  it('shows the Head an empty alien list', async () => {
    render(<RoleCard me={baseMe} headIntel={[]} />);
    await reveal();
    expect(screen.getByText('No other aliens yet.')).toBeInTheDocument();
  });

  it('shows the Head the known aliens with their roles', async () => {
    const intel = [
      { name: 'Ava', role: { name: 'Hypnotist' } },
      { name: 'Bo', role: { name: 'Regular Alien' } },
    ];
    render(<RoleCard me={baseMe} headIntel={intel} />);
    await reveal();
    expect(
      screen.getByText('Aliens: Ava (Hypnotist), Bo (Regular Alien)'),
    ).toBeInTheDocument();
  });
});
