import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Ink, Segmented } from '../components/Charts';
import { getProfile, getWorkouts } from '../utils/storage';
import { CSV, saveToPhone, shareFile } from '../utils/export';
import { EXPORT_KINDS, exportChoices, ExportKind, exportWorkoutsCSV } from '../utils/exportWorkouts';
import { Workout } from '../types';
import { Colors, Spacing, FontSize, BorderRadius } from '../theme/colors';

// Pick how much, turn to the one wanted, then save it or share it.

/** What was last chosen, kept for as long as the app stays open. */
const remembered: { kind: ExportKind } = { kind: 'month' };

export function ExportScreen({ navigation, route }: any) {
  /** Set when opened from a session's own page: starts on that session. */
  const workoutId: string | undefined = route.params?.workoutId;
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [startOfWeek, setStartOfWeek] = useState<0 | 1>(1);
  const [kind, setKind] = useState<ExportKind>(workoutId ? 'session' : remembered.kind);
  const [key, setKey] = useState<string | null>(workoutId ?? null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getWorkouts(), getProfile()])
      .then(([ws, p]) => { setStartOfWeek(p.startOfWeek ?? 1); setWorkouts(ws); })
      .catch(e => setMessage(e?.message ?? "Couldn't read your saved workouts."));
  }, []);

  const choices = useMemo(() => exportChoices(workouts ?? [], kind, startOfWeek), [workouts, kind, startOfWeek]);
  // Newest first, so the newest is the one on show until another is turned to.
  const index = Math.max(0, choices.findIndex(c => c.key === key));
  const choice = choices[index];

  const pickKind = (k: ExportKind) => { remembered.kind = k; setKind(k); setKey(null); setMessage(null); };
  const turnTo = (i: number) => { setKey(choices[i].key); setMessage(null); };

  const run = async (work: (csv: string) => Promise<string | null>) => {
    if (busy || !choice) return;
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await work(exportWorkoutsCSV(choice.workouts)));
    } catch (e: any) {
      setMessage(`That didn't work. ${e?.message ?? 'The file could not be made.'}`);
    } finally {
      setBusy(false);
    }
  };

  const save = () => run(async csv => `Saved. It's in your Downloads folder as ${await saveToPhone(csv, choice.filename, CSV)}`);
  const share = () => run(async csv => { await shareFile(csv, choice.filename, CSV); return null; });

  const arrow = (to: number, icon: 'chevron-back' | 'chevron-forward', label: string) =>
    to >= 0 && to < choices.length ? (
      <Pressable onPress={() => turnTo(to)} style={styles.arrow} accessibilityRole="button" accessibilityLabel={label}>
        <Ionicons name={icon} size={30} color={Ink.fg} />
      </Pressable>
    ) : <View style={styles.arrow} />;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={28} color={Colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Export workouts</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Segmented options={EXPORT_KINDS} value={kind} onChange={pickKind} />

        {workouts === null ? null : !choice ? (
          <Text style={styles.note}>No workouts yet. Finish one and it can be exported here.</Text>
        ) : (
          <>
            <View style={styles.flipper}>
              {arrow(index + 1, 'chevron-back', 'Earlier')}
              <View style={styles.flipMid}>
                <Text style={styles.title} numberOfLines={2}>{choice.title}</Text>
                <Text style={styles.detail}>{choice.detail}</Text>
              </View>
              {arrow(index - 1, 'chevron-forward', 'Later')}
            </View>

            <Pressable onPress={save} disabled={busy} style={[styles.btn, styles.btnMain]} accessibilityRole="button">
              <Text style={[styles.btnText, styles.btnMainText]}>Save to phone</Text>
            </Pressable>
            <Pressable onPress={share} disabled={busy} style={styles.btn} accessibilityRole="button">
              <Text style={styles.btnText}>Share to Claude, email...</Text>
            </Pressable>
          </>
        )}
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Ink.rule,
  },
  topTitle: { flex: 1, color: Ink.fg, fontSize: FontSize.lg, fontWeight: '800' },
  content: { padding: Spacing.md },
  note: { color: Ink.soft, fontSize: FontSize.md, fontWeight: '600', lineHeight: 22, marginTop: Spacing.lg },

  flipper: { flexDirection: 'row', alignItems: 'center', marginVertical: Spacing.lg },
  arrow: { width: 48, height: 56, alignItems: 'center', justifyContent: 'center' },
  // Tall enough for a two-line name, so the buttons under it don't move when turning.
  flipMid: { flex: 1, minHeight: 84, alignItems: 'center', justifyContent: 'center' },
  title: { color: Ink.fg, fontSize: FontSize.xl, fontWeight: '900', textAlign: 'center', lineHeight: 28 },
  detail: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700', textAlign: 'center', marginTop: 4 },

  btn: {
    borderWidth: 1.5,
    borderColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: Spacing.sm + 4,
  },
  btnMain: { backgroundColor: Ink.fg },
  btnText: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800' },
  btnMainText: { color: Ink.bg },
  message: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '700', lineHeight: 22, marginTop: Spacing.xs },
});
