// How an exercise is done: the figure moving through it, and each step in words.
//
// Made for e-ink. It moves the way a flip book does, holding each position long
// enough to be seen, because a smooth film smears on that screen. Two inks,
// taken from the theme, so it follows if the app ever has a light one.

import React, { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Ink } from './Charts';
import { MUSCLE_GROUP_LABELS } from '../data/exercises';
import { Ink as Fill, Stroke } from '../figure/draw';
import { Move } from '../figure/move';
import { reelOf } from '../figure/play';
import { zonesFor } from '../figure/zones';
import { Exercise } from '../types';
import { muscleOf } from '../utils/bodyParts';
import { BorderRadius, Colors, FontSize, Spacing } from '../theme/colors';

/** How long a position is held, and how long the picture on the way to the next one shows. */
const HOLD = 1300;
const PASSING = 380;
/** A step with no words is part of the one before it, so it's only passed through. Held as long, a lift seems to stop half-way. */
const BRIEF = 700;
/** Each tap on Turn goes this far round. */
const TURN = 45;

const INKS: Record<Fill, string> = { ink: Colors.text, paper: Colors.bg, none: 'none' };

const Drawing = React.memo(function Drawing({ strokes, box, width, height }: {
  strokes: Stroke[];
  box: [number, number, number, number];
  width: number;
  height: number;
}) {
  const [x0, y0, x1, y1] = box;
  const pad = 3;
  return (
    <Svg width={width} height={height} viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}`}>
      {strokes.map((s, i) => (
        <Path
          key={i}
          d={s.d}
          fill={INKS[s.fill]}
          stroke={INKS[s.line]}
          strokeWidth={s.width}
          strokeLinejoin="round"
          strokeLinecap={s.butt ? 'butt' : 'round'}
          strokeDasharray={s.dash}
        />
      ))}
    </Svg>
  );
});

/** A little square of the stripes, to say what they mean. */
function Swatch({ strong }: { strong: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      <Path d="M0 0H18V18H0Z" fill={INKS.ink} />
      <Path
        d={strong ? 'M-2 8L8 -2M-2 14L14 -2M-2 20L20 -2M4 20L20 4M10 20L20 10' : 'M-2 8L8 -2M-2 16L16 -2M2 20L20 2M10 20L20 10'}
        stroke={INKS.paper}
        strokeWidth={strong ? 2.6 : 1}
      />
    </Svg>
  );
}

export function HowTo({ move, exercise, active }: {
  move: Move;
  exercise: Exercise;
  /** False while the page is out of sight: nothing moves then. */
  active: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const [turn, setTurn] = useState(0);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [awake, setAwake] = useState(true);

  const main = muscleOf(exercise);
  const also = (exercise.secondaryMuscles ?? []).filter(m => m !== main);
  const reel = useMemo(
    () => reelOf(move, zonesFor({ primaryMuscle: main, secondaryMuscles: exercise.secondaryMuscles }, move), turn),
    [move, main, exercise, turn]);

  const moves = reel.pictures.length > 1;
  const picture = reel.pictures[at] ?? reel.pictures[0];

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => setAwake(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!moves || !playing || !active || !awake) return;
    const stay = !picture.key ? PASSING : move.steps[picture.step].say ? HOLD : BRIEF;
    const t = setTimeout(() => setAt(i => (i + 1 < reel.pictures.length ? i + 1 : reel.restart)), stay);
    return () => clearTimeout(t);
  }, [at, moves, playing, active, awake, picture, reel, move]);

  const showStep = (step: number) => {
    setPlaying(false);
    setAt(Math.max(0, reel.pictures.findIndex(p => p.key && p.step === step)));
  };

  const stageWidth = width - Spacing.md * 2;
  const [x0, y0, x1, y1] = reel.box;
  // As tall as the drawing wants at full width, but leaving room for the words under it.
  const stageHeight = Math.round(Math.max(170, Math.min(stageWidth * ((y1 - y0) / (x1 - x0)), stageWidth * 0.95, height * 0.44)));

  // Only the steps with words are numbered; the ones between belong to the last that had some.
  const told = move.steps.map((s, i) => ({ say: s.say, i })).filter(s => s.say);
  const current = [...told].reverse().find(s => s.i <= picture.step)?.i ?? told[0]?.i;

  return (
    <View>
      <Pressable
        onPress={() => setPlaying(p => !p)}
        disabled={!moves}
        accessibilityRole="image"
        accessibilityLabel={`${exercise.name}, shown by a moving figure`}
        style={styles.stage}
      >
        <Drawing strokes={picture.strokes} box={reel.box} width={stageWidth} height={stageHeight} />
      </Pressable>

      <View style={styles.buttons}>
        {moves && (
          <Pressable onPress={() => setPlaying(p => !p)} accessibilityRole="button" style={styles.button}>
            <Ionicons name={playing ? 'pause' : 'play'} size={18} color={Ink.fg} />
            <Text style={styles.buttonText}>{playing ? 'Pause' : 'Play'}</Text>
          </Pressable>
        )}
        <Pressable onPress={() => setTurn(t => (t + TURN) % 360)} accessibilityRole="button" style={styles.button}>
          <Ionicons name="refresh" size={18} color={Ink.fg} />
          <Text style={styles.buttonText}>Turn</Text>
        </Pressable>
      </View>

      {told.map((s, n) => {
        const on = s.i === current;
        return (
          <Pressable key={s.i} onPress={() => showStep(s.i)} accessibilityRole="button" style={styles.step}>
            <View style={[styles.number, on && styles.numberOn]}>
              <Text style={[styles.numberText, on && styles.numberTextOn]}>{n + 1}</Text>
            </View>
            <Text style={styles.say}>{s.say}</Text>
          </Pressable>
        );
      })}

      {move.breathe && (
        <View style={styles.breathe}>
          <Text style={styles.breatheTitle}>Breathing</Text>
          <Text style={styles.breatheText}>{move.breathe}</Text>
        </View>
      )}

      {(move.cue || move.tips) && (
        <View style={styles.tips}>
          <Text style={styles.tipsTitle}>Get it right</Text>
          {move.cue && <Text style={styles.cue}>{move.cue}</Text>}
          {(move.tips ?? []).map(t => (
            <View key={t} style={styles.tip}>
              <Ionicons name="checkmark" size={20} color={Ink.fg} />
              <Text style={styles.tipText}>{t}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.works}>
        <Swatch strong />
        <Text style={styles.worksText}>{move.works?.name ?? MUSCLE_GROUP_LABELS[main]}</Text>
        {also.length > 0 && (
          <>
            <View style={{ width: Spacing.sm }} />
            <Swatch strong={false} />
            <Text style={[styles.worksText, { flex: 1 }]}>{also.map(m => MUSCLE_GROUP_LABELS[m]).join(', ')}</Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'center' },

  buttons: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm, marginBottom: Spacing.sm },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderWidth: 1.5,
    borderColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    minHeight: 44,
  },
  buttonText: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800' },

  step: { flexDirection: 'row', gap: Spacing.sm + 4, paddingVertical: Spacing.sm + 2 },
  number: {
    width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: Ink.fg, alignItems: 'center', justifyContent: 'center',
  },
  numberOn: { backgroundColor: Ink.fg },
  numberText: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '900' },
  numberTextOn: { color: Ink.bg },
  say: { flex: 1, color: Ink.fg, fontSize: FontSize.md, fontWeight: '600', lineHeight: 23, paddingTop: 2 },

  breathe: { marginTop: Spacing.sm, gap: 2 },
  breatheTitle: { color: Ink.soft, fontSize: 13, fontWeight: '800' },
  breatheText: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '600', lineHeight: 22 },
  tips: { borderWidth: 1.5, borderColor: Ink.fg, borderRadius: BorderRadius.sm, padding: Spacing.sm + 4, marginTop: Spacing.sm, gap: Spacing.sm },
  tipsTitle: { color: Ink.soft, fontSize: 13, fontWeight: '800' },
  cue: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800', lineHeight: 23 },
  tip: { flexDirection: 'row', gap: Spacing.sm },
  tipText: { flex: 1, color: Ink.fg, fontSize: FontSize.md, fontWeight: '600', lineHeight: 22 },

  works: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderTopWidth: 1, borderTopColor: Ink.rule, paddingTop: Spacing.md, marginTop: Spacing.md,
  },
  worksText: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '700' },
});
