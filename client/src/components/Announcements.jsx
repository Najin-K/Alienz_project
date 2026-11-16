/**
 * @file Public announcements in the game view: players who were kicked or
 * left, which everyone still in the game is told (rulebook "Lobby,
 * disconnects, and joining"). The server decides what to show and for how
 * long.
 *  
 * @version 1.0
 */

/**
 * @param {object} props Props.
 * @param {{ kind: string, text: string }[]} [props.items] Announcements.
 * @returns {import('react').ReactElement|null} One line each, or nothing.
 */
export default function Announcements({ items = [] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <>
      {items.map((item, index) => (
        <p key={index} className="message message-info" role="status">
          {item.text}
        </p>
      ))}
    </>
  );
}
