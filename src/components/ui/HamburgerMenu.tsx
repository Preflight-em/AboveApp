import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Animated,
  TouchableOpacity, Modal, Pressable, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { strings } from '@/constants/strings';

const ITEMS = [
  { icon: 'home-outline',               label: strings.tabs.home,     route: '/(tabs)/' },
  { icon: 'map-outline',                label: strings.tabs.planning, route: '/(tabs)/planning' },
  { icon: 'document-text-outline',      label: strings.tabs.log,      route: '/(tabs)/log' },
  { icon: 'person-outline',             label: strings.tabs.profile,  route: '/(tabs)/profile' },
  { icon: 'notifications-outline',      label: 'חיפוש NOTAM',         route: null, action: 'notam' },
];

interface Props { onNOTAMPress?: () => void; }

export function HamburgerMenu({ onNOTAMPress }: Props) {
  const [open, setOpen] = useState(false);
  const slide = useRef(new Animated.Value(-280)).current;
  const fade  = useRef(new Animated.Value(0)).current;
  const router = useRouter();

  const openMenu = () => {
    setOpen(true);
    Animated.parallel([
      Animated.spring(slide, { toValue: 0, tension: 80, friction: 12, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(fade,  { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' }),
    ]).start();
  };

  const closeMenu = (cb?: () => void) => {
    Animated.parallel([
      Animated.timing(slide, { toValue: -280, duration: 200, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(fade,  { toValue: 0,    duration: 200, useNativeDriver: Platform.OS !== 'web' }),
    ]).start(() => { setOpen(false); cb?.(); });
  };

  const handleItem = (item: typeof ITEMS[0]) => {
    closeMenu(() => {
      if (item.action === 'notam') onNOTAMPress?.();
      else if (item.route) router.push(item.route as any);
    });
  };

  return (
    <>
      <TouchableOpacity style={s.trigger} onPress={openMenu}>
        <Ionicons name="menu" size={24} color="#1E293B" />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="none"
        onRequestClose={() => closeMenu()}>
        <Animated.View style={[s.backdrop, { opacity: fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => closeMenu()} />
        </Animated.View>

        <Animated.View style={[s.drawer, { transform: [{ translateX: slide }] }]}>
          <View style={s.drawerHeader}>
            <TouchableOpacity onPress={() => closeMenu()}>
              <Ionicons name="close" size={22} color="#94A3B8" />
            </TouchableOpacity>
            <View style={s.logoRow}>
              <Text style={s.logoText}>Above</Text>
              <Ionicons name="airplane" size={20} color="#0EA5E9" />
            </View>
          </View>

          <View style={s.items}>
            {ITEMS.map((item, i) => (
              <TouchableOpacity key={i} style={s.item} onPress={() => handleItem(item)}>
                <Text style={s.itemLabel}>{item.label}</Text>
                <View style={s.itemIcon}>
                  <Ionicons name={item.icon as any} size={20} color="#0EA5E9" />
                </View>
              </TouchableOpacity>
            ))}
          </View>

          <View style={s.menuDisc}>
            <Text style={s.menuDiscText}>{strings.disclaimer}</Text>
          </View>
        </Animated.View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  trigger: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.5)' },
  drawer: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 280, backgroundColor: '#fff', shadowColor: '#000', shadowOffset: { width: -4, height: 0 }, shadowOpacity: 0.15, shadowRadius: 20, elevation: 20 },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  logoRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  logoText: { fontFamily: 'DMSans_700Bold', fontSize: 20, color: '#1E293B' },
  items: { paddingTop: 8 },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#F8FAFC' },
  itemLabel: { fontFamily: 'DMSans_500Medium', fontSize: 16, color: '#1E293B' },
  itemIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  menuDisc: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, backgroundColor: '#F8FAFC', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  menuDiscText: { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', textAlign: 'right', lineHeight: 16 },
});
