import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Ink, Segmented, TrendChart } from '../components/Charts';
import { EXERCISE_MAP } from '../data/exercises';
import { getProfile, getWorkouts } from '../utils/storage';
import {
  addDays, buildLifts, Lift, LiftSession, LiftSet, liftSummary, longDate, measured, sessionValue, shortDate, startOfDay,
} from '../utils/stats';
import { E1RM_REP_CAP } from '../utils/helpers';
import { Workout } from '../types';
import { Colors, Spacing, FontSize, BorderRadius } from '../theme/colors';

type ChartRange = 'quarter' | 'year' | 'all';
const CHART_RANGES: { key: ChartRange; label: string; days: number | null }[] = [
  { key: 'quarter', label: '3 mo', days: 91 },
  { key: 'year', label: 'Year', days: 365 },
  { key: 'all', label: 'All', days: null },
];

/** How many sessions the list shows before "Show all". */
const FIRST_SESSIONS = 15;

const trim = (n: number) => String(Math.round(n * 10) / 10).replace('-', '−');
const signed = (n: number) => (n > 0 ? `+${trim(n)}` : trim(n));
const percent = (n: number) => `${n > 0 ? '+' : ''}${Math.abs(n) < 10 ? trim(n) : Math.round(n)}%`;

function setText(s: LiftSet): string {
  const w = s.warmup ? 'W ' : '';
  if (s.reps > 0) return `${w}${s.weight === 0 ? 'BW' : trim(s.weight)} × ${s.reps}`;
  if (s.seconds && s.seconds > 0) return `${w}${Math.floor(s.seconds / 60)}:${String(Math.round(s.seconds % 60)).padStart(2, '0')}`;
  if (s.distance && s.distance > 0) return `${w}${s.distance >= 1000 ? `${(s.distance / 1000).toFixed(2)} km` : `${s.distance} m`}`;
  return `${w}${s.weight === 0 ? 'BW' : trim(s.weight)}`;
}

