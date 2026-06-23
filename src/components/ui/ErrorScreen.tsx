import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

interface ErrorScreenProps {
  message: string;
  onRetry?: () => void;
  actionLabel?: string;
}

export function ErrorScreen({ message, onRetry, actionLabel = 'נסה שוב' }: ErrorScreenProps) {
  return (
    <View style={styles.container}>
      <Feather name="alert-circle" size={40} color={colors.unsafe} />
      <Text style={styles.message}>{message}</Text>
      {onRetry && (
        <TouchableOpacity onPress={onRetry} style={styles.button}>
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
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
  message: {
    marginTop: 16,
    fontFamily: 'DMSans_400Regular',
    fontSize: 16,
    color: colors.graphite,
    textAlign: 'center',
  },
  button: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 24,
    backgroundColor: colors.skyBlue,
    borderRadius: 12,
  },
  buttonText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 16,
    color: '#fff',
  },
});
