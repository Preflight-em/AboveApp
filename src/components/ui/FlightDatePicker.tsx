import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { addDays, isSameDay } from 'date-fns';

interface Props {
  selectedDate: Date;
  selectedHour: number;
  onDateChange: (date: Date) => void;
  onHourChange: (hour: number) => void;
}

export function FlightDatePicker({
  selectedDate,
  selectedHour,
  onDateChange,
  onHourChange,
}: Props) {
  const today = new Date();
  const days = Array.from({ length: 4 }, (_, i) => addDays(today, i));
  const hours = Array.from({ length: 17 }, (_, i) => i + 5);

  return (
    <View style={styles.container}>
      <Text style={styles.sectionLabel}>תאריך טיסה</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}
      >
        {days.map((day, i) => {
          const active = isSameDay(day, selectedDate);
          return (
            <TouchableOpacity
              key={i}
              style={[styles.dayChip, active && styles.chipActive]}
              onPress={() => onDateChange(day)}
            >
              <Text style={[styles.dayName, active && styles.textActive]}>
                {i === 0 ? 'היום' : i === 1 ? 'מחר' : day.toLocaleDateString('he-IL', { weekday: 'short' })}
              </Text>
              <Text style={[styles.dayNum, active && styles.textActiveSub]}>
                {day.toLocaleDateString('he-IL', { day: 'numeric', month: 'short' })}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <Text style={[styles.sectionLabel, { marginTop: 14 }]}>שעת המראה</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}
      >
        {hours.map((hour) => {
          const active = hour === selectedHour;
          return (
            <TouchableOpacity
              key={hour}
              style={[styles.hourChip, active && styles.chipActive]}
              onPress={() => onHourChange(hour)}
            >
              <Text style={[styles.hourText, active && styles.textActive]}>
                {String(hour).padStart(2, '0')}:00
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.summary}>
        <Ionicons name="calendar-outline" size={15} color="#0EA5E9" />
        <Text style={styles.summaryText}>
          {isSameDay(selectedDate, today)
            ? `היום בשעה ${String(selectedHour).padStart(2, '0')}:00`
            : `${selectedDate.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'short' })} בשעה ${String(selectedHour).padStart(2, '0')}:00`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 4 },
  sectionLabel: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 10,
    color: '#94A3B8',
    letterSpacing: 1.2,
    marginBottom: 8,
    textAlign: 'right',
  },
  dayChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    minWidth: 72,
  },
  hourChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#0EA5E9',
    borderColor: '#0EA5E9',
  },
  dayName: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 12,
    color: '#475569',
    textAlign: 'right',
  },
  dayNum: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    textAlign: 'right',
  },
  hourText: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: 13,
    color: '#475569',
  },
  textActive: { color: '#FFFFFF' },
  textActiveSub: { color: 'rgba(255,255,255,0.8)' },
  summary: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  summaryText: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 14,
    color: '#0EA5E9',
    textAlign: 'right',
    flex: 1,
  },
});
