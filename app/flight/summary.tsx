import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import FlightAreaMap from '@/components/map/FlightAreaMap';
import { ErrorScreen } from '@/components/ui/ErrorScreen';
import { ZoneBadge, type ZoneType } from '@/components/ui/ZoneBadge';
import {
  buildFlightSchedule,
  saveFlightOnce,
  updateSuccessfulSave,
} from '@/services/flightPersistence';
import { confirmFlight, createFlightCheck } from '@/services/flights';
import { fetchFlightExplanation } from '@/services/notebooklm';
import { useFlightStore } from '@/stores/flightStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useUserStore } from '@/stores/userStore';
import type {
  FlightParameterStatus,
  FlightRecord,
  RuntimeRiskLevel,
} from '@/types/flight';
import { confirmedAgainstRecommendationForLevel } from '@/utils/flightRecords';
import { toPersistedFlightStatus } from '@/utils/flightStatus';
import {
  buildCompactConditionItems,
  buildSummaryLocationDisplay,
  selectMainReason,
  verdictCopyForLevel,
  type SummaryConditionItem,
  type SummaryConditionKey,
} from '@/utils/summaryDisplay';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

const RESPONSIBILITIES = [
  'בדיקת מגבלות טיסה והנחיות באזור',
  'בדיקת אנשים, מבנים ומכשולים בסביבה',
  'שמירה על קשר עין עם הרחפן',
  'בדיקת מצב הרחפן, הסוללה והמדחפים',
  'וידוא האישורים הנדרשים',
  'בדיקה שהתנאים לא השתנו מאז ביצוע הבדיקה',
] as const;

const CONDITION_ICONS: Record<SummaryConditionKey, React.ComponentProps<typeof Feather>['name']> = {
  wind: 'wind',
  gusts: 'wind',
  rain: 'cloud-rain',
  cloud: 'cloud',
  visibility: 'eye',
  temperature: 'thermometer',
  regional: 'shield',
  humidity: 'droplet',
  windDirection: 'compass',
};

const STATUS_META: Record<FlightParameterStatus, {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  color: string;
  backgroundColor: string;
}> = {
  ok: {
    label: 'תקין',
    icon: 'check-circle',
    color: colors.safe,
    backgroundColor: colors.safeLight,
  },
  caution: {
    label: 'זהירות',
    icon: 'alert-triangle',
    color: colors.caution,
    backgroundColor: colors.cautionLight,
  },
  unsuitable: {
    label: 'לא מתאים',
    icon: 'x-circle',
    color: colors.unsafe,
    backgroundColor: colors.unsafeLight,
  },
  unavailable: {
    label: 'המידע לא התקבל',
    icon: 'help-circle',
    color: colors.graphiteMid,
    backgroundColor: colors.surfaceElevated,
  },
};

type SaveStatus = 'saving' | 'failed' | 'persisted';
type ConfirmationStatus = 'idle' | 'confirming' | 'failed' | 'confirmed';

function verdictStyleForLevel(level: RuntimeRiskLevel): {
  icon: React.ComponentProps<typeof Feather>['name'];
  color: string;
  backgroundColor: string;
} {
  switch (level) {
    case 'green':
      return {
        icon: 'check-circle',
        color: colors.safe,
        backgroundColor: colors.safeLight,
      };
    case 'yellow':
      return {
        icon: 'alert-triangle',
        color: colors.caution,
        backgroundColor: colors.cautionLight,
      };
    case 'red':
      return {
        icon: 'x-circle',
        color: colors.unsafe,
        backgroundColor: colors.unsafeLight,
      };
  }
}

