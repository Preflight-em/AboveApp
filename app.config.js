const { expo } = require('./app.json');

const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const iosGoogleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY ?? googleMapsApiKey;
const androidGoogleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY ?? googleMapsApiKey;

const existingPlugins = expo.plugins ?? [];
const pluginsWithoutMaps = existingPlugins.filter((plugin) => {
  const name = Array.isArray(plugin) ? plugin[0] : plugin;
  return name !== 'react-native-maps';
});
const mapsPluginConfig = {
  ...(iosGoogleMapsApiKey ? { iosGoogleMapsApiKey } : {}),
  ...(androidGoogleMapsApiKey ? { androidGoogleMapsApiKey } : {}),
};

module.exports = {
  ...expo,
  plugins: [
    ...pluginsWithoutMaps,
    ['react-native-maps', mapsPluginConfig],
  ],
};
