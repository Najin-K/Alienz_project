/**
 * @file Lobby player list: names, host badge, and who is reconnecting.
 * @author Kevin Tran
 * @version 1.0
 */

/**
 * @param {object} props Props.
 * @param {{ id: string, name: string, isHost: boolean,
 *   connected: boolean, isBot?: boolean, cleared?: boolean }[]}
 *   props.players Players in join order. "Cleared" means a vote missed on
 *   them, so they aren't the Head (rulebook Glossary).
 * @param {string|null} props.selfId This player's id, to mark "(you)".
 * @returns {import('react').ReactElement} The list.
 */
export default function PlayerList({ players, selfId }) {
  return (
    <ul className="player-list">
      {players.map((player) => (
        <li
          key={player.id}
          className={player.connected ? 'player-row' : 'player-row is-offline'}
        >
          <span className="player-name">
            {player.name}
            {player.id === selfId && (
              <span className="player-you"> (you)</span>
            )}
          </span>
          <span className="player-badges">
            {player.isBot && <span className="badge badge-muted">Bot</span>}
            {player.cleared && <span className="badge">Cleared</span>}
            {player.isHost && <span className="badge">Host</span>}
            {!player.connected && (
              <span className="badge badge-warning">Reconnecting</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
