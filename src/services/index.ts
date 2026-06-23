/**
 * Services barrel.
 *
 * Import the default api client for generic calls:
 *   import api from '@/services/api'
 *
 * Import named domain services as they are added:
 *   import { fetchRecentFlights } from '@/services/flights'
 *   import { fetchPermittedZones } from '@/services/airspace'
 */
export { default as api, ApiError } from './apiClient';
export type { ApiResponse } from './apiClient';
export {
  confirmFlight,
  createFlightCheck,
  getFlightCount,
  getFlightRecord,
  getFlightRecords,
  normalizeFlightLog,
  normalizeFlightRecord,
} from './flights';
