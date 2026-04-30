import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Platform } from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { readValidLocationUpdate } from '@/utils/location';

interface Props {
  onLocationChange?: (c: { latitude: number; longitude: number } | null) => void;
}

export function LocationToggle({ onLocationChange }: Props) {
  const [on,      setOn]      = useState(false);
  const [loading, setLoading] = useState(false);
  const [label,   setLabel]   = useState('מיקום כבוי');
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (on) {
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1.3, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 1,   duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ])).start();
    } else {
      pulse.stopAnimation();
      pulse.setValue(1);
    }
  }, [on]);

  const toggle = async () => {
    if (on) {
      setOn(false); setLabel('מיקום כבוי');
      onLocationChange?.(null); return;
    }
    setLoading(true); setLabel('מאתר...');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setLabel('גישה נדחתה'); return; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { coordinate, isValid } = readValidLocationUpdate(loc, 'location toggle');
      if (!isValid || !coordinate) { setLabel('מיקום לא תקין'); return; }
      setOn(true); setLabel('מיקום פעיל');
      onLocationChange?.(coordinate);
    } catch { setLabel('שגיאת מיקום'); }
    finally   { setLoading(false); }
  };

  return (
    <TouchableOpacity style={[s.btn, on && s.btnOn]} onPress={toggle}>
      <Text style={[s.label, on && s.labelOn]}>{loading ? 'מאתר...' : label}</Text>
      <Animated.View style={[s.iconWrap, on && s.iconWrapOn, { transform: [{ scale: pulse }] }]}>
        <Ionicons name={on ? 'locate' : 'locate-outline'} size={18} color={on ? '#fff' : '#0EA5E9'} />
      </Animated.View>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  btn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#EFF6FF', borderWidth: 1.5, borderColor: '#BAE6FD' },
  btnOn: { backgroundColor: '#0EA5E9', borderColor: '#0284C7' },
  label: { fontFamily: 'DMSans_500Medium', fontSize: 12, color: '#0EA5E9' },
  labelOn: { color: '#fff' },
  iconWrap: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  iconWrapOn: { backgroundColor: 'rgba(255,255,255,0.25)' },
});
