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
import type { AirspaceFeature } from '@/data/airspace/airspace.types';
import {
  getAirspaceCategoryDisplay,
  getAirspaceFeatureDiagnostic,
  getAirspaceZoneDetails,
  UNKNOWN_AIRSPACE_DISPLAY,
} from '@/domain/airspace';

type Props = {
  feature: AirspaceFeature | null;
  onClose: () => void;
};

export function AirspaceZoneDetails({ feature, onClose }: Props) {
  if (!feature) return null;

  const details = getAirspaceZoneDetails(feature);
  const display = getAirspaceCategoryDisplay(details.code) ?? UNKNOWN_AIRSPACE_DISPLAY;
  const diagnostic = __DEV__ ? getAirspaceFeatureDiagnostic(feature) : null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <View style={styles.header}>
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeButton}
                  accessibilityRole="button"
                  accessibilityLabel="סגירת פרטי האזור"
                >
                  <Feather name="x" size={20} color="#64748B" />
                </TouchableOpacity>
                <View style={styles.headingText}>
                  <Text style={styles.name}>{details.name}</Text>
                  <View style={styles.categoryRow}>
                    <View style={[styles.dot, { backgroundColor: display.strokeColor }]} />
                    <Text style={[styles.category, { color: display.strokeColor }]}>
                      {details.categoryLabel}
                    </Text>
                    <Text style={styles.code}>{details.code ?? 'לא מוכר'}</Text>
                  </View>
                </View>
              </View>

              {details.isZeroAltitudeProhibitedArea ? (
                <DetailRow icon="slash" label="סיווג" value={display.label} />
              ) : details.maxAltitude !== null ? (
                <DetailRow
                  icon="arrow-up"
                  label="גובה מרבי"
                  value={`${details.maxAltitude} מ׳`}
                />
              ) : null}
              <DetailRow icon="database" label="מקור" value={details.source} />
              {details.notes ? (
                <DetailRow icon="file-text" label="הערות" value={details.notes} />
              ) : null}
              {diagnostic ? (
                <View style={styles.diagnostic}>
                  <Text style={styles.diagnosticTitle}>נתוני פיתוח</Text>
                  <Text style={styles.diagnosticText}>
                    {`${diagnostic.id} · ${diagnostic.zoneType} · ${diagnostic.coordinateCount} נקודות`}
                  </Text>
                  <Text style={styles.diagnosticText}>
                    {`${diagnostic.boundingBox.minLatitude.toFixed(4)}–${diagnostic.boundingBox.maxLatitude.toFixed(4)} lat · ${diagnostic.boundingBox.minLongitude.toFixed(4)}–${diagnostic.boundingBox.maxLongitude.toFixed(4)} lon`}
                  </Text>
                </View>
              ) : null}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

function DetailRow({ icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailText}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
      <Feather name={icon} size={17} color="#64748B" />
    </View>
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
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
  },
  headingText: { flex: 1, alignItems: 'flex-end' },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    textAlign: 'right',
    fontFamily: 'DMSans_700Bold',
    fontSize: 20,
    color: '#1E293B',
  },
  categoryRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 7,
    marginTop: 6,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  category: { fontFamily: 'DMSans_700Bold', fontSize: 14 },
  code: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: 11,
    color: '#94A3B8',
  },
  detailRow: {
    minHeight: 54,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  detailText: { flex: 1, alignItems: 'flex-end' },
  detailLabel: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    color: '#94A3B8',
  },
  detailValue: {
    marginTop: 2,
    textAlign: 'right',
    fontFamily: 'DMSans_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: '#334155',
  },
  diagnostic: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  diagnosticTitle: {
    textAlign: 'right',
    fontFamily: 'DMSans_700Bold',
    fontSize: 11,
    color: '#64748B',
  },
  diagnosticText: {
    marginTop: 3,
    textAlign: 'right',
    fontFamily: 'SpaceMono_400Regular',
    fontSize: 10,
    lineHeight: 15,
    color: '#64748B',
  },
});
