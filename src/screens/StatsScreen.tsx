import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BodyMap } from '../components/BodyMap';
import { Ink, Segmented, TrendChart } from '../components/Charts';
import type { Zone } from '../figure/draw';
import { getMeasurements, getProfile, getWorkouts } from '../utils/storage';
import { buildLifts, byDate, periodFor, sessionsThisWeek, shortDate, weightSeries } from '../utils/stats';
import {
  bestsIn, gainText, isLevel, LiftGain, PART_LABELS, PartGain, pctText, pickTarget, spanText, StrengthPart,
  StatsRange, STATS_RANGES, strengthReport, TAPE, tapeChange, targetGap, targetText,
} from '../utils/strength';
import { mostWorked, Worked, workedLately } from '../utils/worked';
import { MUSCLE_GROUP_LABELS } from '../data/exercises';
import { BodyMeasurement, MuscleGroup, UserProfile, Workout } from '../types';
import { useSynced } from '../sync/phone';
import { Colors, Spacing, FontSize, BorderRadius } from '../theme/colors';

// One page, one answer: how much stronger. Under it the line it came by, the
// one thing to beat next, and what the answer is made of: body parts, or
// every exercise. A tap goes one step closer each time. Beside those, the
// week's sets for each muscle, on the body and in a list.

type ViewKind = 'parts' | 'lifts' | 'sets';
const VIEWS: { key: ViewKind; label: string }[] = [
  { key: 'parts', label: 'Body parts' },
  { key: 'lifts', label: 'Exercises' },
  { key: 'sets', label: 'Sets' },
];

/** What was last chosen, kept for as long as the app stays open. */
const remembered: { range: StatsRange; view: ViewKind; open: StrengthPart | null } = {
  range: 'quarter',
  view: 'parts',
  open: null,
};

const zoneName = (z: Zone) => (z === 'shins' ? 'Shins' : MUSCLE_GROUP_LABELS[z as MuscleGroup]);
const trim = (n: number) => String(Math.round(n * 10) / 10).replace('-', '−');
const axisPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.round(Math.abs(v))}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function zoneText(w?: Worked): string {
  if (!w || (!w.main && !w.helped)) return w?.last ? `last trained ${shortDate(w.last, new Date(w.last).getFullYear() !== new Date().getFullYear())}` : 'not trained yet';
  if (!w.helped) return plural(w.main, 'set');
  return w.main ? `${plural(w.main, 'set')}, helped in ${w.helped} more` : `helped in ${plural(w.helped, 'set')}`;
}

function answerWords(pct: number | null): string {
  if (pct === null) return 'Too soon to say';
  if (isLevel(pct)) return 'About level';
  return `${Math.round(Math.abs(pct))}% ${pct > 0 ? 'stronger' : 'down'}`;
}

/** One exercise: its name, where it went from and to, and how much that is. */
function LiftRow({ gain, unit, onPress, inset }: { gain: LiftGain; unit: string; onPress: () => void; inset?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.liftRow, inset && styles.inset]}>
      <View style={styles.liftLeft}>
        <Text style={styles.liftName} numberOfLines={2}>{gain.lift.name}</Text>
        <Text style={styles.liftSpan}>{spanText(gain, unit)}</Text>
      </View>
      <Text style={styles.gain}>{gainText(gain, unit)}</Text>
      <Ionicons name="chevron-forward" size={18} color={Ink.soft} />
    </Pressable>
  );
}

