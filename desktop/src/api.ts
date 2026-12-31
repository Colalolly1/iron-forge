// What the window may ask of the app behind it. Nothing else gets through.

import type { RecordKey, Saved } from '../../src/sync/records';

export type { Saved, RecordKey };

export interface PhoneInfo { id: string; name: string; linkedAt: number; lastSync: number | null }
export interface Settings { theme: 'system' | 'dark' | 'light'; background: boolean }
export interface Status {
  pcName: string;
  addresses: string[];
  phones: PhoneInfo[];
  /** Shown while a phone is being linked. */
  code: { code: string; until: number } | null;
  trouble: string | null;
  notice: string | null;
  settings: Settings;
  claude: 'ready' | 'missing';
  version: string;
}

export interface Api {
  data(): Promise<Saved>;
  /** Null takes a record out. */
  save(changes: [RecordKey, unknown][]): Promise<void>;
  status(): Promise<Status>;
  openLinking(): Promise<void>;
  closeLinking(): Promise<void>;
  forgetPhone(id: string): Promise<void>;
  saveSettings(s: Partial<Settings>): Promise<void>;
  /** Opens the add-on in the Claude app, which asks before installing it. */
  addToClaude(): Promise<{ ok: boolean; why?: string }>;
  importBackup(): Promise<{ workouts: number } | null>;
  saveBackup(): Promise<string | null>;
  showFiles(): Promise<void>;
  dismissNotice(): Promise<void>;
  onData(fn: () => void): () => void;
  onStatus(fn: () => void): () => void;
}
