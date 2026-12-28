// Charts for an e-ink screen in dark mode.
//
// The rules they all follow: data is drawn in pure white on black, never in
// a grey (greys break up into dots on e-ink); two things are told apart by
// filled against outlined, never by shade; text is 12sp or larger and bold;
// lines are 2.5px or thicker. Greys are kept for guide lines only.

import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { shortDate } from '../utils/stats';
import { BorderRadius, FontSize } from '../theme/colors';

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

const trim = (n: number) => String(Math.round(n * 10) / 10).replace('-', '−');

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

// ─── Upright bars ───────────────────────────────────────────────────────────

export interface Column {
  key: string;
  label: string;
  value: number;
  /** Written over the bar. */
  text: string;
  /** Drawn as an outline: the week still running. */
  hollow?: boolean;
}

/**
 * A row of upright bars read against one level: a weekly goal, drawn as a
 * dashed line. Each bar carries its number while there is room for it; when
 * the bars are too close to name them all, only the first and last are named.
 */
export function Columns({ columns, width, height = 128, goal }: {
  columns: Column[];
  width: number;
  height?: number;
  goal?: number;
}) {
  if (columns.length === 0 || width <= 0) return null;
  const padTop = 20;
  const padBottom = 22;
  const plotH = height - padTop - padBottom;
  const base = padTop + plotH;
  const max = Math.max(1, goal ?? 0, ...columns.map(c => c.value));
  const slot = width / columns.length;
  const barW = Math.max(6, Math.min(46, slot * 0.58));
  const top = (v: number) => base - (v / max) * plotH;
  const everyLabel = slot >= 62;
  const everyNumber = slot >= 20;
  const lastIndex = columns.length - 1;

  return (
    <Svg width={width} height={height}>
      {goal !== undefined && goal > 0 && (
        <Line x1={0} y1={top(goal)} x2={width} y2={top(goal)} stroke={Ink.fg} strokeWidth={1.5} strokeDasharray="3,5" />
      )}
      {columns.map((c, i) => {
        const cx = slot * i + slot / 2;
        // An empty week still gets a mark on the floor: it reads as none, not as missing.
        const h = Math.max(3, base - top(c.value));
        return (
          <React.Fragment key={c.key}>
            {c.hollow ? (
              <Rect
                x={cx - barW / 2 + 1.25}
                y={base - h + 1.25}
                width={barW - 2.5}
                height={Math.max(0.5, h - 2.5)}
                fill={Ink.bg}
                stroke={Ink.fg}
                strokeWidth={2.5}
              />
            ) : (
              <Rect x={cx - barW / 2} y={base - h} width={barW} height={h} fill={Ink.fg} />
            )}
            {everyNumber && (
              // Black behind the number, so the goal line never runs through it.
              <>
                <SvgText x={cx} y={base - h - 6} fill={Ink.bg} stroke={Ink.bg} strokeWidth={5} fontSize={13} fontWeight="bold" textAnchor="middle">
                  {c.text}
                </SvgText>
                <SvgText x={cx} y={base - h - 6} fill={Ink.fg} fontSize={13} fontWeight="bold" textAnchor="middle">
                  {c.text}
                </SvgText>
              </>
            )}
            {(everyLabel || i === 0 || i === lastIndex) && (
              <SvgText
                x={everyLabel ? cx : i === 0 ? 0 : width}
                y={height - 5}
                fill={Ink.soft}
                fontSize={12}
                fontWeight="bold"
                textAnchor={everyLabel ? 'middle' : i === 0 ? 'start' : 'end'}
              >
                {c.label}
              </SvgText>
            )}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
