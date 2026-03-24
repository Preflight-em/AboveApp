/**
 * Core user type.
 *
 * TODO: When Supabase Auth is wired, extend this with a `supabaseId` field
 * and map it from the auth.users table.
 */
export interface User {
  id: string;
  name: string;
  email: string;
  licenseType: string;
  droneModel: string;
}
