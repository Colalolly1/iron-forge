import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, Pressable, TextInput, Alert, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarRow, BarRows, DayGrid, dayGridWeeks, Ink, Segmented, TrendChart } from '../components/Charts';
import { getMeasurements, getProfile, getWorkouts, saveMeasurement } from '../utils/storage';
import { formatDuration, formatNumber, generateId } from '../utils/helpers';
import { DAY_LETTERS } from '../utils/plan';
import {
  bucketPlan, buckets, buildLifts, byDate, liftProgress, LiftProgress, muscleRows, periodComparedWith,
  periodFor, periodTitle, RangeKey, RANGES, shortDate, strengthSummary, totalsBetween, trainingDays, weightChange,
  weightSeries,
} from '../utils/stats';
import { BodyMeasurement, UserProfile, Workout } from '../types';
import { Colors, Spacing, FontSize, BorderRadius } from '../theme/colors';

type Metric = 'sessions' | 'sets' | 'volume';
const METRICS: { key: Metric; label: string }[] = [
  { key: 'sessions', label: 'Sessions' },
  { key: 'sets', label: 'Sets' },
  { key: 'volume', label: 'Volume' },
];

/** Shorter names for the row of choices: five have to fit a narrow screen. */
const RANGE_CHOICES = RANGES.map(r => ({ key: r.key, label: r.key === 'quarter' ? '3 mo' : r.label }));

/** A space a line may not break at: keeps "9 up" in one piece. */
const NBSP = '\u00A0';

/** How many lifts are listed before "Show all". */
const FIRST_LIFTS = 6;

const trim = (n: number) => String(Math.round(n * 10) / 10);
const signed = (n: number) => (n > 0 ? `+${trim(n)}` : trim(n));
const percent = (n: number) => `${n > 0 ? '+' : ''}${Math.abs(n) < 10 ? trim(n) : Math.round(n)}%`;
/** A rate: whole when it is, one decimal when small. */
const rate = (n: number) => (n >= 10 || Number.isInteger(n) ? String(Math.round(n)) : n.toFixed(1));

/**
 * The largest type size up to `max` at which `text` fits `width` on one line.
 * Heavy digits run about 0.6 of their size wide; 0.62 leaves a little room.
 */
const fitSize = (text: string, width: number, max: number) =>
  Math.max(16, Math.min(max, Math.floor(width / (0.62 * Math.max(1, text.length)))));

/** "+18 (+15%)", "-3", "Same"; nothing when there is no earlier stretch to measure against. */
function delta(now: number, before: number | null, fmt: (n: number) => string = n => String(Math.round(n))): string {
  if (before === null) return '';
  const diff = now - before;
  if (Math.abs(diff) < 1e-9) return 'Same';
  const pct = before > 0 ? ` (${percent((diff / before) * 100)})` : '';
  return `${diff > 0 ? '+' : '-'}${fmt(Math.abs(diff))}${pct}`;
}

