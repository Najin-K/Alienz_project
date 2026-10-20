/**
 * @file Role lookup for the game rules. Ids, names, teams, and summaries
 * come from shared/roles.js; the rulebook stays the source of truth for
 * how each role works.
 * @author Kevin Tran
 * @version 1.0
 */

import { ROLES, ROLE_INFO } from '../../../shared/roles.js';

export { ROLES };

/**
 * @param {string} roleId Role id.
 * @returns {import('../../../shared/roles.js').RoleText|undefined} The
 *   role, if it exists.
 */
export function getRole(roleId) {
  return ROLE_INFO[roleId];
}
