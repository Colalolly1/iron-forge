import React, { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Ink } from '../components/Charts';
import { linkWithCode, syncNow, unlink, useSync } from '../sync/phone';
import { getRelativeTime } from '../utils/helpers';
import { BorderRadius, Colors, FontSize, Spacing } from '../theme/colors';

const when = (t: number | null) => (t ? getRelativeTime(new Date(t).toISOString()) : 'not yet');

/** Two choices, on the phone and in the browser the app is tested in. */
function choose(title: string, text: string, yes: string, go: () => void): void {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: 'Cancel', style: 'cancel' }, { text: yes, onPress: go }]);
}

function Act({ title, onPress, strong, disabled }: { title: string; onPress: () => void; strong?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[styles.button, strong && styles.buttonStrong, disabled && styles.off]}>
      <Text style={[styles.buttonText, strong && styles.buttonTextStrong]}>{title}</Text>
    </Pressable>
  );
}

/** Links this phone with Smick on a PC, and shows how the two are getting on. */
export function LinkPcScreen({ navigation }: any) {
  const sync = useSync();
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [byHand, setByHand] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const linked = sync.link;
  const relink = sync.trouble?.kind === 'unlinked';

  const link = async () => {
    // The keyboard would hide what happens next.
    Keyboard.dismiss();
    setBusy(true);
    setSaid(null);
    try {
      setSaid(await linkWithCode(code, byHand && address.trim() ? address.trim() : undefined));
      setCode('');
    } catch (e: any) {
      setSaid(e?.message || "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={28} color={Colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Your PC</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {linked && !relink ? (
          <>
            <Text style={styles.big}>{linked.pcName}</Text>
            <Text style={styles.text}>
              {sync.busy ? 'Syncing now' : `Last synced ${when(sync.lastSync)}`}
            </Text>
            {sync.trouble && !sync.busy && <Text style={styles.text}>{sync.trouble.text}</Text>}

            {sync.held && (
              <View style={styles.box}>
                <Text style={styles.boxTitle}>
                  {sync.held.where === 'phone'
                    ? `${sync.held.workouts} workouts are gone from this phone but are still on your PC.`
                    : `${sync.held.workouts} workouts are gone from your PC but are still on this phone.`}
                </Text>
                <Text style={styles.text}>That's a lot at once, so nothing has been deleted.</Text>
                <Act strong title="Put them back" onPress={() => syncNow(true, 'restore')} />
                <Act title="Delete them from both" onPress={() => choose('Delete from both?', `${sync.held!.workouts} workouts will be deleted from this phone and your PC.`, 'Delete', () => syncNow(true, 'delete'))} />
              </View>
            )}

            <View style={styles.gap} />
            <Act strong title={sync.busy ? 'Syncing' : 'Sync now'} disabled={sync.busy} onPress={() => syncNow()} />
            <Act title="Unlink this PC" onPress={() => choose('Unlink this PC?', 'Your workouts stay on both. They just stop syncing.', 'Unlink', () => { unlink(); setSaid(null); })} />
            {said && <Text style={styles.text}>{said}</Text>}
            <Text style={styles.small}>
              They sync by themselves when both are on the same Wi-Fi: when you finish a workout, when you open this app, and now and then in the background.
            </Text>
          </>
        ) : (
          <>
            {relink && <Text style={styles.text}>{sync.trouble!.text}</Text>}
            <Text style={styles.text}>1. Put this phone on the same Wi-Fi as your PC.</Text>
            <Text style={styles.text}>2. In Smick on your PC, open Settings and choose Show the code.</Text>
            <Text style={styles.text}>3. Type the code it shows. You only do this once.</Text>
            <TextInput
              value={code}
              onChangeText={t => { setCode(t.replace(/\D/g, '').slice(0, 6)); setSaid(null); }}
              keyboardType="number-pad"
              placeholder="6 digits"
              placeholderTextColor={Colors.textTertiary}
              accessibilityLabel="Code from your PC"
              style={styles.code}
            />
            {byHand && (
              <TextInput
                value={address}
                onChangeText={setAddress}
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                placeholder="Address shown on your PC, like 192.168.1.20"
                placeholderTextColor={Colors.textTertiary}
                accessibilityLabel="PC address"
                style={styles.address}
              />
            )}
            <Act strong title={busy ? 'Looking for your PC' : 'Link'} disabled={busy || code.length !== 6} onPress={link} />
            {busy && <ActivityIndicator color={Colors.text} style={{ marginTop: Spacing.sm }} />}
            {said && <Text style={styles.text}>{said}</Text>}
            {!byHand && <Act title="Type the PC's address instead" onPress={() => setByHand(true)} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Ink.rule,
  },
  topTitle: { flex: 1, color: Ink.fg, fontSize: FontSize.lg, fontWeight: '800' },
  content: { padding: Spacing.md, gap: Spacing.sm + 4 },
  big: { color: Ink.fg, fontSize: FontSize.xxl, fontWeight: '900' },
  text: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '600', lineHeight: 23 },
  small: { color: Ink.soft, fontSize: FontSize.sm, fontWeight: '600', lineHeight: 20, marginTop: Spacing.sm },
  gap: { height: Spacing.sm },
  box: { borderWidth: 1.5, borderColor: Ink.fg, borderRadius: BorderRadius.sm, padding: Spacing.md, gap: Spacing.sm + 4 },
  boxTitle: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800', lineHeight: 23 },
  code: {
    borderWidth: 1.5, borderColor: Ink.fg, borderRadius: BorderRadius.sm, color: Ink.fg, fontSize: 34, fontWeight: '900', letterSpacing: 8, textAlign: 'center', paddingVertical: Spacing.md, marginTop: Spacing.sm,
  },
  address: { borderWidth: 1.5, borderColor: Ink.fg, borderRadius: BorderRadius.sm, color: Ink.fg, fontSize: FontSize.md, fontWeight: '600', padding: Spacing.md },
  button: { borderWidth: 1.5, borderColor: Ink.fg, borderRadius: BorderRadius.sm, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.md },
  buttonStrong: { backgroundColor: Ink.fg },
  off: { opacity: 0.5 },
  buttonText: { color: Ink.fg, fontSize: FontSize.md, fontWeight: '800' },
  buttonTextStrong: { color: Ink.bg },
});
