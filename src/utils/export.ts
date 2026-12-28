import { Paths, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { requireOptionalNativeModule } from 'expo';
import { Alert } from 'react-native';
import { BodyMeasurement } from '../types';
import { escapeCsv } from './exportWorkouts';

/** modules/save-to-downloads: only there in the Android build. */
const Downloads = requireOptionalNativeModule<{
  save(name: string, mimeType: string, text: string): Promise<string>;
}>('SaveToDownloads');

export const CSV = 'text/csv';
export const JSON_FILE = 'application/json';

export function exportMeasurementsCSV(
  measurements: BodyMeasurement[],
  weightUnit: string,
  measurementUnit: string,
): string {
  const u = measurementUnit;
  const header = [
    'Date',
    `Weight (${weightUnit})`,
    'Body Fat %',
    `Chest (${u})`,
    `Waist (${u})`,
    `Hips (${u})`,
    `Bicep L (${u})`,
    `Bicep R (${u})`,
    `Thigh L (${u})`,
    `Thigh R (${u})`,
    `Calf L (${u})`,
    `Calf R (${u})`,
    `Neck (${u})`,
    'Notes',
  ].join(',');

  const rows = measurements.map(m => {
    return [
      new Date(m.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      m.weight ?? '',
      m.bodyFat ?? '',
      m.chest ?? '',
      m.waist ?? '',
      m.hips ?? '',
      m.bicepLeft ?? '',
      m.bicepRight ?? '',
      m.thighLeft ?? '',
      m.thighRight ?? '',
      m.calfLeft ?? '',
      m.calfRight ?? '',
      m.neck ?? '',
      escapeCsv(m.notes ?? ''),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}

/** Opens the phone's share sheet: email, Claude and so on. */
export async function shareFile(content: string, filename: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  try { file.delete(); } catch {}
  file.create();
  file.write(content);

  const isAvailable = await Sharing.isAvailableAsync();
  if (!isAvailable) {
    Alert.alert('Sharing not available', 'Sharing is not supported on this device.');
    return;
  }
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle: 'Export ' + filename,
  });
}

/** Saves a file in the phone's Downloads folder and gives back the name it got there. */
export async function saveToPhone(content: string, filename: string, mimeType: string): Promise<string> {
  if (!Downloads) throw new Error("Saving to the phone isn't available here. Use Share instead.");
  return Downloads.save(filename, mimeType, content);
}

/** Asks where a file should go, then puts it there. */
export function saveOrShare(title: string, content: string, filename: string, mimeType: string): void {
  const failed = (e: any) => Alert.alert('Export failed', e?.message || 'The file could not be made.');
  Alert.alert(title, 'Save it on this phone, or share it with another app?', [
    { text: 'Share', onPress: () => { shareFile(content, filename, mimeType).catch(failed); } },
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Save to phone',
      onPress: () => {
        saveToPhone(content, filename, mimeType)
          .then(name => Alert.alert('Saved', `It's in your Downloads folder as ${name}.`))
          .catch(failed);
      },
    },
  ]);
}

export async function readPickedFile(uri: string): Promise<string> {
  // DocumentPicker with copyToCacheDirectory gives us a file:// URI in cache
  const file = new File(uri);
  if (!file.exists) {
    throw new Error('File not found: ' + uri);
  }
  return await file.text();
}
