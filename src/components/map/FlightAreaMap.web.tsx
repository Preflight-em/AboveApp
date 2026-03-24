/**
 * FlightAreaMap — web fallback.
 *
 * react-native-maps is not available on web. Re-exports the grid-based
 * PlatformMap placeholder so the planning screen compiles on web.
 */
export { default } from './PlatformMap';
export type { Coordinate } from './PlatformMap';
export type { FlightAreaMapHandle } from './FlightAreaMap';
