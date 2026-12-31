// Keeps the phone in step with the PC by itself: when the app opens, shortly
// after anything is saved, every so often while it is open, and now and then
// in the background. Only on the Wi-Fi the PC is on; anywhere else it waits.

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import { registerCustomExercises } from '../data/exercises';
import { JSON_FILE, saveToPhone } from '../utils/export';
import { exportAllData, getCustomExercises, getProfile, getWorkouts, onSaved, saveProfile, SYNC_KEYS } from '../utils/storage';
import { Held, Line, Link, linkTo, Post, syncRound, Unlinked, Unreachable } from './client';
import { phoneDevice, sameAsAgreed } from './device';
import { PATH, PORT, PROTOCOL } from './secure';

// The encryption takes its randomness from here, and React Native has none of its own.
const g = globalThis as { crypto?: { getRandomValues?: unknown } };
if (typeof g.crypto?.getRandomValues !== 'function') g.crypto = { ...g.crypto, getRandomValues: Crypto.getRandomValues };

// ─── What the screens show ──────────────────────────────────────────────────

export interface SyncState {
  /** Undefined until it has been read. */
  link: Link | null | undefined;
  busy: boolean;
  lastSync: number | null;
  /** `away`: the PC can't be reached, which is normal at the gym. */
  trouble: null | { kind: 'away' | 'unlinked' | 'error'; text: string };
  held: Held | null;
}

let state: SyncState = { link: undefined, busy: false, lastSync: null, trouble: null, held: null };
const watchers = new Set<() => void>();
function set(next: Partial<SyncState>): void {
  state = { ...state, ...next };
  watchers.forEach(fn => fn());
}
const watch = (fn: () => void) => { watchers.add(fn); return () => { watchers.delete(fn); }; };
export const useSync = (): SyncState => useSyncExternalStore(watch, () => state, () => state);

const arrivals = new Set<() => void>();
/** Runs `load` again when something from the PC has been put in place. */
export function useSynced(load: () => unknown): void {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    const fn = () => { latest.current(); };
    arrivals.add(fn);
    return () => { arrivals.delete(fn); };
  }, []);
}

// ─── Reaching the PC ────────────────────────────────────────────────────────

async function ask(url: string, wait: number, body?: unknown): Promise<{ status: number; body: any }> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), wait);
  try {
    const r = await fetch(url, body === undefined
      ? { signal: stop.signal }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal });
    return { status: r.status, body: await r.json() };
  } catch {
    throw new Unreachable("Can't reach your PC.");
  } finally {
    clearTimeout(timer);
  }
}

const postTo = (address: string): Post => (what, body) => ask(`http://${address}:${PORT}${PATH}/${what}`, 20000, body);

export interface FoundPc { id: string; name: string; address: string }

async function hello(address: string, wait = 1500): Promise<FoundPc | null> {
  try {
    const { status, body } = await ask(`http://${address}:${PORT}${PATH}/hello`, wait);
    if (status !== 200 || body?.app !== 'iron-forge' || typeof body.id !== 'string') return null;
    if (body.protocol !== PROTOCOL) throw new Error(body.protocol > PROTOCOL ? 'Your PC has a newer Smick. Update the app on this phone.' : 'Update Smick on your PC.');
    return { id: body.id, name: String(body.name || 'My PC'), address };
  } catch (e) {
    if (e instanceof Unreachable) return null;
    throw e;
  }
}

/** The part of an address every device on the same home Wi-Fi shares. */
const street = (address: string) => address.split('.').slice(0, 3).join('.');

async function myStreet(): Promise<string | null> {
  try {
    const net = await Network.getNetworkStateAsync();
    if (net.type !== Network.NetworkStateType.WIFI && net.type !== Network.NetworkStateType.ETHERNET) return null;
    const ip = await Network.getIpAddressAsync();
    return /^\d+\.\d+\.\d+\.\d+$/.test(ip) && ip !== '0.0.0.0' ? street(ip) : null;
  } catch {
    return null;
  }
}

/**
 * Knocks on every address on this Wi-Fi for a PC with Smick open. A slow phone can take longer to
 * hear an answer than the quick round allows, so a patient one goes round again more slowly.
 */
async function look(where: string, want?: string, patient = false): Promise<FoundPc[]> {
  const found = await knock(where, 48, 1500, want);
  return found.length > 0 || !patient ? found : knock(where, 20, 4000, want);
}

