/**
 * Default export used by migrated UI components.
 *
 * Components call:
 *   import api from '@/services/api'
 *   const res = await api.get('/some/path')
 *   // res.data holds the result; res.error holds any failure
 *
 * This re-exports the shared apiClient so all components use the same
 * configured instance. Add domain-specific helpers in separate service
 * files (e.g. src/services/flights.ts, src/services/airspace.ts) and
 * import them alongside this default export.
 */
export { default, ApiError } from './apiClient';
export type { ApiResponse } from './apiClient';
