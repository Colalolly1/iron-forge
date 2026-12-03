// Charts for an e-ink screen in dark mode.
//
// The rules they all follow: data is drawn in pure white on black, never in
// a grey (greys break up into dots on e-ink); two things are told apart by
// filled against outlined, never by shade; text is 12sp or larger and bold;
// lines are 2.5px or thicker. Greys are kept for guide lines only.

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { DayCell, MONTHS, shortDate } from '../utils/stats';
import { BorderRadius, FontSize, Spacing } from '../theme/colors';

export const Ink = {
  /** Data and numbers. */
  fg: '#FFFFFF',
  /** Captions: light enough to stay solid on e-ink. */
  soft: '#D0D0D0',
  /** Guide lines and dividers: never data. */
  rule: '#8C8C8C',
  bg: '#000000',
} as const;

// ─── One row of choices ─────────────────────────────────────────────────────

export function Segmented<T extends string>({ options, value, onChange, small }: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  small?: boolean;
}) {
  return (
    <View style={seg.row}>
      {options.map((o, i) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[seg.item, small && seg.itemSmall, i > 0 && seg.divider, on && seg.itemOn]}
          >
            <Text style={[seg.text, small && seg.textSmall, on && seg.textOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const seg = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: Ink.fg,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 2 },
  itemSmall: { paddingVertical: 6 },
  divider: { borderLeftWidth: 1.5, borderLeftColor: Ink.fg },
  itemOn: { backgroundColor: Ink.fg },
  text: { color: Ink.fg, fontSize: FontSize.sm, fontWeight: '700' },
  textSmall: { fontSize: 13 },
  textOn: { color: Ink.bg, fontWeight: '800' },
});

// ─── A line over time ───────────────────────────────────────────────────────

export interface TrendPoint {
  time: number;
  value: number;
}

/** Round axis steps: 1, 2, 2.5, 5 or 10 times a power of ten. */
function axisTicks(min: number, max: number, steps = 3): number[] {
  if (max - min < 1e-9) {
    const pad = Math.max(Math.abs(min) * 0.05, 1);
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / steps;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

const trim = (n: number) => String(Math.round(n * 10) / 10);

/**
 * One white line, spaced by date so a gap in training shows as a gap. The
 * latest point is ringed and labelled; so is the best one when it is higher
 * than the latest. Past 24 points the dots are left out and the line carries it.
 */
export function TrendChart({ points, width, height = 210, format = trim }: {
  points: TrendPoint[];
  width: number;
  height?: number;
  /** How a value reads on the axis and on the labelled points. */
  format?: (v: number) => string;
}) {
  if (points.length === 0 || width <= 0) return null;

  const values = points.map(p => p.value);
  const ticks = axisTicks(Math.min(...values), Math.max(...values));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];

  const last = points.length - 1;
  const lastText = format(values[last]);
  const padLeft = Math.max(...ticks.map(t => format(t).length)) * 7.5 + 10;
  // Room at the right for the latest value, written beside its ring where no line can cross it.
  const padRight = lastText.length * 8 + 14;
  const padTop = 24;
  const padBottom = 26;
  const plotW = Math.max(1, width - padLeft - padRight);
  const plotH = height - padTop - padBottom;

  const t0 = points[0].time;
  const t1 = points[points.length - 1].time;
  const x = (i: number) =>
    points.length === 1 ? padLeft + plotW / 2
      : t1 > t0 ? padLeft + ((points[i].time - t0) / (t1 - t0)) * plotW
      : padLeft + (i / (points.length - 1)) * plotW;
  const y = (v: number) => padTop + plotH - ((v - lo) / (hi - lo)) * plotH;

  let best = 0;
  values.forEach((v, i) => { if (v > values[best]) best = i; });
  const showDots = points.length <= 24;

  /** The best value, written above its point and kept inside the chart. */
  const bestLabel = () => {
    const px = x(best);
    const anchor = px < padLeft + 20 ? 'start' : 'middle';
    return (
      <SvgText
        x={px + (anchor === 'start' ? 6 : 0)}
        y={Math.max(13, y(values[best]) - 11)}
        fill={Ink.fg}
        fontSize={13}
        fontWeight="bold"
        textAnchor={anchor}
      >
        {format(values[best])}
      </SvgText>
    );
  };

  return (
    <Svg width={width} height={height}>
      {ticks.map(t => (
        <React.Fragment key={`t${t}`}>
          <Line x1={padLeft} y1={y(t)} x2={width - padRight} y2={y(t)} stroke={Ink.rule} strokeWidth={1} strokeDasharray="2,5" />
          <SvgText x={padLeft - 6} y={y(t) + 4} fill={Ink.fg} fontSize={12} fontWeight="bold" textAnchor="end">
            {format(t)}
          </SvgText>
        </React.Fragment>
      ))}

      {points.length > 1 && (
        <Polyline
          points={points.map((_, i) => `${x(i)},${y(values[i])}`).join(' ')}
          fill="none"
          stroke={Ink.fg}
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}

      {showDots && points.map((_, i) => (
        i === last ? null : <Circle key={`d${i}`} cx={x(i)} cy={y(values[i])} r={4} fill={Ink.fg} stroke={Ink.bg} strokeWidth={1.5} />
      ))}
      {/* The latest point: a ring, so it reads as "now". */}
      <Circle cx={x(last)} cy={y(values[last])} r={6} fill={Ink.bg} stroke={Ink.fg} strokeWidth={3} />

      {values[best] > values[last] && x(last) - x(best) > 28 && bestLabel()}
      <SvgText x={x(last) + 11} y={y(values[last]) + 5} fill={Ink.fg} fontSize={13} fontWeight="bold" textAnchor="start">
        {lastText}
      </SvgText>

      <SvgText x={padLeft} y={height - 6} fill={Ink.soft} fontSize={12} fontWeight="bold" textAnchor="start">
        {shortDate(t0, true)}
      </SvgText>
      {points.length > 1 && (
        <SvgText x={width - padRight} y={height - 6} fill={Ink.soft} fontSize={12} fontWeight="bold" textAnchor="end">
          {shortDate(t1, true)}
        </SvgText>
      )}
    </Svg>
  );
}

// ─── Bars lying on their side ───────────────────────────────────────────────
// Sideways, every bar has room for a label and a number at full size,
// however narrow the screen and however many bars there are.

export interface BarRow {
  key: string;
  label: string;
  value: number;
  /** What is written at the end of the row. */
  text: string;
  /** Drawn as an outline: not finished yet (the week still running). */
  hollow?: boolean;
  /** A total, in heavier type. */
  strong?: boolean;
  /** Sits under the row above it (Lats under Back). */
  indent?: boolean;
}

export function BarRows({ rows, labelWidth = 72, textWidth = 44, mark }: {
  rows: BarRow[];
  labelWidth?: number;
  textWidth?: number;
  /** A level every bar is read against (a weekly goal): a notch across the rows. */
  mark?: number;
}) {
  const max = Math.max(1, mark ?? 0, ...rows.map(r => r.value));
  return (
    <View>
      {rows.map(r => (
        <View key={r.key} style={bar.row}>
          <Text
            style={[bar.label, { width: labelWidth }, r.strong && bar.strong, r.indent && bar.indent]}
            numberOfLines={1}
          >
            {r.label}
          </Text>
          <View style={bar.track}>
            {r.value > 0 && (
              <View style={[bar.fill, r.hollow && bar.hollow, { width: `${Math.max((r.value / max) * 100, 2)}%` }]} />
            )}
            {mark !== undefined && mark > 0 && (
              <View style={[bar.mark, { left: `${(mark / max) * 100}%` }]} />
            )}
          </View>
          <Text style={[bar.text, { width: textWidth }, r.strong && bar.strong]} numberOfLines={1}>
            {r.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const bar = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', height: 28 },
  label: { color: Ink.fg, fontSize: 13, fontWeight: '600' },
  indent: { paddingLeft: 12, color: Ink.soft },
  strong: { fontWeight: '800', color: Ink.fg },
  track: { flex: 1, height: 14, marginHorizontal: Spacing.sm, justifyContent: 'center' },
  fill: { height: 14, backgroundColor: Ink.fg, minWidth: 3 },
  hollow: { backgroundColor: 'transparent', borderWidth: 2, borderColor: Ink.fg },
  // White with a black edge each side: shows on the black track and across a white bar.
  mark: {
    position: 'absolute',
    top: -5,
    bottom: -5,
    width: 4,
    marginLeft: -2,
    backgroundColor: Ink.fg,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: Ink.bg,
  },
  text: { color: Ink.fg, fontSize: 13, fontWeight: '700', textAlign: 'right' },
});

// ─── Days trained ───────────────────────────────────────────────────────────

const CELL = 20;
const LETTERS = 18;

/** How many weeks of the grid fit across `width`: between 8 and 16. */
export function dayGridWeeks(width: number): number {
  return Math.max(8, Math.min(16, Math.floor((width - LETTERS) / CELL)));
}

/** Weeks as columns, days as rows. A white square is a day trained; a dot is a day not. */
export function DayGrid({ weeks, dayLetters }: {
  weeks: DayCell[][];
  /** The seven day letters, starting with the week's first day. */
  dayLetters: string[];
}) {
  // Each month is named over the first column that has a day of it.
  const months: { col: number; name: string }[] = [];
  weeks.forEach((week, w) => {
    const month = week[week.length - 1].date.getMonth();
    if (w === 0 || weeks[w - 1][weeks[w - 1].length - 1].date.getMonth() !== month) {
      months.push({ col: w, name: MONTHS[month] });
    }
  });
  // A name needs two columns: drop the first when the next month starts right beside it.
  if (months.length > 1 && months[1].col - months[0].col < 2) months.shift();

  return (
    <View>
      <View style={grid.months}>
        {months.map(m => (
          <Text key={m.col} style={[grid.month, { left: LETTERS + m.col * CELL + 2 }]}>{m.name}</Text>
        ))}
      </View>
      <View style={grid.wrap}>
        <View style={grid.letters}>
          {dayLetters.map((d, i) => (
            <View key={i} style={grid.letterCell}>
              <Text style={grid.letter}>{d}</Text>
            </View>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={grid.col}>
            {week.map((day, d) => (
              <View key={d} style={grid.cell}>
                {day.future ? null : day.trained ? <View style={grid.on} /> : <View style={grid.off} />}
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const grid = StyleSheet.create({
  wrap: { flexDirection: 'row' },
  months: { height: 18 },
  month: { position: 'absolute', top: 0, color: Ink.soft, fontSize: 12, fontWeight: '700' },
  letters: { width: LETTERS },
  letterCell: { width: LETTERS, height: CELL, justifyContent: 'center' },
  col: { width: CELL },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  letter: { color: Ink.soft, fontSize: 12, fontWeight: '700' },
  on: { width: 15, height: 15, backgroundColor: Ink.fg },
  off: { width: 3, height: 3, backgroundColor: Ink.fg },
});
