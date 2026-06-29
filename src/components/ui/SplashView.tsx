import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

/**
 * Full-screen splash that mirrors the native cold-launch splash (assets/splash.png).
 * Rendered while fonts + persisted stores are hydrating so there is no visual
 * gap between the native splash and the first app frame.
 */
export function SplashView() {
  return (
    <View style={styles.container}>
      <Image
        source={require('../../../assets/splash.png')}
        style={styles.image}
        resizeMode="cover"
        fadeDuration={0}
      />
    </View>
  );
}

// Matches app.json `splash.backgroundColor` and the native splash background.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#5C7088',
  },
  image: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
});

export default SplashView;
