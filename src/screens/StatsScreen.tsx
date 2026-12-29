import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, Pressable, TextInput, Alert, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Column, Columns, Ink, Segmented, TrendChart } from '../components/Charts';
import { getMeasurements, getProfile, getWorkouts, saveMeasurement } from '../utils/storage';
import { generateId } from '../utils/helpers';
import {
  buildLifts, LiftChange, liftChanges, periodFor, RangeKey, RANGES, sessionValue, sessionWeeks, shortDate,
  StrengthAnswer, strengthAnswer, weightChange, weightSeries,
} from '../utils/stats';
import { BodyMeasurement, UserProfile, Workout } from '../types';
import { Colors, Spacing, FontSize, BorderRadius } from '../theme/colors';

// One page, two questions: am I getting stronger, and am I showing up.
// Each is answered in a line of words first; what is under the line is the
// evidence, as a graph or as numbers, whichever was last asked for.

type ViewKind = 'graph' | 'numbers';
const VIEWS: { key: ViewKind; label: string }[] = [
  { key: 'graph', label: 'Graph' },
  { key: 'numbers', label: 'Numbers' },
];

/** The stretches offered here, shortest first. */
const RANGE_KEYS: RangeKey[] = ['week', 'month', 'quarter', 'all'];

/** What was last chosen, kept for as long as the app stays open. */
const remembered: { range: RangeKey; view: ViewKind; liftId: string | null } = {
  range: 'month',
  view: 'graph',
  liftId: null,
};

const trim = (n: number) => String(Math.round(n * 10) / 10).replace('-', '−');
const signed = (n: number) => (n > 0 ? `+${trim(n)}` : n < 0 ? `−${trim(-n)}` : '0');
/** A rate: whole when it is, one decimal otherwise. */
const rate = (n: number) => (Number.isInteger(Math.round(n * 10) / 10) ? String(Math.round(n)) : n.toFixed(1));

function periodWords(key: RangeKey, start: Date): string {
  switch (key) {
    case 'week': return 'Last 7 days';
    case 'month': return 'Last 30 days';
    case 'quarter': return 'Last 3 months';
    case 'year': return 'Last 12 months';
    default: return `Since ${shortDate(start, true)}`;
  }
}

function answerWords(a: StrengthAnswer): string {
  if (a.compared === 0) return 'Nothing to compare yet';
  return `Up on ${a.up} of ${a.compared} lift${a.compared === 1 ? '' : 's'}`;
}

/** The lifts the answer leaves out, so that it and the list add up. */
function onceWords(a: StrengthAnswer): string {
  if (a.once === 0) return '';
  return a.compared === 0 ? ' · each lift done once' : ` · ${a.once} more done once`;
}

/**
 * "67.5 kg", or "12 reps" for a lift done without weight. An assisted lift
 * gives its help and the reps done with it: "−27 kg × 8".
 */
function amount(row: LiftChange, value: number, unit: string): string {
  if (row.lift.mode === 'assisted') {
    return `${value === 0 ? 'No help' : `${trim(value)} ${unit}`} × ${row.now.topLoadReps}`;
  }
  return row.lift.mode === 'weight' ? `${trim(value)} ${unit}` : `${trim(value)} ${value === 1 ? 'rep' : 'reps'}`;
}

/** "3 Nov"; with its year when that is not this one, so "since 22 Oct" is never taken for this year's. */
function dayWords(date: string | number): string {
  return shortDate(date, new Date(date).getFullYear() !== new Date().getFullYear());
}

/** "+5 since 3 Nov": how far something has moved, and from when. */
function movedWords(diff: number, from: string | number): string {
  return diff === 0 ? `Same as ${dayWords(from)}` : `${signed(diff)} since ${dayWords(from)}`;
}

