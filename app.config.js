const { expo } = require('./app.json');
const withGoogleMapsIosPods = require('./plugins/withGoogleMapsIosPods');

// A single Google Maps API key is used for both Android and iOS.
// `.env.local` exposes it as GOOGLE_MAPS_API_KEY; we also accept the
// EXPO_PUBLIC_GOOGLE_MAPS_API_KEY name as a fallback.
const googleMapsApiKey =
  process.env.GOOGLE_MAPS_API_KEY ?? process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

if (!googleMapsApiKey) {
  throw new Error('Missing GOOGLE_MAPS_API_KEY environment variable');
}

module.exports = withGoogleMapsIosPods({
  ...expo,

  ios: {
    ...expo.ios,
    config: {
      ...expo.ios?.config,
      googleMapsApiKey,
    },
  },

  android: {
    ...expo.android,
    config: {
      ...expo.android?.config,
      googleMaps: {
        ...expo.android?.config?.googleMaps,
        apiKey: googleMapsApiKey,
      },
    },
  },
});
