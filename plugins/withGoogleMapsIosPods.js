const { withMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * react-native-maps 1.27.x dropped the standalone `react-native-google-maps`
 * podspec, but @expo/config-plugins (SDK 55) still injects it into the Podfile
 * whenever `ios.config.googleMapsApiKey` is set, which breaks `pod install`.
 *
 * The current react-native-maps podspec exposes Google Maps through its
 * `Google` subspec. This plugin runs as a `finalized` iOS mod (after Expo has
 * written the Podfile) and swaps the obsolete pod line for that subspec. It is
 * a no-op if the obsolete line is absent, so it stays safe across Expo upgrades.
 */
const withGoogleMapsIosPods = (config) => {
  return withMod(config, {
    platform: 'ios',
    mod: 'finalized',
    action: async (config) => {
      const podfilePath = path.join(
        config.modRequest.platformProjectRoot,
        'Podfile'
      );
      let contents = fs.readFileSync(podfilePath, 'utf8');
      const obsoletePod = /^[ \t]*pod 'react-native-google-maps'.*$\n?/m;
      if (obsoletePod.test(contents)) {
        contents = contents.replace(
          obsoletePod,
          "  pod 'react-native-maps/Google', :path => '../node_modules/react-native-maps'\n"
        );
        fs.writeFileSync(podfilePath, contents);
      }
      return config;
    },
  });
};

module.exports = withGoogleMapsIosPods;
