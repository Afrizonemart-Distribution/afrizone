/**
 * Which country a Partimer lives in, at sign-up (server: services/places.ts).
 * Live countries can be picked; the rest are listed as coming soon.
 */
import React, { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { request } from '../api/client';
import { obColors, obRadii } from '../onboarding/onboardingTheme';

interface Country {
  code: string;
  name: string;
  live: boolean;
}

export function CountryPicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [open, setOpen] = useState(false);
  const [countries, setCountries] = useState<Country[]>([]);

  useEffect(() => {
    request<{ countries: Country[] }>('/reference/places', { auth: false })
      .then((p) => setCountries(p.countries))
      .catch(() => setCountries([]));
  }, []);

  const live = countries.filter((c) => c.live);
  const soon = countries.filter((c) => !c.live).map((c) => c.name);
  const name = countries.find((c) => c.code === value)?.name ?? (value === 'NG' ? 'Nigeria' : value);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Country</Text>
      <Pressable onPress={() => setOpen(true)} style={styles.field} accessibilityRole="button" accessibilityLabel={`Country: ${name}. Change`}>
        <Text style={styles.value}>{name}</Text>
        <Text style={styles.change}>Change</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.title}>Where do you live?</Text>
            <FlatList
              data={live}
              keyExtractor={(c) => c.code}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.row}
                  onPress={() => {
                    onChange(item.code);
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={[styles.rowText, item.code === value && { fontFamily: 'PlusJakartaSans_700Bold' }]}>{item.name}</Text>
                </Pressable>
              )}
              ListFooterComponent={soon.length ? <Text style={styles.soon}>Coming soon: {soon.join(', ')}</Text> : null}
            />
            <Pressable onPress={() => setOpen(false)} style={styles.close} accessibilityRole="button">
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold', color: obColors.navy },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: obColors.line,
    borderRadius: obRadii.field,
    paddingHorizontal: 14,
    minHeight: 52,
    backgroundColor: obColors.white,
  },
  value: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 16, color: obColors.navy },
  change: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 13, color: obColors.goldDeep },
  backdrop: { flex: 1, backgroundColor: obColors.scrim, justifyContent: 'flex-end' },
  sheet: { backgroundColor: obColors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '80%' },
  title: { fontSize: 18, fontFamily: 'PlusJakartaSans_700Bold', color: obColors.navy, marginBottom: 8 },
  row: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: obColors.line },
  rowText: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 16, color: obColors.navy },
  soon: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, color: obColors.textMut, marginTop: 12 },
  close: { alignItems: 'center', paddingTop: 14 },
  closeText: { fontSize: 16, color: obColors.goldDeep, fontFamily: 'PlusJakartaSans_600SemiBold' },
});
