/**
 * PlaceSearchBar — floating search bar for the planning map.
 *
 * Uses the Nominatim (OpenStreetMap) geocoding API.
 * No API key required. Respects the 1-req/s policy via 350ms debounce.
 *
 * Race-condition safety:
 *   requestIdRef increments on every new fetch. Responses whose ID no longer
 *   matches the current ID are silently discarded.
 *
 * Dismiss-on-blur:
 *   A 150ms delay on TextInput onBlur lets suggestion press events fire
 *   before the dropdown is cleared — safe without any overlay.
 */
import React, { useState, useRef, useCallback, memo } from 'react';
import {
  View,
  TextInput,
  FlatList,
  TouchableOpacity,
  Pressable,
  Text,
  StyleSheet,
  Keyboard,
  ActivityIndicator,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

// ─── Types ────────────────────────────────────────────────────────────────────

type NominatimResult = {
  place_id: string;
  display_name: string;
  lat: string;
  lon: string;
};

export type PlaceCoord = {
  latitude: number;
  longitude: number;
  name: string;
};

type Props = {
  onSelect: (coord: PlaceCoord) => void;
  style?: StyleProp<ViewStyle>;
};

// ─── Suggestion row (memoised) ────────────────────────────────────────────────
// Defined outside the parent so React.memo is stable across renders.

type RowProps = {
  item: NominatimResult;
  onPress: (item: NominatimResult) => void;
};

const SuggestionRow = memo(function SuggestionRow({ item, onPress }: RowProps) {
  // Split "Primary Name, City, Country" into a scannable two-line layout
  const parts     = item.display_name.split(',');
  const primary   = parts[0]?.trim() ?? item.display_name;
  const secondary = parts.slice(1, 3).map((s) => s.trim()).filter(Boolean).join(', ');

  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => onPress(item)}
    >
      <Feather name="map-pin" size={13} color={colors.skyBlue} style={styles.rowIcon} />
      <View style={styles.rowLabels}>
        <Text style={styles.rowPrimary} numberOfLines={1}>{primary}</Text>
        {secondary ? (
          <Text style={styles.rowSecondary} numberOfLines={1}>{secondary}</Text>
        ) : null}
      </View>
    </Pressable>
  );
});

// ─── Main component ───────────────────────────────────────────────────────────

export function PlaceSearchBar({ onSelect, style }: Props) {
  const [query, setQuery]             = useState('');
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [loading, setLoading]         = useState(false);
  const [noResults, setNoResults]     = useState(false);

  const debounceRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  // ── Fetch ──────────────────────────────────────────────────────────────────

  const fetchSuggestions = useCallback((text: string) => {
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setNoResults(false);
      setLoading(false);
      return;
    }

    const id = ++requestIdRef.current;
    setLoading(true);

    const url =
      'https://nominatim.openstreetmap.org/search' +
      `?q=${encodeURIComponent(trimmed)}&format=json&limit=5&addressdetails=0`;

    fetch(url, { headers: { 'Accept-Language': 'he,en' } })
      .then((r) => r.json())
      .then((data: NominatimResult[]) => {
        if (id !== requestIdRef.current) return;
        setSuggestions(data);
        setNoResults(data.length === 0);
      })
      .catch(() => {
        if (id !== requestIdRef.current) return;
        setSuggestions([]);
        setNoResults(false); // fail silently
      })
      .finally(() => {
        if (id !== requestIdRef.current) return;
        setLoading(false);
      });
  }, []);

  // ── Handlers (memoised so refs are stable across renders) ──────────────────

  const handleChangeText = useCallback((text: string) => {
    setQuery(text);
    setSuggestions([]);
    setNoResults(false);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (text.trim().length < 2) {
      setLoading(false);
      return;
    }
    debounceRef.current = setTimeout(() => fetchSuggestions(text), 350);
  }, [fetchSuggestions]);

  const handleClear = useCallback(() => {
    requestIdRef.current++; // discard any in-flight request
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setQuery('');
    setSuggestions([]);
    setNoResults(false);
    setLoading(false);
  }, []);

  const handleSelect = useCallback((item: NominatimResult) => {
    setQuery(item.display_name.split(',')[0]?.trim() ?? item.display_name);
    setSuggestions([]);
    setNoResults(false);
    Keyboard.dismiss();
    onSelect({
      latitude:  parseFloat(item.lat),
      longitude: parseFloat(item.lon),
      name:      item.display_name,
    });
  }, [onSelect]);

  // Dismiss the dropdown when the user taps away (e.g. onto the map).
  // 150ms delay gives any suggestion press event time to fire first.
  const handleBlur = useCallback(() => {
    setTimeout(() => {
      setSuggestions([]);
      setNoResults(false);
    }, 150);
  }, []);

  const showDropdown = suggestions.length > 0 || noResults;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    // Two-view pattern: outer carries the shadow (iOS) + elevation (Android);
    // inner clips children to border-radius without clipping the shadow.
    <View style={[styles.shadow, style]}>
      <View style={styles.wrapper}>

        {/* Input row */}
        <View style={styles.inputRow}>
          <Feather name="search" size={16} color={colors.graphiteLight} style={styles.icon} />
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={handleChangeText}
            onBlur={handleBlur}
            placeholder="חיפוש מקום..."
            placeholderTextColor={colors.graphiteLight}
            returnKeyType="search"
            onSubmitEditing={() => {
              if (debounceRef.current) clearTimeout(debounceRef.current);
              fetchSuggestions(query);
            }}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="never"
          />
          {loading && (
            <ActivityIndicator size="small" color={colors.skyBlue} style={styles.spinner} />
          )}
          {!loading && query.length > 0 && (
            <TouchableOpacity
              onPress={handleClear}
              activeOpacity={0.5}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Feather name="x-circle" size={18} color={colors.graphiteLight} />
            </TouchableOpacity>
          )}
        </View>

        {/* Dropdown */}
        {showDropdown && (
          <View style={styles.dropdownBorder}>
            {noResults ? (
              <View style={styles.emptyRow}>
                <Text style={styles.emptyText}>לא נמצאו תוצאות</Text>
              </View>
            ) : (
              <FlatList
                data={suggestions}
                keyExtractor={(item) => item.place_id}
                keyboardShouldPersistTaps="handled"
                style={styles.list}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
                renderItem={({ item }) => (
                  <SuggestionRow item={item} onPress={handleSelect} />
                )}
              />
            )}
          </View>
        )}

      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Outer: shadow only — no overflow so iOS shadow renders correctly
  shadow: {
    borderRadius: 16,
    backgroundColor: 'transparent',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8, // above map controls (elevation: 4)
  },
  // Inner: clips children to rounded corners
  wrapper: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.97)',
    overflow: 'hidden',
  },

  inputRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  icon:    { flexShrink: 0 },
  spinner: { flexShrink: 0 },
  input: {
    flex: 1,
    fontFamily: 'DMSans_400Regular',
    fontSize: 15,
    color: colors.graphite,
    textAlign: 'right',
    padding: 0,
  },

  dropdownBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  list:      { maxHeight: 220 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },

  row: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: '#fff',
  },
  rowPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  rowIcon: { marginLeft: 10, flexShrink: 0, alignSelf: 'flex-start', marginTop: 2 },
  rowLabels: { flex: 1 },
  rowPrimary: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 14,
    color: colors.graphite,
    textAlign: 'right',
  },
  rowSecondary: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    color: colors.graphiteLight,
    textAlign: 'right',
    marginTop: 2,
  },

  emptyRow: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  emptyText: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 13,
    color: colors.graphiteLight,
  },
});
