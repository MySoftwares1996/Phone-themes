import { requireOptionalNativeModule } from 'expo';
import { BackHandler, PermissionsAndroid, type Permission } from 'react-native';

/** One of the people of a chat. Without a name the number is not in the phone's contacts. */
export type Who = { number: string; name: string | null; photo: string | null; star: boolean };
export type Chat = { id: number; at: number; last: string; picture: boolean; unread: number; who: Who[] };
export type File = { uri: string; type: string; name: string };
export type State = 'in' | 'sending' | 'sent' | 'delivered' | 'failed' | 'waits' | 'draft';
export type Message = {
  /** "s12" an SMS, "m3" a picture message. */
  id: string;
  thread: number;
  at: number;
  text: string;
  mine: boolean;
  from: string;
  sub: number;
  state: State;
  code: string | null;
  subject?: string;
  files?: File[];
};
/** What goes out later by itself. */
export type Plan = { id: string; kind: 'send' | 'remind'; at: number; thread: number; to: string[]; text: string; picture?: string; sub: number; together: boolean };
export type Sims = { usual: number; list: { sub: number; slot: number; name: string }[] };
/** What another app or a notification opened this one for. */
/** `here`: for the chat that is open, from the theme's own keyboard. */
export type Asked = { thread?: number; to?: string[]; text?: string; picture?: string; here?: boolean };
export type Send = { to: string[]; text: string; picture?: string; sub: number; together: boolean };

type Module = {
  isDefault(): boolean;
  front(): 'messages' | null;
  open(thread: string | null): void;
  openSettings(): void;
  showing(thread: number): void;
  askDefaultAsync(): Promise<boolean>;
  openDefaults(): boolean;
  openAppPage(): void;
  mayBeRestricted(): boolean;
  chatsAsync(): Promise<string>;
  messagesAsync(thread: number, before: number, most: number): Promise<string>;
  searchAsync(words: string): Promise<string>;
  threadAsync(to: string[]): Promise<number>;
  readAsync(thread: number): Promise<void>;
  deleteAsync(ids: string[]): Promise<number>;
  deleteChatAsync(thread: number): Promise<number>;
  tidyAsync(): Promise<void>;
  sendAsync(json: string): Promise<number>;
  againAsync(id: string): Promise<void>;
  fetchAsync(id: string): Promise<void>;
  planAsync(json: string): Promise<string>;
  plannedAsync(thread: number): Promise<string>;
  dropPlanAsync(id: string): Promise<string | null>;
  peopleAsync(): Promise<string>;
  sims(): string;
  saved(key: string): string | null;
  save(key: string, json: string | null): void;
  copy(text: string): void;
  pictureAsync(from: 'camera' | 'photos'): Promise<string | null>;
  placeAsync(): Promise<string | null>;
  speakAsync(): Promise<string | null>;
  addListener(name: 'changed' | 'open' | 'front', l: (e: { json: string | null }) => void): { remove(): void };
};

/** The phone side (modules/messages). Missing in older builds of the app. */
const N = requireOptionalNativeModule<Module>('Messages');
export const hasMessages = !!N;

function parse<T>(json: string | null | undefined, or: T): T {
  try {
    return json ? (JSON.parse(json) as T) : or;
  } catch {
    return or;
  }
}

/**
 * The first APK with this app asks Android in a way that may say no to the message app itself (seen on ColorOS). The app never
 * asks for these two by itself: they come with being the message app, and go with it.
 */
const COMES_WITH: Permission[] = ['android.permission.READ_SMS', 'android.permission.RECEIVE_SMS'];
let has = false;
/** To be asked before `isDefault`, wherever it may have changed. */
export async function learn(): Promise<void> {
  if (!N) return;
  const all = await Promise.all(COMES_WITH.map((p) => PermissionsAndroid.check(p))).catch(() => [false]);
  has = all.every(Boolean);
}
/** For a phone that has made it the message app and kept these back. False: Android does not even ask. */
export async function letIn(): Promise<boolean> {
  const said = await PermissionsAndroid.requestMultiple([...COMES_WITH, 'android.permission.SEND_SMS']);
  await learn();
  return !Object.values(said).includes('never_ask_again');
}

/** Calls just fail where the module is missing. */
export const Native = {
  isDefault: () => (N?.isDefault() ?? false) || has,
  askDefault: () => N!.askDefaultAsync(),
  openDefaults: () => N?.openDefaults(),
  openAppPage: () => N?.openAppPage(),
  mayBeRestricted: () => N?.mayBeRestricted() ?? false,
  openSettings: () => N?.openSettings(),
  showing: (thread: number) => N?.showing(thread),
  chats: async () => parse<Chat[]>(await N!.chatsAsync(), []),
  messages: async (thread: number, before = 0, most = 60) => parse<Message[]>(await N!.messagesAsync(thread, before, most), []),
  search: async (words: string) => parse<Message[]>(await N!.searchAsync(words), []),
  thread: (to: string[]) => N!.threadAsync(to),
  read: (thread: number) => N!.readAsync(thread),
  remove: (ids: string[]) => N!.deleteAsync(ids),
  removeChat: (thread: number) => N!.deleteChatAsync(thread),
  tidy: () => N!.tidyAsync(),
  send: (what: Send) => N!.sendAsync(JSON.stringify(what)),
  again: (id: string) => N!.againAsync(id),
  fetch: (id: string) => N!.fetchAsync(id),
  plan: (what: Omit<Plan, 'id'>) => N!.planAsync(JSON.stringify(what)),
  planned: async (thread: number) => parse<Plan[]>(await N!.plannedAsync(thread), []),
  dropPlan: (id: string) => N!.dropPlanAsync(id),
  people: async () => parse<Who[]>(await N!.peopleAsync(), []),
  sims: () => parse<Sims>(N?.sims(), { usual: -1, list: [] }),
  saved: <T>(key: string, or: T): T => parse<T>(N?.saved(key), or),
  save: (key: string, value: unknown) => N?.save(key, value === undefined ? null : JSON.stringify(value)),
  copy: (text: string) => N?.copy(text),
  picture: (from: 'camera' | 'photos') => N!.pictureAsync(from),
  place: () => N!.placeAsync(),
  speak: () => N!.speakAsync(),
};

export function openMessages(thread?: number) {
  if (!N) return false;
  N.open(thread === undefined ? null : String(thread));
  return true;
}

/** "messages" while this app is in front. */
export const front = () => N?.front() ?? null;

export function onNative(name: 'changed' | 'open' | 'front', l: (json: string | null) => void): () => void {
  const sub = N?.addListener(name, (e) => l(e?.json ?? null));
  return () => sub?.remove();
}

/** What 'open' brings. */
export function parseAsked(json: string | null | undefined): Asked | null {
  try {
    return json ? (JSON.parse(json) as Asked) : null;
  } catch {
    return null;
  }
}

/** Android's Back, only while this app is in front: every screen of the launcher shares one JavaScript. */
export function onBack(handler: () => boolean) {
  return BackHandler.addEventListener('hardwareBackPress', () => front() === 'messages' && handler());
}
