// The body, front and back, with what the week's training reached.
//
// The PC app shows how much by colour. E-ink has none and few greys, so here a
// muscle is solid when it was trained, striped when it only helped, and empty
// when nothing reached it: the same solid and hollow as the bars under it.

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';
import { Ink } from './Charts';
import { BOX, Side, SIDES } from '../figure/anatomy';
import type { Zone } from '../figure/draw';
import type { Worked } from '../utils/worked';
import { FontSize, Spacing } from '../theme/colors';

const [X, Y, W, H] = BOX.split(' ').map(Number);
/** Slanting lines across the whole box, cut to the muscles that only helped. */
const STRIPES = Array.from({ length: Math.ceil((W + H) / 6.5) }, (_, i) => `M${X} ${Y + i * 6.5}L${X + W} ${Y + i * 6.5 - W}`).join('');

const Body = React.memo(function Body({ side, worked, on, onPick, width, height }: {
  side: Side; worked: Map<Zone, Worked>; on: Zone | null; onPick: (z: Zone) => void; width: number; height: number;
}) {
  const { solid, striped } = useMemo(() => {
    const d = (test: (w?: Worked) => boolean) => side.muscles.filter(m => test(worked.get(m.zone))).map(m => m.d).join('');
    return { solid: d(w => !!w && w.main > 0), striped: d(w => !!w && !w.main && w.helped > 0) };
  }, [side, worked]);
  const picked = on ? side.muscles.filter(m => m.zone === on).map(m => m.d).join('') : '';
  const clip = `helped-${side.name}`;
  return (
    <Svg width={width} height={height} viewBox={BOX} accessibilityLabel={`${side.name} of the body, showing which muscles were worked`}>
      {!!striped && <Defs><ClipPath id={clip}><Path d={striped} /></ClipPath></Defs>}
      {side.base.map(d => <Path key={d} d={d} fill={Ink.bg} stroke={Ink.rule} strokeWidth={1.4} />)}
      {side.lines.map(d => <Path key={d} d={d} fill="none" stroke={Ink.rule} strokeWidth={1.2} strokeLinecap="round" />)}
      <Path d={side.muscles.map(m => m.d).join('')} fill={Ink.bg} stroke={Ink.rule} strokeWidth={1} />
      {!!striped && <G clipPath={`url(#${clip})`}><Path d={STRIPES} stroke={Ink.fg} strokeWidth={2.4} /></G>}
      {!!striped && <Path d={striped} fill="none" stroke={Ink.fg} strokeWidth={1.2} />}
      {!!solid && <Path d={solid} fill={Ink.fg} />}
      {/* A ring with a gap inside it: shows on a solid muscle and on an empty one. */}
      {!!picked && <Path d={picked} fill="none" stroke={Ink.fg} strokeWidth={7} strokeLinejoin="round" />}
      {!!picked && <Path d={picked} fill="none" stroke={Ink.bg} strokeWidth={3.6} strokeLinejoin="round" />}
      {side.muscles.map(m => <Path key={m.d} d={m.d} fill="transparent" onPress={() => onPick(m.zone)} />)}
    </Svg>
  );
});

function Key({ kind, label }: { kind: 'solid' | 'striped' | 'empty'; label: string }) {
  return (
    <View style={styles.key}>
      <Svg width={16} height={16} viewBox="0 0 16 16">
        <Path d="M1 1H15V15H1Z" fill={kind === 'solid' ? Ink.fg : Ink.bg} stroke={kind === 'empty' ? Ink.rule : Ink.fg} strokeWidth={1.5} />
        {kind === 'striped' && <Path d="M1 8L8 1M1 15L15 1M8 15L15 8" stroke={Ink.fg} strokeWidth={2} />}
      </Svg>
      <Text style={styles.keyText}>{label}</Text>
    </View>
  );
}

export function BodyMap({ worked, on, onPick, width, maxHeight }: {
  worked: Map<Zone, Worked>; on: Zone | null; onPick: (z: Zone) => void; width: number; maxHeight: number;
}) {
  const height = Math.round(Math.min(maxHeight, ((width / 2) * H) / W));
  const each = Math.round((height * W) / H);
  return (
    <View>
      <View style={styles.bodies}>
        {SIDES.map(s => (
          <View key={s.name} style={styles.body}>
            <Body side={s} worked={worked} on={on} onPick={onPick} width={each} height={height} />
            <Text style={styles.keyText}>{s.name}</Text>
          </View>
        ))}
      </View>
      <View style={styles.keys}>
        <Key kind="solid" label="Trained" />
        <Key kind="striped" label="Only helped" />
        <Key kind="empty" label="Not worked" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bodies: { flexDirection: 'row', justifyContent: 'space-evenly' },
  body: { alignItems: 'center' },
  keys: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.md, marginTop: Spacing.sm },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyText: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '700' },
});
