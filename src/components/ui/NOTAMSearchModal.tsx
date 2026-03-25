import React from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface Props { visible: boolean; onClose: () => void; }

export function NOTAMSearchModal({ visible, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="slide"
      transparent onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={s.overlay}>
          <TouchableWithoutFeedback>
            <View style={s.sheet}>

              <View style={s.header}>
                <TouchableOpacity onPress={onClose} style={s.closeBtn}>
                  <Ionicons name="close" size={20} color="#94A3B8" />
                </TouchableOpacity>
                <Text style={s.title}>חיפוש NOTAM</Text>
                <View style={s.titleIcon}>
                  <Ionicons name="notifications" size={20} color="#94A3B8" />
                </View>
              </View>

              <View style={s.unavailableBox}>
                <Ionicons name="construct-outline" size={36} color="#94A3B8" style={s.unavailableIcon} />
                <Text style={s.unavailableTitle}>חיפוש NOTAM אינו זמין כעת</Text>
                <Text style={s.unavailableBody}>
                  פונקציה זו תתוסף בגרסה עתידית.{'\n'}
                  לבדיקת NOTAMs פעילים, בקר ב-caai.gov.il ישירות.
                </Text>
              </View>

            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 40 },
  header: { flexDirection: 'row-reverse', alignItems: 'center', marginBottom: 24, gap: 10 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'DMSans_700Bold', fontSize: 18, color: '#1E293B', flex: 1, textAlign: 'right' },
  titleIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  unavailableBox: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 12 },
  unavailableIcon: { marginBottom: 4 },
  unavailableTitle: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: '#475569', textAlign: 'center' },
  unavailableBody: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: '#94A3B8', textAlign: 'center', lineHeight: 22 },
});
