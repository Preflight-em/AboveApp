import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type ZoneType =
  | 'OPEN'
  | 'RESTRICTED'
  | 'DANGEROUS'
  | 'PROHIBITED'
  | 'LLU'
  | 'MICRO_ONLY';

const ZONE_CONFIG: Record<
  ZoneType,
  { label: string; sublabel: string; bg: string; border: string; text: string; icon: string; dot: string }
> = {
  OPEN: {
    label: 'מרחב אווירי פתוח',
    sublabel: 'אזור פתוח – ללא מגבלות ייחודיות',
    bg: '#F0FDF4',
    border: '#86EFAC',
    text: '#166534',
    icon: 'checkmark-circle',
    dot: '#22C55E',
  },
  RESTRICTED: {
    label: 'אזור מוגבל להטסה',
    sublabel: 'נדרש תיאום מראש',
    bg: '#FFFBEB',
    border: '#FCD34D',
    text: '#92400E',
    icon: 'warning',
    dot: '#F59E0B',
  },
  DANGEROUS: {
    label: 'אזור מסוכן להטסה',
    sublabel: 'נדרש אישור CAAI',
    bg: '#FFF7ED',
    border: '#FDBA74',
    text: '#9A3412',
    icon: 'alert-circle',
    dot: '#F97316',
  },
  PROHIBITED: {
    label: 'אזור אסור לטיסה',
    sublabel: 'טיסה אסורה לחלוטין',
    bg: '#FEF2F2',
    border: '#FCA5A5',
    text: '#991B1B',
    icon: 'close-circle',
    dot: '#EF4444',
  },
  LLU: {
    label: 'אזורי LLU',
    sublabel: 'אזור תעופה קלה – תיאום נדרש',
    bg: '#F5F3FF',
    border: '#C4B5FD',
    text: '#4C1D95',
    icon: 'airplane',
    dot: '#7C3AED',
  },
  MICRO_ONLY: {
    label: 'כטב"מ זעיר בלבד',
    sublabel: 'מותר לרחפנים מתחת ל-250 גרם',
    bg: '#EFF6FF',
    border: '#93C5FD',
    text: '#1E40AF',
    icon: 'navigate',
    dot: '#3B82F6',
  },
};

interface Props {
  zoneType: ZoneType;
  size?: 'sm' | 'md' | 'lg';
}

export function ZoneBadge({ zoneType, size = 'md' }: Props) {
  const cfg = ZONE_CONFIG[zoneType] ?? ZONE_CONFIG.OPEN;
  const isLg = size === 'lg';
  const isSm = size === 'sm';

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: cfg.bg,
          borderColor: cfg.border,
          padding: isLg ? 16 : isSm ? 6 : 12,
          borderRadius: isLg ? 16 : 10,
        },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: cfg.dot + '22' }]}>
        <Ionicons
          name={cfg.icon as any}
          size={isLg ? 24 : isSm ? 14 : 18}
          color={cfg.dot}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.label,
            { color: cfg.text, fontSize: isLg ? 17 : isSm ? 12 : 15 },
          ]}
        >
          {cfg.label}
        </Text>
        {!isSm && (
          <Text style={[styles.sublabel, { color: cfg.text + 'AA' }]}>
            {cfg.sublabel}
          </Text>
        )}
      </View>
      <View style={[styles.dot, { backgroundColor: cfg.dot }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    width: '100%',
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: 'DMSans_700Bold',
    letterSpacing: 0.1,
    textAlign: 'right',
  },
  sublabel: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    marginTop: 2,
    textAlign: 'right',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
