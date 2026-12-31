import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Ink } from '../components/Charts';
import { HowTo } from '../components/HowTo';
import { EXERCISE_MAP } from '../data/exercises';
import { moveFor } from '../figure';
import { Colors, FontSize, Spacing } from '../theme/colors';

/** How one built-in exercise is done, on a page of its own behind its history. */
export function HowToScreen({ navigation, route }: any) {
  const { exerciseId, exerciseName } = route.params;
  const exercise = EXERCISE_MAP.get(exerciseId);
  const move = useMemo(() => moveFor(exerciseId), [exerciseId]);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const seen = navigation?.addListener?.('focus', () => setInView(true));
    const left = navigation?.addListener?.('blur', () => setInView(false));
    return () => { seen?.(); left?.(); };
  }, [navigation]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
          <Ionicons name="arrow-back" size={28} color={Colors.text} />
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={2}>{exerciseName ?? exercise?.name ?? ''}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {move && exercise
          ? <HowTo move={move} exercise={exercise} active={inView} />
          : <Text style={styles.note}>There is no guide for this exercise.</Text>}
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
  note: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600', lineHeight: 20 },
});
