/**
 * @file A list of players to pick from, with large tap targets. Used for
 * night actions and votes. The parent decides what a tap does.
 *  
 * @version 1.0
 */

/**
 * @param {object} props Props.
 * @param {{ id: string, name: string }[]} props.players Choices.
 * @param {string[]} props.selectedIds Current picks.
 * @param {(playerId: string) => void} props.onPick Called with the tapped
 *   player.
 * @param {string} props.selectedLabel Badge on each current pick.
 * @param {string|null} [props.selfId] Marks "(you)" when listed.
 * @param {boolean} [props.disabled] Disables every choice.
 * @returns {import('react').ReactElement} The list.
 */
export default function PlayerPicker({
  players,
  selectedIds,
  onPick,
  selectedLabel,
  selfId = null,
  disabled = false,
}) {
  return (
    <ul className="picker">
      {players.map((player) => {
        const isSelected = selectedIds.includes(player.id);
        return (
          <li key={player.id}>
            <button
              type="button"
              className={isSelected ? 'picker-option is-selected'
                : 'picker-option'}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onPick(player.id)}
            >
              <span className="picker-name">
                {player.name}
                {player.id === selfId && (
                  <span className="player-you"> (you)</span>
                )}
              </span>
              {isSelected && <span className="badge">{selectedLabel}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