export function StatsScreen({ navigation }: any) {
  const { width } = useWindowDimensions();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [range, setRange] = useState<RangeKey>('month');
  const [metric, setMetric] = useState<Metric>('sessions');
  const [allLifts, setAllLifts] = useState(false);
  const [weightInput, setWeightInput] = useState('');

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

  const view = useMemo(() => {
    const period = periodFor(range, all);
    const totals = totalsBetween(all, period.start, period.end);
    // Totals are only set against the stretch before when the log covers that stretch.
    const before = period.comparable && period.prevStart ? totalsBetween(all, period.prevStart, period.start) : null;
    const progress = liftProgress(lifts, period);
    const plan = bucketPlan(period, startOfWeek);
    return {
      period,
      totals,
      before,
      progress,
      strength: strengthSummary(progress),
      plan,
      buckets: buckets(all, plan.unit, plan.count, startOfWeek),
      muscles: muscleRows(all, period),
    };
  }, [workouts, lifts, range, startOfWeek]);

  const contentWidth = width - Spacing.md * 2;
  // As many weeks of the days-trained grid as the screen has room for.
  const gridWeeks = dayGridWeeks(contentWidth);
  const days = useMemo(() => trainingDays(all, gridWeeks, startOfWeek), [workouts, gridWeeks, startOfWeek]);
  const weights = useMemo(() => weightSeries(measurements), [measurements]);
  const weight = useMemo(() => weightChange(weights, view.period), [weights, view.period]);

  const { period, totals, before, progress, strength, plan, muscles } = view;
  const weeksInPeriod = period.loggedDays / 7;
  const first = byDate(all)[0];
  // Half the page, less the tile's own padding and the frame around the four.
  const tileWidth = contentWidth / 2 - (Spacing.sm + 4) * 2 - 2;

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

  // ── Week by week (or month by month) ──
  const bucketValue = (b: (typeof view.buckets)[number]) =>
    metric === 'sessions' ? b.sessions : metric === 'sets' ? b.sets : b.volume;
  const bucketRows: BarRow[] = view.buckets.map(b => ({
    key: String(b.start.getTime()),
    label: b.label,
    value: bucketValue(b),
    text: metric === 'volume' ? formatNumber(b.volume) : String(bucketValue(b)),
    hollow: b.current,
  }));
  const weekly = plan.unit === 'week';
  const goalWeeks = view.buckets.filter(b => b.sessions >= goal).length;
  const currentName = plan.unit === 'week' ? 'this week' : plan.unit === 'month' ? 'this month' : plan.unit === 'quarter' ? 'this quarter' : 'this year';

  // ── Sets per muscle, as a weekly rate so every period reads on the same scale ──
  const muscleBars: BarRow[] = muscles.map(m => {
    const perWeek = m.sets / weeksInPeriod;
    return {
      key: m.key,
      label: m.label,
      value: perWeek,
      text: m.sets === 0 ? '0' : rate(Math.round(perWeek * 10) / 10),
      strong: !m.part,
      indent: m.part,
    };
  });

  const daysDone = days.flat().filter(d => !d.future);
  const dayLetters = Array.from({ length: 7 }, (_, i) => DAY_LETTERS[(startOfWeek + i) % 7]);
  const shownLifts = allLifts ? progress : progress.slice(0, FIRST_LIFTS);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* The one choice on this page stays in reach; everything under it scrolls. */}
      <View style={styles.header}>
        <Segmented options={RANGE_CHOICES} value={range} onChange={setRange} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {failed ? (
          <Text style={styles.note}>{failed}</Text>
        ) : workouts === null ? null : (
          <>
            {/* What is being looked at */}
            <View style={styles.periodHead}>
              <Text style={styles.periodTitle}>{periodTitle(period)}</Text>
              <Text style={styles.note}>
                {!first
                  ? 'No workouts yet. Finish one and your progress shows here.'
                  : period.comparable
                  ? `Changes are against ${periodComparedWith(period)}.`
                  : period.prevStart
                  ? `Your log starts ${shortDate(first.startTime, true)}: too recent to compare with ${periodComparedWith(period)}.`
                  : `Since ${shortDate(period.start, true)}.`}
              </Text>
            </View>

            {/* The four numbers */}
            <View style={styles.tiles}>
              <Tile
                width={tileWidth}
                label="Sessions"
                value={String(totals.sessions)}
                change={delta(totals.sessions, before ? before.sessions : null)}
                note={period.key === 'week' ? `Goal: ${goal}` : `${rate(Math.round((totals.sessions / weeksInPeriod) * 10) / 10)} a week · goal ${goal}`}
                style={[styles.tileLeft, styles.tileTop]}
              />
              <Tile
                width={tileWidth}
                label="Sets"
                value={String(totals.sets)}
                change={delta(totals.sets, before ? before.sets : null)}
                note={totals.sessions > 0 ? `${rate(Math.round((totals.sets / totals.sessions) * 10) / 10)} a session` : undefined}
                style={styles.tileTop}
              />
              <Tile
                width={tileWidth}
                label={`Volume (${unit})`}
                value={formatNumber(totals.volume)}
                change={delta(totals.volume, before ? before.volume : null, formatNumber)}
                note="weight × reps"
                style={styles.tileLeft}
              />
              <Tile
                width={tileWidth}
                label="Time"
                value={formatDuration(totals.minutes)}
                change={delta(totals.minutes, before ? before.minutes : null, formatDuration)}
                note={totals.sessions > 0 ? `${formatDuration(totals.minutes / totals.sessions)} a session` : undefined}
              />
            </View>

            {/* Strength */}
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Strength</Text>
                <Text style={styles.sectionAside}>estimated 1RM</Text>
              </View>
              {progress.length === 0 ? (
                <Text style={styles.note}>
                  {all.length === 0 ? 'Nothing logged yet.' : `No lifts logged in the ${periodTitle(period).toLowerCase()}.`}
                </Text>
              ) : (
                <>
                  {strength.avgPct !== null ? (
                    <>
                      <View style={styles.strengthHead}>
                        <Text style={styles.strengthValue}>{percent(strength.avgPct)}</Text>
                        <Text style={styles.strengthLabel}>average{'\n'}change</Text>
                      </View>
                      <Text style={styles.strengthText}>
                        {strength.compared} lift{strength.compared === 1 ? '' : 's'}:{' '}
                        {[
                          strength.up > 0 && `${strength.up} up`,
                          strength.same > 0 && `${strength.same} same`,
                          strength.down > 0 && `${strength.down} down`,
                          strength.records > 0 && `${strength.records} record${strength.records === 1 ? '' : 's'}`,
                        ].filter(Boolean).map(s => (s as string).replace(' ', NBSP)).join(' · ')}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.note}>
                      {period.prevStart
                        ? 'Nothing earlier to measure these against yet.'
                        : 'One session each so far: change shows from the second.'}
                    </Text>
                  )}
                  <Text style={styles.caption}>
                    {period.prevStart
                      ? `Each lift's best of the ${periodTitle(period).toLowerCase()} against its best of ${periodComparedWith(period)}, or its last session before then.`
                      : 'Latest session against the first, for each lift.'}
                  </Text>

                  <View style={styles.liftList}>
                    {shownLifts.map(row => (
                      <LiftRow
                        key={row.lift.exerciseId}
                        row={row}
                        unit={unit}
                        hasBefore={!!period.prevStart}
                        onPress={() => navigation.navigate('ExerciseHistory', {
                          exerciseId: row.lift.exerciseId,
                          exerciseName: row.lift.name,
                        })}
                      />
                    ))}
                  </View>
                  {progress.length > shownLifts.length && (
                    <Pressable onPress={() => setAllLifts(true)} style={styles.moreBtn}>
                      <Text style={styles.moreText}>Show all {progress.length} lifts</Text>
                    </Pressable>
                  )}
                </>
              )}
            </View>

            {/* Week by week */}
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>{plan.title}</Text>
                <View style={styles.metricPick}>
                  <Segmented options={METRICS} value={metric} onChange={setMetric} small />
                </View>
              </View>
              <BarRows
                rows={bucketRows}
                labelWidth={plan.unit === 'quarter' ? 92 : 58}
                textWidth={metric === 'volume' ? 52 : 30}
                mark={weekly && metric === 'sessions' ? goal : undefined}
              />
              <Text style={styles.caption}>
                The outlined bar is {currentName}, so far.
                {weekly && metric === 'sessions'
                  ? ` The notch is your goal of ${goal} a week: met in ${goalWeeks} of these ${view.buckets.length} weeks.`
                  : metric === 'volume' ? ` Volume in ${unit}.` : ''}
              </Text>
            </View>

            {/* Days trained */}
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Days trained</Text>
                <Text style={styles.sectionAside}>last {gridWeeks} weeks</Text>
              </View>
              <DayGrid weeks={days} dayLetters={dayLetters} />
              <Text style={styles.caption}>
                A square is a day you trained: {daysDone.filter(d => d.trained).length} of the last {daysDone.length} days.
              </Text>
            </View>

            {/* Sets per muscle */}
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Sets per muscle</Text>
                <Text style={styles.sectionAside}>{period.key === 'week' ? 'last 7 days' : 'a week'}</Text>
              </View>
              <BarRows rows={muscleBars} labelWidth={104} textWidth={36} />
              <Text style={styles.caption}>
                Working sets{period.key === 'week' ? '' : ', averaged per week'}. Each exercise counts for the muscle it mainly trains.
              </Text>
            </View>

            {/* Body weight */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Body weight</Text>
              {weight.latest ? (
                <View style={styles.weightHead}>
                  <Text style={styles.weightValue}>{trim(weight.latest.weight)} {unit}</Text>
                  <Text style={styles.note}>
                    on {shortDate(weight.latest.date, true)}
                    {weight.diff !== null && weight.from
                      ? `\n${weight.diff === 0 ? 'Same as' : `${signed(weight.diff)} ${unit} since`} ${shortDate(weight.from.date, true)}`
                      : ''}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.note, { marginTop: Spacing.sm }]}>No weigh-ins yet.</Text>
              )}
              {weight.points.length >= 2 && (
                <TrendChart
                  points={weight.points.map(p => ({ time: p.time, value: p.weight }))}
                  width={contentWidth}
                  height={170}
                />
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
              {weights.slice(-5).reverse().map(p => (
                <View key={p.id} style={styles.weighRow}>
                  <Text style={styles.weighDate}>{shortDate(p.date, true)}</Text>
                  <Text style={styles.weighValue}>{trim(p.weight)} {unit}</Text>
                </View>
              ))}
            </View>

            {first && period.key !== 'all' && new Date(first.startTime).getTime() < period.start.getTime() && (
              <Text style={styles.footnote}>
                Training logged since {shortDate(first.startTime, true)}. Choose All for the whole of it.
              </Text>
            )}
          </>
        )}
        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Tile({ width, label, value, change, note, style }: {
  /** Room for the text inside the tile. */
  width: number;
  label: string;
  value: string;
  /** Against the stretch before; empty when there is none. */
  change: string;
  note?: string;
  style?: any;
}) {
  return (
    <View style={[styles.tile, style]}>
      <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
      <Text style={[styles.tileValue, { fontSize: fitSize(value, width, 30) }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {change ? <Text style={styles.tileChange} numberOfLines={1} adjustsFontSizeToFit>{change}</Text> : null}
      {note ? <Text style={styles.tileNote} numberOfLines={1} adjustsFontSizeToFit>{note}</Text> : null}
    </View>
  );
}

function LiftRow({ row, unit, hasBefore, onPress }: {
  row: LiftProgress;
  unit: string;
  /** False for all time, where a lone session has nothing to compare with. */
  hasBefore: boolean;
  onPress: () => void;
}) {
  const byWeight = row.lift.mode === 'weight';
  const amount = byWeight ? `${trim(row.now)} ${unit}` : `${trim(row.now)} ${row.now === 1 ? 'rep' : 'reps'}`;
  return (
    <Pressable onPress={onPress} style={styles.liftRow}>
      <Text style={styles.liftName} numberOfLines={2}>{row.lift.name}</Text>
      <View style={styles.liftRight}>
        <View style={styles.liftValueRow}>
          {row.record && (
            <View style={styles.tag}><Text style={styles.tagText}>Record</Text></View>
          )}
          <Text style={styles.liftValue}>{amount}</Text>
        </View>
        {row.diff === null ? (
          <Text style={styles.liftNew}>{hasBefore ? 'First time' : '1 session'}</Text>
        ) : row.diff === 0 ? (
          <Text style={styles.liftChange}>Same</Text>
        ) : (
          <Text style={styles.liftChange}>
            {signed(row.diff)}{byWeight ? ` ${unit}` : ''}
            {byWeight && row.pct !== null ? `  ${percent(row.pct)}` : ''}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.sm },
  content: { paddingHorizontal: Spacing.md, paddingTop: Spacing.xs },

  periodHead: { paddingBottom: Spacing.md },
  periodTitle: { color: Ink.fg, fontSize: FontSize.xxl, fontWeight: '800' },
  note: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600', lineHeight: 20 },
  caption: { color: Ink.soft, fontSize: 12, fontWeight: '600', lineHeight: 17, marginTop: Spacing.sm },
  footnote: { color: Ink.soft, fontSize: 12, fontWeight: '600', lineHeight: 17, marginTop: Spacing.md },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: Ink.rule, borderRadius: BorderRadius.sm },
  tile: { width: '50%', paddingHorizontal: Spacing.sm + 4, paddingVertical: Spacing.sm + 2, minHeight: 104 },
  tileLeft: { borderRightWidth: 1, borderRightColor: Ink.rule },
  tileTop: { borderBottomWidth: 1, borderBottomColor: Ink.rule },
  tileLabel: { color: Ink.soft, fontSize: 13, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase' },
  tileValue: { color: Ink.fg, fontSize: 30, fontWeight: '900', lineHeight: 38 },
  tileChange: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '800' },
  tileNote: { color: Ink.soft, fontSize: 12, fontWeight: '600', marginTop: 1 },

  section: { borderTopWidth: 1, borderTopColor: Ink.rule, marginTop: Spacing.lg, paddingTop: Spacing.md },
  // Wraps: on a narrow screen what sits at the right drops under the title instead of squeezing it.
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: Spacing.sm,
    rowGap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  sectionTitle: { color: Ink.fg, fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  sectionAside: { color: Ink.soft, fontSize: 12, fontWeight: '700' },
  metricPick: { width: 196 },

  strengthHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm + 4 },
  strengthValue: { color: Ink.fg, fontSize: 40, fontWeight: '900', lineHeight: 48 },
  strengthLabel: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700', lineHeight: 18 },
  strengthText: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '700', lineHeight: 20, marginTop: 2 },

  liftList: { marginTop: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Ink.rule },
  // Name on the left; on the right the number, and under it how far it moved.
  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Ink.rule,
  },
  liftName: { flex: 1, color: Ink.fg, fontSize: FontSize.md, fontWeight: '700' },
  liftRight: { alignItems: 'flex-end' },
  liftValueRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liftValue: { color: Ink.fg, fontSize: FontSize.lg, fontWeight: '900' },
  liftChange: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '800' },
  liftNew: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700' },
  tag: { backgroundColor: Ink.fg, borderRadius: BorderRadius.sm, paddingHorizontal: 6, paddingVertical: 1 },
  tagText: { color: Ink.bg, fontSize: 12, fontWeight: '900' },

  moreBtn: {
    marginTop: Spacing.sm,
    borderWidth: 1.5,
    borderColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  moreText: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '800' },

  weightHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginTop: Spacing.sm, marginBottom: Spacing.sm },
  weightValue: { color: Ink.fg, fontSize: 30, fontWeight: '900' },
  logRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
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
  weighRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: Spacing.sm },
  weighDate: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600' },
  weighValue: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '800' },
});