export function ExerciseHistoryScreen({ navigation, route }: any) {
  const { exerciseId, exerciseName } = route.params;
  const { width } = useWindowDimensions();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [unit, setUnit] = useState<'kg' | 'lbs'>('lbs');
  const [failed, setFailed] = useState<string | null>(null);
  const [range, setRange] = useState<ChartRange>('all');
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const [ws, profile] = await Promise.all([getWorkouts(), getProfile()]);
      setWorkouts(ws);
      setUnit(profile.weightUnit);
      setFailed(null);
    } catch (e: any) {
      setFailed(e?.message ?? "Couldn't read your saved workouts.");
    }
  }, []);

  useEffect(() => {
    load();
    return navigation?.addListener?.('focus', load);
  }, [load, navigation]);

  const lift: Lift | null = useMemo(() => {
    if (!workouts) return null;
    const mine = workouts.filter(w => (w.exercises ?? []).some(e => (e.exerciseId || e.exercise?.id) === exerciseId));
    return buildLifts(mine).find(l => l.exerciseId === exerciseId) ?? null;
  }, [workouts, exerciseId]);

  const summary = useMemo(() => (lift ? liftSummary(lift) : null), [lift]);

  const title = exerciseName ?? lift?.name ?? EXERCISE_MAP.get(exerciseId)?.name ?? '';
  const byWeight = lift?.mode === 'weight';
  const byHelp = lift?.mode === 'assisted';
  /** "82.5 kg" for a lift measured by weight, "−27 kg" for one with help, "12 reps" for one done with neither. */
  const amount = (v: number) => (byHelp && v === 0 ? 'No help' : byWeight || byHelp ? `${trim(v)} ${unit}` : `${trim(v)} ${v === 1 ? 'rep' : 'reps'}`);
  const value = (s: LiftSession) => sessionValue(lift!, s)!;

  const chartPoints = useMemo(() => {
    if (!lift) return [];
    const days = CHART_RANGES.find(r => r.key === range)?.days;
    const from = days ? addDays(startOfDay(new Date()), -days).getTime() : -Infinity;
    return measured(lift).filter(s => s.time >= from).map(s => ({ time: s.time, value: sessionValue(lift, s)! }));
  }, [lift, range]);

  const sessions = lift ? [...lift.sessions].reverse() : [];
  const shown = showAll ? sessions : sessions.slice(0, FIRST_SESSIONS);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
          <Ionicons name="arrow-back" size={28} color={Colors.text} />
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={2}>{title}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {failed ? (
          <Text style={styles.note}>{failed}</Text>
        ) : workouts === null ? null : !lift ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No history yet</Text>
            <Text style={styles.note}>Finish a workout with this exercise and its progress shows here.</Text>
          </View>
        ) : (
          <>
            {summary ? (
              <>
                {/* Where the lift is now */}
                <View style={styles.hero}>
                  <Text style={styles.kicker}>{byWeight ? 'Estimated 1RM' : byHelp ? 'Least help in a set' : 'Most reps in a set'}</Text>
                  <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
                    {amount(value(summary.latest))}
                  </Text>
                  <Text style={styles.heroFrom}>
                    {byWeight
                      ? `From ${trim(summary.latest.topWeight)} ${unit} × ${summary.latest.topReps} on ${longDate(summary.latest.date)}`
                      : byHelp
                      ? `For ${summary.latest.topLoadReps} rep${summary.latest.topLoadReps === 1 ? '' : 's'} on ${longDate(summary.latest.date)}`
                      : `On ${longDate(summary.latest.date)}`}
                  </Text>

                  {summary.previous ? (() => {
                    const diff = Math.round((value(summary.latest) - value(summary.previous)) * 10) / 10;
                    const base = value(summary.previous);
                    const moreReps = summary.latest.topLoadReps - summary.previous.topLoadReps;
                    return (
                      <Text style={styles.heroChange}>
                        {byHelp && base <= 0 && value(summary.latest) <= 0
                          ? diff !== 0
                            ? `${trim(Math.abs(diff))} ${unit} ${diff > 0 ? 'less' : 'more'} help than the session before.`
                            : `Same help as the session before${moreReps > 0 ? `, ${moreReps} more rep${moreReps === 1 ? '' : 's'}` : ''}.`
                          : diff === 0
                          ? 'Same as the session before.'
                          : `${diff > 0 ? 'Up' : 'Down'} ${amount(Math.abs(diff))}${byWeight && base > 0 ? ` (${percent((diff / base) * 100)})` : ''} on the session before.`}
                      </Text>
                    );
                  })() : (
                    <Text style={styles.heroChange}>First session logged.</Text>
                  )}
                  {summary.previous && (
                    <Text style={styles.heroBest}>
                      {summary.best === summary.latest
                        ? 'This is your best so far.'
                        : value(summary.best) === value(summary.latest)
                        ? `Equal to your best, first reached on ${shortDate(summary.best.date, true)}.`
                        : `Best so far: ${amount(value(summary.best))} on ${shortDate(summary.best.date, true)}.`}
                    </Text>
                  )}
                </View>

                {/* The line */}
                <View style={styles.section}>
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionTitle}>Over time</Text>
                    <View style={styles.rangePick}>
                      <Segmented options={CHART_RANGES} value={range} onChange={setRange} small />
                    </View>
                  </View>
                  {chartPoints.length === 0 ? (
                    <Text style={styles.note}>
                      No sessions in the last {range === 'quarter' ? '3 months' : 'year'}. Choose All to see the rest.
                    </Text>
                  ) : (
                    <>
                      <TrendChart points={chartPoints} width={width - Spacing.md * 2} />
                      <Text style={styles.caption}>
                        {byWeight ? `Each point is one session's best estimate, in ${unit}.`
                          : byHelp ? `Each point is one session's least help, in ${unit}. Up means less help.`
                          : "Each point is one session's best set."}
                        {chartPoints.length === 1 ? ' One session so far: the line starts with the next.' : ''}
                      </Text>
                    </>
                  )}
                </View>

                {/* How far it has come */}
                {summary.since.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Change</Text>
                    {summary.since.map(row => (
                      <View key={row.label} style={styles.sinceRow}>
                        <View style={styles.sinceLeft}>
                          <Text style={styles.sinceLabel}>Since {row.label.toLowerCase()}</Text>
                          <Text style={styles.sinceFrom}>
                            {amount(value(row.from))} on {shortDate(row.from.date, true)}
                          </Text>
                        </View>
                        <View style={styles.sinceRight}>
                          <Text style={styles.sinceDiff}>{row.diff === 0 ? 'Same' : `${signed(row.diff)}${byWeight || byHelp ? ` ${unit}` : ''}`}</Text>
                          {byWeight && row.pct !== null && row.diff !== 0 && (
                            <Text style={styles.sincePct}>{percent(row.pct)}</Text>
                          )}
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </>
            ) : (
              <Text style={styles.note}>
                No strength line for this one: its sets have no reps to measure. Every session is listed below.
              </Text>
            )}

            {/* Every session */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Sessions ({sessions.length})</Text>
              {shown.map(s => {
                const v = sessionValue(lift, s);
                return (
                  <Pressable
                    key={s.workoutId}
                    onPress={() => navigation.navigate('WorkoutDetail', { workoutId: s.workoutId })}
                    style={styles.sessionRow}
                  >
                    <View style={styles.sessionHead}>
                      <Text style={styles.sessionDate}>{longDate(s.date)}</Text>
                      {summary && s === summary.best && sessions.length > 1 && (
                        <View style={styles.tag}><Text style={styles.tagText}>Best</Text></View>
                      )}
                      <Text style={styles.sessionValue}>{v === null ? '' : amount(v)}</Text>
                    </View>
                    <Text style={styles.sessionSets}>{s.sets.map(setText).join('  ·  ')}</Text>
                  </Pressable>
                );
              })}
              {sessions.length > shown.length && (
                <Pressable onPress={() => setShowAll(true)} style={styles.moreBtn}>
                  <Text style={styles.moreText}>Show all {sessions.length} sessions</Text>
                </Pressable>
              )}
            </View>

            {byWeight && (
              <Text style={styles.footnote}>
                The estimate takes the best set of each session: weight × (1 + reps ÷ 30), counting no more than {E1RM_REP_CAP} reps.
                A single rep counts as the weight itself. Warm-ups are left out.
              </Text>
            )}
          </>
        )}
        <View style={{ height: 80 }} />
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

  empty: { paddingTop: Spacing.xxl, gap: Spacing.sm },
  emptyTitle: { color: Ink.fg, fontSize: FontSize.xl, fontWeight: '800' },
  note: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600', lineHeight: 20 },

  hero: { paddingBottom: Spacing.md },
  kicker: { color: Ink.soft, fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  heroValue: { color: Ink.fg, fontSize: 52, fontWeight: '900', marginTop: 2 },
  heroFrom: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600' },
  heroChange: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800', marginTop: Spacing.md },
  heroBest: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '600', marginTop: 2 },

  section: { borderTopWidth: 1, borderTopColor: Ink.rule, paddingTop: Spacing.md, paddingBottom: Spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm },
  sectionTitle: { color: Ink.fg, fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  rangePick: { width: 190 },
  caption: { color: Ink.soft, fontSize: 12, fontWeight: '600', marginTop: Spacing.xs },

  sinceRow: { flexDirection: 'row', alignItems: 'center', paddingTop: Spacing.sm + 2 },
  sinceLeft: { flex: 1 },
  sinceLabel: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '700' },
  sinceFrom: { color: Ink.soft, fontSize: 13, fontWeight: '600' },
  sinceRight: { alignItems: 'flex-end' },
  sinceDiff: { color: Ink.fg, fontSize: FontSize.lg, fontWeight: '900' },
  sincePct: { color: Ink.fg, fontSize: 13, fontWeight: '700' },

  sessionRow: { paddingVertical: Spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: Ink.rule },
  sessionHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  sessionDate: { flex: 1, color: Ink.fg, fontSize: FontSize.sm, fontWeight: '700' },
  sessionValue: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '900' },
  sessionSets: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600', marginTop: 2, lineHeight: 20 },
  tag: { backgroundColor: Ink.fg, borderRadius: BorderRadius.sm, paddingHorizontal: 6, paddingVertical: 1 },
  tagText: { color: Ink.bg, fontSize: 12, fontWeight: '900' },

  moreBtn: {
    marginTop: Spacing.md,
    borderWidth: 1.5,
    borderColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  moreText: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '800' },
  footnote: { color: Ink.soft, fontSize: 12, fontWeight: '600', lineHeight: 18, marginTop: Spacing.sm },
});
