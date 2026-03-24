import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import colors from '@/constants/colors';

export function LoadingScreen({ message = 'טוען...' }: { message?: string }) {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.skyBlue} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.cloudWhite,
    padding: 24,
  },
  text: {
    marginTop: 16,
    fontFamily: 'DMSans_400Regular',
    fontSize: 16,
    color: colors.graphiteMid,
  },
});
