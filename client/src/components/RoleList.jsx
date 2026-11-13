/**
 * @file The game's public role list (rulebook "Setup": the role list is
 * public; nobody knows who holds which role).
 *  
 * @version 1.0
 */

/**
 * @param {object} props Props.
 * @param {{ id: string, name: string, copies: number }[]} props.roles
 *   Roles in the game.
 * @returns {import('react').ReactElement} The list.
 */
export default function RoleList({ roles }) {
  return (
    <div className="role-list">
      <ul className="role-list-items">
        {roles.map((role) => (
          <li key={role.id} className="role-list-item">
            <span>{role.name}</span>
            <span className="muted">×{role.copies}</span>
          </li>
        ))}
      </ul>
      <p className="muted role-list-note">
        Everyone else starts as a Civilian.
      </p>
    </div>
  );
}
