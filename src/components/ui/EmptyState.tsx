import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

interface EmptyStateProps {
  title?: string;
  message?: string;
}

export function EmptyState({ title = 'ריק', message = 'אין פריטים להצגה' }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Feather name="inbox" size={48} color={colors.graphiteLight} />
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: colors.cloudWhite,
  },
  title: {
    marginTop: 20,
    fontFamily: 'DMSans_700Bold',
    fontSize: 20,
    color: colors.graphite,
    textAlign: 'center',
  },
  text: {
    marginTop: 8,
    fontFamily: 'DMSans_400Regular',
    fontSize: 16,
    color: colors.graphiteMid,
    textAlign: 'center',
  },
});
