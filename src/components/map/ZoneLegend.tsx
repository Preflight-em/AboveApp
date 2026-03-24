import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const ITEMS = [
  { color: '#22C55E', label: 'מותר להטיס',      sub: "עד 120מ'",           icon: 'checkmark-circle' },
  { color: '#3B82F6', label: 'כטב"מ זעיר בלבד',  sub: "מתחת ל-250 גר'",    icon: 'navigate' },
  { color: '#7C3AED', label: 'אזורי LLU / LLP',   sub: 'תיאום נדרש',        icon: 'airplane' },
  { color: '#F59E0B', label: 'אזור מוגבל',        sub: 'אישור רת"א נדרש',   icon: 'warning' },
  { color: '#F97316', label: 'אזור מסוכן',        sub: 'LLD – סכנה פעילה',  icon: 'alert-circle' },
  { color: '#EF4444', label: 'אזור אסור',         sub: 'CTR / LLR',         icon: 'close-circle' },
];

export function ZoneLegend({ style }: { style?: any }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[s.wrap, style]}>
      <TouchableOpacity style={s.toggle} onPress={() => setOpen(v => !v)}>
        <Ionicons name={open ? 'chevron-down' : 'chevron-up'} size={14} color="#94A3B8" />
        <Text style={s.toggleLabel}>מקרא</Text>
        <Ionicons name="layers-outline" size={16} color="#0EA5E9" />
      </TouchableOpacity>
      {open && (
        <View style={s.body}>
          <View style={s.divider} />
          {ITEMS.map((item, i) => (
            <View key={i} style={s.row}>
              <View style={s.textCol}>
                <Text style={s.label}>{item.label}</Text>
                <Text style={s.sub}>{item.sub}</Text>
              </View>
              <View style={[s.badge, { backgroundColor: item.color + '20', borderColor: item.color + '60' }]}>
                <Ionicons name={item.icon as any} size={16} color={item.color} />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.10, shadowRadius: 8, elevation: 5, overflow: 'hidden', minWidth: 180 },
  toggle: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 11 },
  toggleLabel: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#1E293B', flex: 1, textAlign: 'right' },
  body: { paddingHorizontal: 14, paddingBottom: 12 },
  divider: { height: 1, backgroundColor: '#F1F5F9', marginBottom: 10 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 5 },
  textCol: { flex: 1, alignItems: 'flex-end' },
  label: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: '#1E293B' },
  sub: { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', marginTop: 1 },
  badge: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