function ConditionTile({ item, fullWidth }: { item: SummaryConditionItem; fullWidth: boolean }) {
  const status = item.status;
  const statusMeta = STATUS_META[status];
  // Surface the explanation only when it adds safety signal — an "ok" row needs
  // no extra paragraph, which keeps the list compact without hiding warnings.
  const explanation = status !== 'ok' ? item.message : '';

  return (
    <View
      style={[styles.conditionTile, fullWidth && styles.conditionTileFull]}
      accessible
      accessibilityLabel={`${item.label}, ${item.value}, ${statusMeta.label}`}
    >
      <View style={styles.conditionTopRow}>
        <View style={[styles.conditionIcon, { backgroundColor: statusMeta.backgroundColor }]}>
          <Feather name={CONDITION_ICONS[item.key]} size={16} color={statusMeta.color} />
        </View>
        <View
          style={[styles.statusPill, { backgroundColor: statusMeta.backgroundColor }]}
          accessibilityLabel={statusMeta.label}
        >
          <Feather name={statusMeta.icon} size={11} color={statusMeta.color} />
          {status !== 'ok' ? (
            <Text style={[styles.statusText, { color: statusMeta.color }]}>{statusMeta.label}</Text>
          ) : null}
        </View>
      </View>

      <Text style={styles.conditionLabel} numberOfLines={1}>{item.label}</Text>
      <Text style={styles.conditionValue} numberOfLines={1}>{item.value}</Text>
      {explanation ? <Text style={styles.conditionExplanation} numberOfLines={3}>{explanation}</Text> : null}
    </View>
  );
}

