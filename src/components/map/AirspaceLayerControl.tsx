import React from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AirspaceZoneType } from '@/data/airspace/airspace.types';
import {
  AIRSPACE_CATEGORY_CONFIG,
  AIRSPACE_CATEGORY_PRIORITY,
} from '@/domain/airspace';

type Props = {
  visible: boolean;
  visibleZoneTypes: ReadonlySet<AirspaceZoneType>;
  onToggle: (zoneType: AirspaceZoneType) => void;
  onClose: () => void;
};

export function AirspaceLayerControl({
  visible,
  visibleZoneTypes,
  onToggle,
  onClose,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <View style={styles.header}>
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeButton}
                  accessibilityRole="button"
                  accessibilityLabel="סגירת בחירת שכבות"
                >
                  <Feather name="x" size={20} color="#64748B" />
                </TouchableOpacity>
                <Text style={styles.title}>שכבות מרחב אווירי</Text>
                <View style={styles.headerIcon}>
                  <Feather name="layers" size={19} color="#0EA5E9" />
                </View>
              </View>

              {AIRSPACE_CATEGORY_PRIORITY.map((zoneType) => {
                const display = AIRSPACE_CATEGORY_CONFIG[zoneType];
                const selected = visibleZoneTypes.has(zoneType);
                return (
                  <TouchableOpacity
                    key={zoneType}
                    style={[styles.row, !selected && styles.rowUnselected]}
                    onPress={() => onToggle(zoneType)}
                    activeOpacity={0.75}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${selected ? 'הסתר' : 'הצג'} ${display.label}`}
                  >
                    <View style={styles.rowText}>
                      <Text style={[styles.label, !selected && styles.textUnselected]}>
                        {display.label}
                      </Text>
                      <Text style={styles.code}>{zoneType}</Text>
                    </View>
                    <View
                      style={[
                        styles.colorIndicator,
                        {
                          borderColor: display.strokeColor,
                          backgroundColor: selected ? display.fillColor : 'transparent',
                        },
                      ]}
                    />
                    <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                      {selected && <Feather name="check" size={15} color="#FFFFFF" />}
                    </View>
                  </TouchableOpacity>
                );
              })}

              <View style={styles.notice}>
                <Feather name="info" size={14} color="#0369A1" />
                <Text style={styles.noticeText}>
                  הסינון משנה את תצוגת המפה בלבד ואינו משנה את בדיקת הטיסה.
                </Text>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'DMSans_700Bold',
    fontSize: 18,
    color: '#1E293B',
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    marginBottom: 9,
  },
  rowUnselected: {
    backgroundColor: '#FFFFFF',
    opacity: 0.68,
  },
  rowText: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'baseline',
    gap: 8,
  },
  label: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 15,
    color: '#1E293B',
  },
  textUnselected: { color: '#64748B' },
  code: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: 11,
    color: '#94A3B8',
  },
  colorIndicator: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#0EA5E9',
    borderColor: '#0EA5E9',
  },
  notice: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 6,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F0F9FF',
  },
  noticeText: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    lineHeight: 18,
    color: '#0369A1',
  },
});
