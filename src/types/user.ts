/**
 * Core user type.
 *
 * `name` is kept for backward compatibility — it equals `${firstName} ${lastName}`.
 * New code should prefer firstName + lastName separately.
 *
 * TODO: When Supabase Auth is wired, add a `supabaseId` field and map from auth.users.
 */
export interface User {
  id: string;
  username?: string;
  firstName: string;
  lastName: string;
  name: string;                           // display name — equals `${firstName} ${lastName}`
  email: string;
  licenseType: string;
  droneModel: string;
  droneWeightGrams?: number | null;
  droneRegistrationNumber?: string | null;
}