export function StatsScreen({ navigation }: any) {
  const { width, height } = useWindowDimensions();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [range, setRangeState] = useState<StatsRange>(remembered.range);
  const [view, setViewState] = useState<ViewKind>(remembered.view);
  const [open, setOpenState] = useState<StrengthPart | null>(remembered.open);

  const setRange = (r: StatsRange) => { remembered.range = r; setRangeState(r); };
  const [zone, setZone] = useState<Zone | null>(null);
  const scroll = useRef<ScrollView>(null);
  /** A second tap lets go of it. */
  const pick = useCallback((z: Zone) => setZone(was => (was === z ? null : z)), []);
  const pickTop = useRef(0);
  const setView = (v: ViewKind) => {
    remembered.view = v;
    setViewState(v);
    // The body needs most of a screen, so it gets one.
    if (v === 'sets') setTimeout(() => scroll.current?.scrollTo({ y: pickTop.current, animated: false }), 50);
  };
  const setOpen = (p: StrengthPart | null) => { remembered.open = p; setOpenState(p); };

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
  useSynced(loadData);

  const unit = profile?.weightUnit ?? 'lbs';
  const tapeUnit = profile?.measurementUnit ?? 'in';
  const goal = profile?.weeklyGoal ?? 3;
  const all = workouts ?? [];

  const lifts = useMemo(() => buildLifts(all), [workouts]);
  // Help on an assisted lift is taken off body weight: the last weigh-in, whenever it was.
  const bodyWeight = useMemo(() => weightSeries(measurements).pop()?.weight ?? null, [measurements]);
  const period = useMemo(() => periodFor(range, all), [workouts, range]);
  const everything = useMemo(() => periodFor('all', all), [workouts]);
  const report = useMemo(() => strengthReport(lifts, period, bodyWeight), [lifts, period, bodyWeight]);
  const allTime = useMemo(() => strengthReport(lifts, everything, bodyWeight).pct, [lifts, everything, bodyWeight]);
  const target = useMemo(() => pickTarget(lifts, unit), [lifts, unit]);
  const lastWorkout = useMemo(() => byDate(all).pop(), [workouts]);
  const worked = useMemo(() => workedLately(all, new Date()), [workouts]);
  const sets = useMemo(() => mostWorked(worked), [worked]);
  const mostSets = Math.max(1, ...sets.map(([, w]) => w.main + w.helped));
  const newBests = useMemo(() => (lastWorkout ? bestsIn(lifts, lastWorkout.id) : 0), [lifts, lastWorkout]);

  const openLift = (exerciseId: string, exerciseName: string) =>
    navigation.navigate('ExerciseHistory', { exerciseId, exerciseName, range });

  const contentWidth = width - Spacing.md * 2;
  // As tall as leaves the whole page on one screen of a tall phone; never too short to read.
  const chartHeight = Math.max(120, Math.min(190, height - 640));
  const biggest = Math.max(1, ...report.parts.map(p => Math.abs(p.pct ?? 0)));

  const since = range === 'all'
    ? `Since ${shortDate(period.start, period.start.getFullYear() !== new Date().getFullYear())}`
    : range === 'month' ? 'Last 30 days' : 'Last 3 months';
  const left = report.lifts.length - report.compared;
  const sub = report.compared === 0
    ? `${since}. Do an exercise twice and it shows here.`
    : `${since}, ${plural(report.compared, 'exercise')}${left > 0 ? ` (${left} more not compared yet)` : ''}`;
  // A flat or falling stretch is said as it is, with the longer view beside it when that is a gain.
  const flatOrDown = report.pct !== null && (report.pct < 0 || isLevel(report.pct));
  const longer = range !== 'all' && flatOrDown && allTime !== null && allTime > 0 && !isLevel(allTime)
    ? `Still ${Math.round(allTime)}% stronger than when you started.`
    : null;

  const body = ([['weight', 'Body weight', unit], ['waist', 'Waist', tapeUnit]] as const)
    .map(([key, label, u]) => ({ label, u, change: tapeChange([key], measurements, period) }))
    .filter(x => x.change !== null);

  const partRow = (p: PartGain) => {
    const isOpen = open === p.part;
    const tape = tapeChange(TAPE[p.part], measurements, period);
    const share = Math.max(2, (Math.abs(p.pct ?? 0) / biggest) * 100);
    return (
      <View key={p.part}>
        <Pressable
          onPress={() => setOpen(isOpen ? null : p.part)}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          style={styles.partRow}
        >
          <View style={styles.partLeft}>
            <Text style={styles.partName} numberOfLines={1}>{PART_LABELS[p.part]}</Text>
            {tape && <Text style={styles.liftSpan}>{trim(tape.from)} → {trim(tape.to)} {tapeUnit}</Text>}
          </View>
          <View style={styles.track}>
            {p.pct !== null && !isLevel(p.pct) && (
              // Filled for a gain, an outline for a drop.
              <View style={[styles.bar, p.pct < 0 && styles.barDown, { width: `${share}%` }]} />
            )}
          </View>
          <Text style={styles.gain}>{p.pct === null ? 'too soon' : pctText(p.pct)}</Text>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={Ink.soft} />
        </Pressable>
        {isOpen && p.lifts.map(g => (
          <LiftRow key={g.lift.exerciseId} gain={g} unit={unit} inset onPress={() => openLift(g.lift.exerciseId, g.lift.name)} />
        ))}
      </View>
    );
  };

  /** Solid for the sets that were for it, an outline for the ones where it only helped. */
  const setsView = (
    <>
      <Text style={styles.setsNote}>{sets.length > 0 ? 'Worked in the last 7 days' : 'Nothing in the last 7 days'}</Text>
      <BodyMap worked={worked} on={zone} onPick={pick} width={contentWidth} maxHeight={Math.max(300, Math.min(430, height - 400))} />
      <View style={styles.read}>
        {zone ? (
          <>
            <Text style={styles.readName}>{zoneName(zone)}: {zoneText(worked.get(zone))}</Text>
            {!!worked.get(zone)?.helped && <Text style={styles.readIn}>Helped in {worked.get(zone)!.helpedIn.join(', ')}</Text>}
          </>
        ) : <Text style={styles.readIn}>Tap a muscle to see its sets.</Text>}
      </View>
      {sets.map(([z, w]) => (
        <Pressable key={z} onPress={() => pick(z)} accessibilityRole="button" accessibilityState={{ selected: z === zone }} style={styles.setRow}>
          <Text style={styles.setName} numberOfLines={1}>{zoneName(z)}</Text>
          <View style={[styles.track, styles.setTrack]}>
            {w.main > 0 && <View style={[styles.bar, { width: `${(w.main / mostSets) * 100}%` }]} />}
            {w.helped > 0 && <View style={[styles.bar, styles.barDown, { width: `${(w.helped / mostSets) * 100}%` }]} />}
          </View>
          <Text style={styles.setCount}>{w.main}{w.helped > 0 ? ` + ${w.helped}` : ''}</Text>
        </Pressable>
      ))}
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Segmented options={STATS_RANGES} value={range} onChange={setRange} />
      </View>

      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        {failed ? (
          <Text style={styles.note}>{failed}</Text>
        ) : workouts === null ? null : all.length === 0 ? (
          <Text style={styles.note}>No workouts yet. Finish one and your progress shows here.</Text>
        ) : (
          <>
            <Text style={styles.answer}>{answerWords(report.pct)}</Text>
            <Text style={styles.sub}>{sub}</Text>
            {longer && <Text style={styles.longer}>{longer}</Text>}
            {report.line.length > 1 && (
              <TrendChart points={report.line} width={contentWidth} height={chartHeight} format={axisPct} />
            )}

            {target && (
              <Pressable
                onPress={() => openLift(target.lift.exerciseId, target.lift.name)}
                accessibilityRole="button"
                style={styles.target}
              >
                <View style={styles.liftLeft}>
                  <Text style={styles.targetKicker}>Next to beat</Text>
                  <Text style={styles.targetName} numberOfLines={2}>{target.lift.name}: {targetText(target, unit)}</Text>
                  <Text style={styles.targetGap}>{targetGap(target, unit)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={Ink.fg} />
              </Pressable>
            )}

            {report.lifts.length > 0 && (
              <>
                <View style={styles.viewPick} onLayout={e => { pickTop.current = e.nativeEvent.layout.y; }}>
                  <Segmented options={VIEWS} value={view} onChange={setView} small />
                </View>
                {view === 'parts' ? report.parts.map(partRow) : view === 'sets' ? setsView : report.lifts.map(g => (
                  <LiftRow key={g.lift.exerciseId} gain={g} unit={unit} onPress={() => openLift(g.lift.exerciseId, g.lift.name)} />
                ))}
              </>
            )}

            <View style={styles.foot}>
              <View style={styles.footRow}>
                <Text style={styles.footLabel}>Sessions</Text>
                <Text style={styles.footValue}>
                  {sessionsThisWeek(all, profile?.startOfWeek ?? 1)} of {goal} this week, {all.length} in all
                </Text>
              </View>
              {newBests > 0 && (
                <View style={styles.footRow}>
                  <Text style={styles.footLabel}>Last session</Text>
                  <Text style={styles.footValue}>{plural(newBests, 'new best')}</Text>
                </View>
              )}
              {body.map(b => (
                <View key={b.label} style={styles.footRow}>
                  <Text style={styles.footLabel}>{b.label}</Text>
                  <Text style={styles.footValue}>{trim(b.change!.from)} → {trim(b.change!.to)} {b.u}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.sm },
  content: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.lg },
  note: { color: Ink.soft, fontSize: FontSize.md, fontWeight: '600', lineHeight: 22, marginTop: Spacing.md },

  answer: { color: Ink.fg, fontSize: 34, fontWeight: '900', lineHeight: 40 },
  sub: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700' },
  longer: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800', marginTop: Spacing.xs },

  target: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1.5,
    borderColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
  },
  targetKicker: { color: Ink.soft, fontSize: 13, fontWeight: '800' },
  targetName: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '900', lineHeight: 21 },
  targetGap: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '600' },

  viewPick: { marginTop: Spacing.sm + 4, marginBottom: Spacing.xs },

  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: Ink.rule,
  },
  partLeft: { width: 104 },
  partName: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800' },
  track: { flex: 1 },
  bar: { height: 14, backgroundColor: Ink.fg },
  barDown: { backgroundColor: Ink.bg, borderWidth: 2, borderColor: Ink.fg },
  gain: { minWidth: 52, textAlign: 'right', color: Ink.fg, fontSize: FontSize.md, fontWeight: '900' },

  setsNote: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800', marginTop: Spacing.xs, marginBottom: Spacing.sm },
  /** Tall enough for both lines, so the list doesn't jump when a muscle is tapped. */
  read: { minHeight: 62, justifyContent: 'center', alignItems: 'center', marginTop: Spacing.xs },
  readName: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '900', textAlign: 'center' },
  readIn: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600', lineHeight: 18, textAlign: 'center' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 36,
    borderBottomWidth: 1,
    borderBottomColor: Ink.rule,
  },
  setName: { width: 104, color: Ink.fg, fontSize: FontSize.md, fontWeight: '800' },
  setTrack: { flexDirection: 'row' },
  /** One width for every row, so the bars share a scale. */
  setCount: { width: 68, textAlign: 'right', color: Ink.fg, fontSize: FontSize.md, fontWeight: '900' },

  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 52,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: Ink.rule,
  },
  inset: { paddingLeft: Spacing.md },
  liftLeft: { flex: 1, minWidth: 0 },
  liftName: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '700', lineHeight: 20 },
  liftSpan: { color: Ink.soft, fontSize: 13, fontWeight: '700' },

  foot: { marginTop: Spacing.sm },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  footLabel: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700' },
  footValue: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '900' },
});