function changeWords(row: LiftChange, unit: string): string {
  if (row.diff === null || !row.then) return row.isNew ? 'First session' : 'Done once in this time';
  // Help coming off, said as help: "+7" on a minus number is easy to misread.
  if (row.lift.mode === 'assisted' && row.nowValue <= 0 && row.thenValue! <= 0) {
    const from = dayWords(row.then.date);
    const reps = row.now.topLoadReps - row.then.topLoadReps;
    if (row.diff !== 0) return `${trim(Math.abs(row.diff))} ${unit} ${row.diff > 0 ? 'less' : 'more'} help since ${from}`;
    return reps > 0 ? `Same help, ${reps} more rep${reps === 1 ? '' : 's'} since ${from}` : `Same help as ${from}`;
  }
  return movedWords(row.diff, row.then.date);
}

export function StatsScreen({ navigation }: any) {
  const { width, height } = useWindowDimensions();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [range, setRangeState] = useState<RangeKey>(remembered.range);
  const [view, setViewState] = useState<ViewKind>(remembered.view);
  const [liftId, setLiftIdState] = useState<string | null>(remembered.liftId);
  const [weightInput, setWeightInput] = useState('');
  const scroll = useRef<ScrollView>(null);

  const setRange = (r: RangeKey) => { remembered.range = r; setRangeState(r); };
  const setView = (v: ViewKind) => { remembered.view = v; setViewState(v); };
  const setLiftId = (id: string) => { remembered.liftId = id; setLiftIdState(id); };

  const loadData = useCallback(async () => {
    try {
      const [ws, p, ms] = await Promise.all([getWorkouts(), getProfile(), getMeasurements()]);
      setWorkouts(ws);
      setProfile(p);
      setMeasurements(ms);
      setFailed(null);
    } catch (e: any) {
      setFailed(e?.message ?? "Couldn't read your saved workouts.");
    }
  }, []);

  useEffect(() => {
    loadData();
    return navigation?.addListener?.('focus', loadData);
  }, [loadData, navigation]);

  const unit = profile?.weightUnit ?? 'lbs';
  const startOfWeek = profile?.startOfWeek ?? 1;
  const goal = profile?.weeklyGoal ?? 3;
  const all = workouts ?? [];

  const lifts = useMemo(() => buildLifts(all), [workouts]);
  const period = useMemo(() => periodFor(range, all), [workouts, range]);
  const rows = useMemo(() => liftChanges(lifts, period), [lifts, period]);
  const answer = useMemo(() => strengthAnswer(rows), [rows]);
  const weeks = useMemo(() => sessionWeeks(all, period, goal, startOfWeek), [workouts, period, goal, startOfWeek]);
  const weights = useMemo(() => weightSeries(measurements), [measurements]);
  const weight = useMemo(() => weightChange(weights, period), [weights, period]);

  // The lift on show: the one last picked while it is in this stretch, else the biggest gain.
  const index = Math.max(0, rows.findIndex(r => r.lift.exerciseId === liftId));
  const row: LiftChange | undefined = rows[index];
  const flip = (step: number) => {
    if (rows.length > 0) setLiftId(rows[(index + step + rows.length) % rows.length].lift.exerciseId);
  };

  const contentWidth = width - Spacing.md * 2;
  // As tall as leaves the whole page on one screen of a tall phone; never too short to read.
  const chartHeight = Math.max(160, Math.min(230, height - 620));
  const rangeChoices = RANGE_KEYS.map(key => ({
    key,
    label: key === 'quarter' && width < 360 ? '3 mo' : RANGES.find(r => r.key === key)!.label,
  }));

  const columns: Column[] = weeks.bars.map(b => ({
    key: b.key,
    label: b.current && weeks.unit === 'week' ? 'This week' : b.label,
    value: b.value,
    text: weeks.unit === 'week' ? String(b.value) : rate(b.value),
    hollow: b.current,
  }));
  const sessionsWords = weeks.unit === 'month'
    ? `${rate(weeks.average)} a week on average`
    : range === 'week'
    ? `${weeks.thisWeek} of ${goal} this week`
    : `Hit ${goal} in ${weeks.hit} of ${weeks.bars.length} week${weeks.bars.length === 1 ? '' : 's'}`;

  const logWeight = async () => {
    const val = parseFloat(weightInput);
    if (!val || val <= 0) {
      Alert.alert('Invalid', 'Enter a valid weight.');
      return;
    }
    await saveMeasurement({ id: generateId(), date: new Date().toISOString(), weight: val });
    setWeightInput('');
    loadData();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Segmented options={rangeChoices} value={range} onChange={setRange} />
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {failed ? (
          <Text style={styles.note}>{failed}</Text>
        ) : workouts === null ? null : all.length === 0 ? (
          <Text style={styles.note}>No workouts yet. Finish one and your progress shows here.</Text>
        ) : (
          <>
            {/* Am I getting stronger? */}
            <View style={styles.blockHead}>
              <Text style={styles.blockTitle}>Strength</Text>
              <View style={styles.viewPick}>
                <Segmented options={VIEWS} value={view} onChange={setView} small />
              </View>
            </View>

            {!row ? (
              <>
                <Text style={styles.answer}>No lifts logged</Text>
                <Text style={styles.sub}>{periodWords(range, period.start)}</Text>
              </>
            ) : (
              <>
                <Text style={styles.answer}>{answerWords(answer)}</Text>
                <Text style={styles.sub}>
                  {periodWords(range, period.start)}{onceWords(answer)}
                  {view === 'numbers' ? ` · estimated 1RM in ${unit}` : ''}
                </Text>

                {view === 'graph' ? (
                  <>
                    <View style={styles.flipper}>
                      {rows.length > 1 ? (
                        <Pressable onPress={() => flip(-1)} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Previous lift">
                          <Ionicons name="chevron-back" size={30} color={Ink.fg} />
                        </Pressable>
                      ) : <View style={styles.arrow} />}
                      <View style={styles.flipMid}>
                        <Text style={styles.liftName} numberOfLines={2}>{row.lift.name}</Text>
                        <Text style={styles.liftCount}>
                          {index + 1} of {rows.length} · {row.lift.mode === 'weight' ? 'estimated 1RM' : row.lift.mode === 'assisted' ? 'least help in a set' : 'most reps in a set'}
                        </Text>
                      </View>
                      {rows.length > 1 ? (
                        <Pressable onPress={() => flip(1)} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Next lift">
                          <Ionicons name="chevron-forward" size={30} color={Ink.fg} />
                        </Pressable>
                      ) : <View style={styles.arrow} />}
                    </View>
                    <View style={styles.valueRow}>
                      <Text style={styles.value}>{amount(row, row.nowValue, unit)}</Text>
                      <Text style={styles.change}>{changeWords(row, unit)}</Text>
                    </View>
                    <TrendChart
                      points={row.points.map(s => ({ time: s.time, value: sessionValue(row.lift, s)! }))}
                      width={contentWidth}
                      height={chartHeight}
                    />
                  </>
                ) : (
                  <View style={styles.list}>
                    {rows.map(r => (
                      <Pressable
                        key={r.lift.exerciseId}
                        // A row opens that lift's graph.
                        onPress={() => { setLiftId(r.lift.exerciseId); setView('graph'); scroll.current?.scrollTo({ y: 0, animated: false }); }}
                        style={styles.row}
                      >
                        <Text style={styles.rowName} numberOfLines={1}>{r.lift.name}</Text>
                        <Text style={styles.rowPair}>
                          {r.thenValue === null ? trim(r.nowValue) : `${trim(r.thenValue)} → ${trim(r.nowValue)}`}
                          {r.lift.mode === 'reps' ? ' reps' : r.lift.mode === 'assisted' ? ' help' : ''}
                        </Text>
                        <Text style={styles.rowDiff}>
                          {r.diff === null ? (r.isNew ? 'new' : 'once') : r.diff === 0 ? 'same' : signed(r.diff)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </>
            )}

            {/* Am I showing up? */}
            <View style={[styles.blockHead, styles.blockLine]}>
              <Text style={styles.blockTitle}>Sessions a week</Text>
              <Text style={styles.aside}>- - -  goal {goal}</Text>
            </View>
            <Text style={styles.answerSmall}>{sessionsWords}</Text>
            <Columns columns={columns} width={contentWidth} height={150} goal={goal} />

            {/* Body weight: only for someone who weighs in. */}
            {weight.latest && (
              <>
                <View style={[styles.blockHead, styles.blockLine]}>
                  <Text style={styles.blockTitle}>Body weight</Text>
                </View>
                <View style={styles.valueRow}>
                  <Text style={styles.answerSmall}>{trim(weight.latest.weight)} {unit}</Text>
                  <Text style={styles.change}>
                    {weight.diff !== null && weight.from
                      ? movedWords(weight.diff, weight.from.date)
                      : `on ${dayWords(weight.latest.date)}`}
                  </Text>
                </View>
                {view === 'graph' ? (
                  weight.points.length >= 2 && (
                    <TrendChart
                      points={weight.points.map(p => ({ time: p.time, value: p.weight }))}
                      width={contentWidth}
                      height={160}
                    />
                  )
                ) : (
                  <View style={styles.list}>
                    {weights.slice(-5).reverse().map(p => (
                      <View key={p.id} style={styles.row}>
                        <Text style={styles.rowName}>{shortDate(p.date, true)}</Text>
                        <Text style={styles.rowDiff}>{trim(p.weight)}</Text>
                      </View>
                    ))}
                  </View>
                )}
                <View style={styles.logRow}>
                  <TextInput
                    style={styles.logInput}
                    value={weightInput}
                    onChangeText={t => setWeightInput(t.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                    placeholder={`Today's weight (${unit})`}
                    placeholderTextColor={Ink.rule}
                  />
                  <Pressable onPress={logWeight} style={styles.logBtn}>
                    <Text style={styles.logBtnText}>Log</Text>
                  </Pressable>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.xs },
  content: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.xl },
  note: { color: Ink.soft, fontSize: FontSize.md, fontWeight: '600', lineHeight: 22, marginTop: Spacing.md },

  // The name of a block, and beside it the one thing that can be chosen about it.
  blockHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginTop: Spacing.xs,
  },
  blockLine: { borderTopWidth: 1.5, borderTopColor: Ink.fg, marginTop: Spacing.md, paddingTop: Spacing.xs },
  blockTitle: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '800' },
  aside: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700' },
  viewPick: { width: 176 },

  // The answer, in words.
  answer: { color: Ink.fg, fontSize: 26, fontWeight: '900', lineHeight: 32 },
  answerSmall: { color: Ink.fg, fontSize: FontSize.xl, fontWeight: '900', lineHeight: 28 },
  sub: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700', marginTop: 2 },

  // One lift at a time, with an arrow each side to turn to the next.
  flipper: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.sm + 4 },
  arrow: { width: 48, height: 52, alignItems: 'center', justifyContent: 'center' },
  flipMid: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  liftName: { color: Ink.fg, fontSize: 19, fontWeight: '800', textAlign: 'center', lineHeight: 23 },
  liftCount: { color: Ink.soft, fontSize: FontSize.xs, fontWeight: '700', marginTop: 1 },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: Spacing.sm + 4,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  value: { color: Ink.fg, fontSize: FontSize.xxxl, fontWeight: '900', lineHeight: 40 },
  change: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800' },

  // Every lift as then → now.
  list: { marginTop: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Ink.rule },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 46,
    borderTopWidth: 1,
    borderTopColor: Ink.rule,
  },
  rowName: { flex: 1, color: Ink.fg, fontSize: FontSize.md, fontWeight: '700' },
  rowPair: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '600' },
  rowDiff: { minWidth: 54, textAlign: 'right', color: Ink.fg, fontSize: FontSize.md, fontWeight: '900' },

  logRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm + 4 },
  logInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1.5,
    borderColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    color: Ink.fg,
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  logBtn: {
    backgroundColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logBtnText: { color: Ink.bg, fontSize: FontSize.md, fontWeight: '900' },
});
