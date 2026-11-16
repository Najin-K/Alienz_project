/**
 * @file The player's secret role card, hidden behind TapToReveal. Shown on
 * every game screen. The Head's list of aliens and a twin's name live here
 * too, since they are secret.
 *  
 * @version 1.0
 */

import { TEAMS } from '../../../shared/game.js';
import TapToReveal from './TapToReveal.jsx';

const TEAM_LABELS = Object.freeze({
  [TEAMS.HUMANS]: 'Human team',
  [TEAMS.ALIENS]: 'Alien team',
});

/**
 * @param {object} props Props.
 * @param {object} props.me The viewer's own info from the game view.
 * @param {{ name: string, role: { name: string } }[]|null} props.headIntel
 *   Known aliens, for the Head only.
 * @returns {import('react').ReactElement} The card.
 */
export default function RoleCard({ me, headIntel }) {
  return (
    <TapToReveal revealLabel="Tap to see your role">
      <span className="role-card">
        <span className="role-name">{me.role.name}</span>
        <span className={`team-tag team-${me.team}`}>
          {TEAM_LABELS[me.team]}
        </span>
        <span className="role-summary">{me.role.summary}</span>
        {me.twin && (
          <span className="role-extra">
            {me.twin.left
              ? `Your twin, ${me.twin.name}, left the game.`
              : `Your twin is ${me.twin.name}.`}
          </span>
        )}
        {me.egg && (
          <span className="role-extra">
            {me.egg.nightsLeft > 0
              ? `You carry an egg. It hatches in ${me.egg.nightsLeft} `
                + `night${me.egg.nightsLeft === 1 ? '' : 's'}, at the end of `
                + `Night ${me.egg.hatchRound}.`
              : 'You carry an egg. It hatches at the end of tonight.'}
          </span>
        )}
        {me.hypnotized && (
          <span className="role-extra">
            You are hypnotized: your next vote copies someone else&apos;s.
          </span>
        )}
        {headIntel && (
          <span className="role-extra">
            {headIntel.length === 0
              ? 'No other aliens yet.'
              : `Aliens: ${headIntel
                .map((alien) => `${alien.name} (${alien.role.name})`)
                .join(', ')}`}
          </span>
        )}
      </span>
    </TapToReveal>
  );
}