export default function SummaryScreen() {
  const data = useFlightStore((state) => state.currentAnalysis);
  const selectedDate = useFlightStore((state) => state.selectedDate);
  const selectedHour = useFlightStore((state) => state.selectedHour);
  const checkType = useFlightStore((state) => state.checkType);
  // Small-width devices (iPhone SE-class, ~320pt) can't fit two condition tiles
  // without the status pill text wrapping — fall back to a single column there.
  const { width } = useWindowDimensions();
  const singleColumnConditions = width < 360;
  const clearArea = useFlightStore((state) => state.clearArea);
  const clearAnalysis = useFlightStore((state) => state.clearAnalysis);
  const user = useUserStore((state) => state.user);

  const [explanation, setExplanation] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saving');
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<FlightRecord | null>(null);
  const [confirmationStatus, setConfirmationStatus] = useState<ConfirmationStatus>('idle');
  const [confirmationError, setConfirmationError] = useState<string | null>(null);
  const saveKeyRef = useRef<string | null>(null);
  const confirmationInFlightRef = useRef(false);

  const hasCompletedFirstCheck = useOnboardingStore((state) => state.hasCompletedFirstCheck);
  const markFirstCheckComplete = useOnboardingStore((state) => state.markFirstCheckComplete);

  useEffect(() => {
    if (!data) return;
    void fetchFlightExplanation({
      level: data.risk.level,
      reasons: data.risk.reasons,
    }).then(setExplanation);
  }, [data]);

  useEffect(() => {
    if (hasCompletedFirstCheck || !data || data.risk.level === 'red') return;
    const timer = setTimeout(markFirstCheckComplete, 900);
    return () => clearTimeout(timer);
  }, [data, hasCompletedFirstCheck, markFirstCheckComplete]);

  const saveCurrentCheck = useCallback(async () => {
    if (!data || !user || !selectedDate || selectedHour === null || !checkType) {
      setSaveStatus('failed');
      return;
    }

    const schedule = buildFlightSchedule(selectedDate, selectedHour, checkType);
    const persistedStatus = toPersistedFlightStatus(data.risk.level);
    const saveKey = [
      user.id,
      data.center.latitude.toFixed(5),
      data.center.longitude.toFixed(5),
      persistedStatus,
      schedule.checkType,
      schedule.flightDate.toISOString(),
      data.radius,
      data.risk.lastUpdatedAt ?? '',
    ].join('|');

    saveKeyRef.current = saveKey;
    setSaveStatus('saving');
    setSaveErrorMessage(null);

    const result = await saveFlightOnce(saveKey, () => createFlightCheck({
      userId: user.id,
      status: persistedStatus,
      checkType: schedule.checkType,
      centerLat: data.center.latitude,
      centerLon: data.center.longitude,
      radiusM: data.radius,
      locationName: data.weather.locationName || null,
      flightDate: schedule.flightDate.toISOString(),
      permittedAltitude: data.flightParams.recommendedAltitude ?? null,
      log: {
        schemaVersion: 1,
        parameters: data.parameters,
        weatherSnapshot: {
          temperature: data.weather.temperature,
          condition: data.weather.condition,
          windSpeed: data.weather.windSpeed,
          windDirection: data.weather.windDirection ?? null,
          windGust: data.weather.windGust ?? null,
          visibility: data.weather.visibility,
          humidity: data.weather.humidity ?? null,
          weatherAvailable: data.weather.weatherAvailable ?? true,
        },
        riskResult: {
          level: data.risk.level,
          reasons: data.risk.reasons,
          dataCompleteness: data.risk.dataCompleteness,
          airspaceCategory: data.airspaceCategory,
          ...(data.risk.kind === 'override'
            ? { triggeredOverride: data.risk.triggeredOverride }
            : { score: data.risk.score }),
        },
      },
    }));

    if (result.status === 'failed') {
      console.warn('[History] Auto-save failed:', result.error);
      setSaveErrorMessage(null);
      setSaveStatus('failed');
      return;
    }

    setSavedRecord(result.value);
    setSaveStatus('persisted');
    setSaveErrorMessage(null);
    setConfirmationError(null);
    setConfirmationStatus(result.value.flightConfirmed ? 'confirmed' : 'idle');
  }, [checkType, data, selectedDate, selectedHour, user]);

  useEffect(() => {
    void saveCurrentCheck();
  }, [saveCurrentCheck]);

  if (!data || !selectedDate || selectedHour === null || !checkType) {
    return (
      <ErrorScreen
        message="נתוני הבדיקה אינם זמינים. יש להתחיל בדיקה חדשה."
        actionLabel="חזרה למסך הבית"
        onRetry={() => {
          clearAnalysis();
          router.replace('/(tabs)');
        }}
      />
    );
  }

  const { risk, flightParams } = data;
  const mainReason = selectMainReason(data);
  const verdictCopy = verdictCopyForLevel(risk.level, mainReason);
  const verdict = verdictStyleForLevel(risk.level);
  const isRed = risk.level === 'red';

  const locationDisplay = buildSummaryLocationDisplay({
    data,
    selectedDate,
    selectedHour,
    checkType,
  });
  const conditionItems = buildCompactConditionItems(data);
  const showPartialBanner = risk.dataCompleteness === 'partial' && risk.kind !== 'override';
  const altitude = flightParams.recommendedAltitude ?? 0;
  const estMinutes = Math.ceil((flightParams.estimatedFlightTime ?? 1) / 60);
  const isConfirming = confirmationStatus === 'confirming';
  const isConfirmed = confirmationStatus === 'confirmed' || savedRecord?.flightConfirmed === true;
  const confirmationDisabled = saveStatus !== 'persisted' || !savedRecord?.id || isConfirming;
  const confirmationLabel = risk.level === 'green'
    ? 'אישור טיסה'
    : isRed ? 'ביצעתי טיסה למרות ההמלצה' : 'יצאתי לטיסה';
  // Post-confirmation copy — red is recorded honestly as "against recommendation".
  const successTitle = isRed ? 'הטיסה תועדה' : 'הטיסה תועדה בהצלחה';
  const successDescription = isRed
    ? 'הטיסה נשמרה כטיסה שבוצעה למרות ההמלצה.'
    : 'היא נוספה להיסטוריית הטיסות שלך.';

  const confirmPersistedFlight = async () => {
    if (
      saveStatus !== 'persisted'
      || !savedRecord?.id
      || savedRecord.flightConfirmed
      || confirmationInFlightRef.current
    ) return;

    confirmationInFlightRef.current = true;
    setConfirmationStatus('confirming');
    setConfirmationError(null);

    try {
      const confirmedRecord = await confirmFlight(savedRecord.id, {
        confirmedAgainstRecommendation: confirmedAgainstRecommendationForLevel(risk.level),
      });
      setSavedRecord(confirmedRecord);
      setConfirmationStatus('confirmed');
      if (saveKeyRef.current) updateSuccessfulSave(saveKeyRef.current, confirmedRecord);
    } catch (error) {
      console.warn('[Flights] Confirmation failed:', error);
      setConfirmationStatus('failed');
      setConfirmationError('לא הצלחנו לתעד את הטיסה. אפשר לנסות שוב.');
    } finally {
      confirmationInFlightRef.current = false;
    }
  };

  const handleConfirmationPress = () => {
    if (confirmationDisabled || isConfirmed) return;

    if (!isRed) {
      void confirmPersistedFlight();
      return;
    }

    Alert.alert(
      'תיעוד טיסה בניגוד להמלצה',
      'תוצאת הבדיקה הייתה ״אין לטוס בתנאים הנוכחיים״. האם לתעד שבכל זאת בוצעה טיסה?',
      [
        { text: 'ביטול', style: 'cancel' },
        { text: 'כן, תעד את הטיסה', style: 'destructive', onPress: () => void confirmPersistedFlight() },
      ],
      { cancelable: true },
    );
  };

  const handleNewCheck = () => {
    clearArea();
    clearAnalysis();
    router.replace('/(tabs)/planning');
  };

  // Post-confirmation navigation. These only move between existing screens —
  // they never create or confirm another record.
  const handleGoHome = () => {
    clearArea();
    clearAnalysis();
    router.replace('/(tabs)');
  };

  const handleViewConfirmedHistory = () => {
    clearArea();
    clearAnalysis();
    router.replace('/(tabs)/log?mode=confirmed');
  };

  return (
    <ScrollView
      style={[styles.container, { paddingTop: TOP_PAD }]}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="חזרה"
        >
          <Feather name="chevron-right" size={26} color={colors.graphite} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>תוצאת בדיקת טיסה</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View
        style={styles.locationCard}
        accessible
        accessibilityLabel={`${locationDisplay.eyebrow} ${locationDisplay.label}. ${locationDisplay.metadata}`}
      >
        <Text style={styles.locationEyebrow}>{locationDisplay.eyebrow}</Text>
        <View style={styles.locationMainRow}>
          <View style={styles.locationIconWrap}>
            <Feather name="map-pin" size={18} color={colors.navy} />
          </View>
          <Text style={styles.locationTitle} numberOfLines={2}>{locationDisplay.label}</Text>
        </View>
        <Text style={styles.locationMeta} numberOfLines={2}>{locationDisplay.metadata}</Text>
      </View>

      <View style={styles.mapPreview} pointerEvents="none">
        <FlightAreaMap
          style={{ flex: 1 }}
          initialRegion={{
            latitude: data.center.latitude,
            longitude: data.center.longitude,
            latitudeDelta: 0.02,
            longitudeDelta: 0.02,
          }}
          center={data.center}
          radius={data.radius}
          scrollEnabled={false}
          zoomEnabled={false}
        />
      </View>

      <View
        style={[
          styles.decisionHero,
          { backgroundColor: verdict.backgroundColor, borderColor: verdict.color },
        ]}
        accessible
        accessibilityLabel={`תוצאה כללית: ${verdictCopy.headline}. ${verdictCopy.support}`}
      >
        <View style={styles.verdictTopRow}>
          <View style={[styles.verdictIconWrap, { backgroundColor: colors.surface }]}>
            <Feather name={verdict.icon} size={28} color={verdict.color} />
          </View>
          <View style={styles.verdictTextGroup}>
            <Text style={[styles.verdictHeadline, { color: verdict.color }]}>{verdictCopy.headline}</Text>
            <Text style={styles.verdictSupport}>{verdictCopy.support}</Text>
          </View>
        </View>
        {risk.level === 'green' ? (
          <Text style={styles.altitudeLine}>{`גובה מומלץ עד ${altitude} מ׳`}</Text>
        ) : null}
        {isRed ? <Text style={styles.altitudeLine}>אין גובה מאושר לטיסה</Text> : null}
      </View>

      {data.airspaceCategory ? (
        <View style={styles.zoneBadgeWrapper}>
          <ZoneBadge zoneType={data.airspaceCategory as ZoneType} size="lg" />
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>הנתונים שנבדקו</Text>
        <View style={styles.conditionsGrid}>
          {conditionItems.map((item) => (
            <ConditionTile key={item.key} item={item} fullWidth={singleColumnConditions} />
          ))}
        </View>
      </View>

      <View style={styles.flightDetailsRow}>
        <View style={styles.flightDetail}>
          <Text style={styles.flightDetailValue}>{`${estMinutes} דק׳`}</Text>
          <Text style={styles.flightDetailLabel}>זמן משוער</Text>
        </View>
        {!isRed ? (
          <>
            <View style={styles.flightDetailDivider} />
            <View style={styles.flightDetail}>
              <Text style={styles.flightDetailValue}>{`${altitude} מ׳`}</Text>
              <Text style={styles.flightDetailLabel}>גובה מומלץ</Text>
            </View>
          </>
        ) : null}
      </View>

      {showPartialBanner ? (
        <View style={styles.partialBanner}>
          <Feather name="alert-triangle" size={16} color={colors.caution} />
          <Text style={styles.partialText}>
            ההערכה מבוססת על הנתונים הזמינים. חלק מהפרמטרים לא נבדקו.
          </Text>
        </View>
      ) : null}

      {explanation ? (
        <View style={styles.explanationCard}>
          <Text style={styles.explanationLabel}>הקשר נוסף — נוצר ב-AI</Text>
          <Text style={styles.explanationBody}>{explanation}</Text>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>מה נשאר באחריותך</Text>
        <View style={styles.responsibilityCard}>
          {RESPONSIBILITIES.map((item) => (
            <View key={item} style={styles.responsibilityRow}>
              <Feather name="check-square" size={17} color={colors.navyMid} />
              <Text style={styles.responsibilityText}>{item}</Text>
            </View>
          ))}
        </View>
        <View style={styles.disclaimerBanner}>
          <Feather name="info" size={15} color={colors.graphiteMid} />
          <Text style={styles.disclaimerText}>
            הנתונים מבוססים על המידע שהיה זמין בזמן הבדיקה. התנאים עשויים להשתנות, וההחלטה הסופית על ההמראה היא באחריות המטיס.
          </Text>
        </View>
      </View>

      <View style={styles.persistenceArea}>
        {saveStatus === 'saving' ? (
          <View style={styles.persistenceMessage} accessibilityLiveRegion="polite">
            <ActivityIndicator size="small" color={colors.navy} />
            <Text style={styles.persistenceMessageText}>שומר את תוצאות הבדיקה...</Text>
          </View>
        ) : null}

        {saveStatus === 'failed' ? (
          <View style={styles.saveErrorBox} accessibilityLiveRegion="assertive">
            <View style={styles.persistenceMessage}>
              <Feather name="alert-circle" size={17} color={colors.unsafe} />
              <Text style={styles.saveErrorText}>
                {saveErrorMessage ?? 'לא הצלחנו לשמור את תוצאות הבדיקה.'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.retrySaveButton}
              onPress={() => void saveCurrentCheck()}
              accessibilityRole="button"
              accessibilityLabel="נסה לשמור שוב"
            >
              <Text style={styles.retrySaveText}>נסה לשמור שוב</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {isConfirmed ? (
          <View
            style={[styles.successBox, isRed && styles.successBoxRed]}
            accessibilityLiveRegion="polite"
          >
            <Feather
              name={isRed ? 'alert-triangle' : 'check-circle'}
              size={30}
              color={isRed ? colors.unsafe : colors.safe}
            />
            <Text style={[styles.successTitle, isRed && styles.successTitleRed]}>
              {successTitle}
            </Text>
            <Text style={styles.successDescription}>{successDescription}</Text>

            <TouchableOpacity
              style={styles.homeButton}
              onPress={handleGoHome}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="חזרה למסך הבית"
            >
              <Feather name="home" size={18} color={colors.surface} />
              <Text style={styles.homeButtonText}>חזרה למסך הבית</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.historyButton}
              onPress={handleViewConfirmedHistory}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="צפייה בהיסטוריית הטיסות"
            >
              <Feather name="list" size={17} color={colors.navy} />
              <Text style={styles.historyButtonText}>צפייה בהיסטוריית הטיסות</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <TouchableOpacity
              style={[
                styles.confirmButton,
                isRed && styles.redConfirmButton,
                confirmationDisabled && styles.disabledButton,
              ]}
              onPress={handleConfirmationPress}
              disabled={confirmationDisabled}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={confirmationLabel}
              accessibilityState={{ disabled: confirmationDisabled, busy: isConfirming }}
            >
              {isConfirming ? <ActivityIndicator size="small" color={colors.surface} /> : null}
              <Text style={styles.confirmButtonText}>
                {isConfirming ? 'מתעד את הטיסה...' : confirmationLabel}
              </Text>
            </TouchableOpacity>
            {confirmationError ? (
              <Text style={styles.confirmationError} accessibilityLiveRegion="assertive">
                {confirmationError}
              </Text>
            ) : null}

            <TouchableOpacity
              style={styles.newCheckButton}
              onPress={handleNewCheck}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="בדיקה חדשה"
            >
              <Feather name="refresh-cw" size={17} color={colors.navy} />
              <Text style={styles.newCheckButtonText}>בדיקה חדשה</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingBottom: 44 },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backButton: { width: 36, height: 36, alignItems: 'flex-end', justifyContent: 'center' },
  headerTitle: {
    flex: 1,
    fontFamily: 'DMSans_700Bold',
    fontSize: 18,
    color: colors.graphite,
    textAlign: 'center',
  },
  headerSpacer: { width: 36 },
  locationCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  locationEyebrow: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 12,
    color: colors.graphiteLight,
    textAlign: 'right',
    marginBottom: 7,
  },
  locationMainRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 9,
  },
  locationIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.skyBlueLight,
    flexShrink: 0,
  },
  locationTitle: {
    flex: 1,
    fontFamily: 'DMSans_700Bold',
    fontSize: 20,
    lineHeight: 25,
    color: colors.graphite,
    textAlign: 'right',
  },
  locationMeta: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.graphiteMid,
    textAlign: 'right',
    marginTop: 8,
  },
  mapPreview: {
    height: 180,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  decisionHero: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
  },
  verdictTopRow: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 11,
  },
  verdictIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  verdictTextGroup: {
    flex: 1,
    minWidth: 0,
  },
  verdictHeadline: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 24,
    lineHeight: 29,
    textAlign: 'right',
  },
  verdictSupport: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.graphiteMid,
    textAlign: 'right',
    marginTop: 4,
  },
  altitudeLine: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 14,
    color: colors.graphite,
    textAlign: 'right',
    marginTop: 10,
  },
  zoneBadgeWrapper: { marginHorizontal: 16, marginBottom: 12 },
  section: { marginHorizontal: 16, marginBottom: 14 },
  sectionTitle: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 17,
    color: colors.graphite,
    textAlign: 'right',
    marginBottom: 8,
  },
  conditionsGrid: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: 8,
  },
  conditionTile: {
    width: '48.5%',
    minHeight: 104,
    padding: 11,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  conditionTileFull: {
    width: '100%',
    minHeight: 0,
  },
  conditionTopRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  conditionIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conditionLabel: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 14,
    color: colors.graphite,
    textAlign: 'right',
  },
  conditionValue: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 13,
    color: colors.graphite,
    textAlign: 'right',
    marginTop: 3,
  },
  statusPill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  statusText: { fontFamily: 'DMSans_500Medium', fontSize: 11 },
  conditionExplanation: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 11,
    lineHeight: 15,
    color: colors.graphiteMid,
    textAlign: 'right',
    marginTop: 4,
  },
  flightDetailsRow: {
    flexDirection: 'row-reverse',
    alignItems: 'stretch',
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  flightDetail: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  flightDetailValue: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 16,
    color: colors.graphite,
    textAlign: 'center',
  },
  flightDetailLabel: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 11,
    color: colors.graphiteLight,
    textAlign: 'center',
    marginTop: 3,
  },
  flightDetailDivider: { width: 1, backgroundColor: colors.border },
  partialBanner: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    backgroundColor: colors.cautionLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.caution,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  partialText: {
    flex: 1,
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    lineHeight: 18,
    color: colors.graphiteMid,
    textAlign: 'right',
  },
  explanationCard: {
    marginHorizontal: 16,
    marginBottom: 20,
    paddingRight: 14,
    borderRightWidth: 2,
    borderRightColor: colors.border,
  },
  explanationLabel: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 11,
    color: colors.graphiteLight,
    marginBottom: 7,
    textAlign: 'right',
  },
  explanationBody: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 13,
    lineHeight: 20,
    color: colors.graphiteMid,
    textAlign: 'right',
  },
  responsibilityCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  responsibilityRow: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 9,
  },
  responsibilityText: {
    flex: 1,
    fontFamily: 'DMSans_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.graphite,
    textAlign: 'right',
  },
  disclaimerBanner: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
    marginTop: 10,
  },
  disclaimerText: {
    flex: 1,
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    lineHeight: 18,
    color: colors.graphiteMid,
    textAlign: 'right',
  },
  persistenceArea: { paddingHorizontal: 16, gap: 10 },
  persistenceMessage: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  persistenceMessageText: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 13,
    color: colors.graphiteMid,
    textAlign: 'right',
  },
  saveErrorBox: {
    padding: 12,
    gap: 10,
    backgroundColor: colors.unsafeLight,
    borderRadius: 12,
  },
  saveErrorText: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 13,
    color: colors.unsafe,
    textAlign: 'right',
  },
  retrySaveButton: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6 },
  retrySaveText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 14,
    color: colors.navy,
  },
  confirmButton: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: colors.navy,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  redConfirmButton: { backgroundColor: colors.unsafe },
  disabledButton: { opacity: 0.45 },
  confirmButtonText: {
    flexShrink: 1,
    fontFamily: 'DMSans_700Bold',
    fontSize: 17,
    color: colors.surface,
    textAlign: 'center',
  },
  confirmationError: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 13,
    lineHeight: 19,
    color: colors.unsafe,
    textAlign: 'center',
  },
  successBox: {
    alignItems: 'center',
    gap: 8,
    padding: 18,
    borderRadius: 16,
    backgroundColor: colors.safeLight,
    borderWidth: 1,
    borderColor: colors.safe,
  },
  successBoxRed: {
    backgroundColor: colors.unsafeLight,
    borderColor: colors.unsafe,
  },
  successTitle: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 19,
    color: colors.safe,
    textAlign: 'center',
    marginTop: 2,
  },
  successTitleRed: { color: colors.unsafe },
  successDescription: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.graphiteMid,
    textAlign: 'center',
    marginBottom: 6,
  },
  homeButton: {
    alignSelf: 'stretch',
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: colors.navy,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  homeButtonText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 16,
    color: colors.surface,
  },
  historyButton: {
    alignSelf: 'stretch',
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.navy,
    backgroundColor: colors.surface,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  historyButtonText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 15,
    color: colors.navy,
  },
  newCheckButton: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.navy,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  newCheckButtonText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 16,
    color: colors.navy,
  },
});