async function knock(where: string, atOnce: number, wait: number, want?: string): Promise<FoundPc[]> {
  const doors = Array.from({ length: 254 }, (_, i) => `${where}.${i + 1}`);
  const found: FoundPc[] = [];
  const walk = async () => {
    for (let door = doors.shift(); door; door = doors.shift()) {
      const pc = await hello(door, wait);
      if (pc) found.push(pc);
      if (want ? pc?.id === want : false) doors.length = 0;
    }
  };
  await Promise.all(Array.from({ length: atOnce }, walk));
  return want ? found.filter(p => p.id === want) : found;
}

// ─── Syncing ────────────────────────────────────────────────────────────────

let line: Line | null = null;
/** The PC's version this phone is in step with. */
let inStepWith = -1;
let lastLook = 0;
let running: Promise<void> | null = null;

async function saveLink(link: Link | null): Promise<void> {
  if (link) await AsyncStorage.setItem(SYNC_KEYS.LINK, JSON.stringify({ ...link, lastSync: state.lastSync }));
  else for (const k of Object.values(SYNC_KEYS)) await AsyncStorage.removeItem(k);
  line = null;
  inStepWith = -1;
  set({ link });
}

async function loadLink(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(SYNC_KEYS.LINK);
    const link = raw ? (JSON.parse(raw) as Link & { lastSync?: number }) : null;
    set({ link, lastSync: link?.lastSync ?? null });
  } catch {
    set({ link: null });
  }
}

/** Where the PC is now. Its address can change; its id can't. */
async function findLinked(link: Link, asked: boolean): Promise<Link> {
  const here = await myStreet();
  // On another Wi-Fi nobody is asked anything, unless the button was pressed.
  if (!asked && here !== street(link.address)) throw new Unreachable('Waiting for your home Wi-Fi.');
  if ((await hello(link.address, 6000))?.id === link.pcId) return link;
  if (!here) throw new Unreachable('Connect this phone to the same Wi-Fi as your PC.');
  // A whole look round takes a few seconds, so it isn't done over and over while the PC is off.
  if (!asked && Date.now() - lastLook < 10 * 60 * 1000) throw new Unreachable("Can't reach your PC. Is it on, with Smick open?");
  lastLook = Date.now();
  const [pc] = await look(here, link.pcId, asked);
  if (!pc) throw new Unreachable("Can't reach your PC. Is it on, with Smick open?");
  const moved = { ...link, address: pc.address, pcName: pc.name };
  await saveLink(moved);
  return moved;
}

async function round(asked: boolean, missing?: 'delete' | 'restore'): Promise<void> {
  if (state.link === undefined) await loadLink();
  let link = state.link;
  if (!link) return;
  try {
    if (asked) set({ busy: true, trouble: null });
    link = await findLinked(link, asked);
    line ??= new Line(link, postTo(link.address));
    if (!asked && !missing && (await line.ask<{ version: number }>({ do: 'version' })).version === inStepWith && (await sameAsAgreed())) {
      set({ trouble: null, lastSync: Date.now() });
      return;
    }
    let r = await syncRound(line, phoneDevice, missing);
    let received = r.received;
    // Something changed on either side while it ran: go again, but not for ever.
    for (let i = 0; i < 3 && !r.held && (r.version < 0 || !(await sameAsAgreed())); i++) {
      r = await syncRound(line, phoneDevice);
      received += r.received;
    }
    inStepWith = r.held ? -1 : r.version;
    set({ lastSync: Date.now(), trouble: null, held: r.held });
    await AsyncStorage.setItem(SYNC_KEYS.LINK, JSON.stringify({ ...link, lastSync: state.lastSync }));
    if (received > 0) {
      registerCustomExercises(await getCustomExercises());
      arrivals.forEach(fn => fn());
    }
  } catch (e: any) {
    line = null;
    if (e instanceof Unreachable) set({ trouble: { kind: 'away', text: e.message } });
    else if (e instanceof Unlinked) set({ trouble: { kind: 'unlinked', text: e.message } });
    else set({ trouble: { kind: 'error', text: e?.message || "That didn't work. It will try again." } });
  } finally {
    if (state.busy) set({ busy: false });
  }
}

/** One at a time; asking again while one runs waits for it, then runs once more. */
export async function syncNow(asked = true, missing?: 'delete' | 'restore'): Promise<void> {
  while (running) {
    if (!asked) return running;
    await running;
  }
  running = round(asked, missing).finally(() => { running = null; });
  return running;
}

// ─── Linking ────────────────────────────────────────────────────────────────

const phoneName = () => {
  const c = Platform.constants as { Model?: string; Brand?: string };
  return Platform.OS === 'android' && c.Model ? c.Model : 'Phone';
};

/**
 * Links with the PC that shows this code. A copy of everything is saved to
 * Downloads first. Gives back what there is to say about it.
 */
export async function linkWithCode(code: string, address?: string): Promise<string> {
  let pcs: FoundPc[];
  if (address) {
    const pc = await hello(address, 8000);
    pcs = pc ? [pc] : [];
  } else {
    const here = await myStreet();
    if (!here) throw new Error('Connect this phone to the same Wi-Fi as your PC, then try again.');
    pcs = await look(here, undefined, true);
  }
  if (pcs.length === 0) {
    throw new Error("Couldn't find your PC. Check that Smick is open on it, that both are on the same Wi-Fi, and that Windows was allowed to let it through.");
  }
  let link: Link | null = null;
  let why: unknown = null;
  for (const pc of pcs) {
    try {
      link = await linkTo(postTo(pc.address), pc, code, phoneName());
      break;
    } catch (e) {
      why = e;
    }
  }
  if (!link) throw why;

  let copy = '';
  if (Platform.OS === 'android' && (await getWorkouts()).length > 0) {
    try {
      const name = await saveToPhone(await exportAllData(), `smick-backup-before-linking-${new Date().toISOString().slice(0, 10)}.json`, JSON_FILE);
      copy = ` A backup of everything was saved in Downloads first, as ${name}.`;
    } catch {
      copy = ' The backup to Downloads could not be saved, but linking only adds to your data.';
    }
  }
  // So the PC learns the unit even if no setting was ever changed.
  await saveProfile(await getProfile());
  await AsyncStorage.removeItem(SYNC_KEYS.AGREED);
  await saveLink(link);
  set({ held: null, trouble: null, lastSync: null });
  await inBackground(true);
  await syncNow();
  return `Linked to ${link.pcName}.${copy}`;
}

export async function unlink(): Promise<void> {
  const link = state.link;
  await inBackground(false);
  if (link) await new Line(link, postTo(link.address)).ask({ do: 'unlink' }).catch(() => {});
  await saveLink(null);
  set({ lastSync: null, trouble: null, held: null });
}

// ─── By itself ──────────────────────────────────────────────────────────────

const TASK = 'iron-forge-sync';
/** While the app is open. A check that finds nothing new is one small message each way. */
const EVERY = 20000;

const canRunInBackground = Platform.OS === 'android';

/** Has to be called as the app's code loads, before any screen: Android starts the code without one. */
export function defineBackgroundSync(): void {
  if (!canRunInBackground) return;
  const { defineTask } = require('expo-task-manager') as typeof import('expo-task-manager');
  const { BackgroundTaskResult } = require('expo-background-task') as typeof import('expo-background-task');
  defineTask(TASK, async () => {
    await syncNow(false);
    return BackgroundTaskResult.Success;
  });
}

async function inBackground(on: boolean): Promise<void> {
  if (!canRunInBackground) return;
  try {
    const task = require('expo-background-task') as typeof import('expo-background-task');
    if (on) await task.registerTaskAsync(TASK, { minimumInterval: 15 });
    else await task.unregisterTaskAsync(TASK);
  } catch {
    // Without it the phone still syncs whenever the app is open.
  }
}

/** Starts it all; called once, by the app. */
export function startSync(): () => void {
  let soon: ReturnType<typeof setTimeout> | undefined;
  let quietUntil = 0;
  const check = async () => {
    if (AppState.currentState !== 'active' || !state.link || Date.now() < quietUntil) return;
    await syncNow(false);
    // Away from the PC there is no hurry.
    quietUntil = state.trouble?.kind === 'away' ? Date.now() + 60000 : 0;
  };
  loadLink().then(() => {
    if (state.link) { inBackground(true); check(); }
  });
  const every = setInterval(check, EVERY);
  const stopSaved = onSaved(() => {
    // Everything was cleared: the link went with it.
    AsyncStorage.getItem(SYNC_KEYS.LINK).then(raw => { if (!raw && state.link) { line = null; set({ link: null, lastSync: null, held: null, trouble: null }); } });
    clearTimeout(soon);
    soon = setTimeout(check, 1500);
  });
  const app = AppState.addEventListener('change', s => {
    if (s === 'active') { quietUntil = 0; check(); }
  });
  return () => { clearInterval(every); clearTimeout(soon); stopSaved(); app.remove(); };
}
