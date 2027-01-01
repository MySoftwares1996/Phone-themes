import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { hasMessages, learn, Native, onNative } from '../messages/native';
import { useKept } from '../settings/kept';
import { noted } from '../support/errorLog';
import { monthStart, paymentOf, sums, tidy, type Payment } from './read';

export const MONTH_STARTS = [1, 5, 10, 15, 25] as const;
export const LIMITS = [0, 5000, 10000, 15000, 20000, 30000, 50000, 75000, 100000] as const;

/** Settings → Widgets → Money card. */
export function useMoneySettings() {
  const first = Number(useKept('moneyFirst')) || 1;
  const limit = Number(useKept('moneyLimit')) || 0;
  const hide = useKept('moneyHide') === 'on';
  return { first, limit, hide };
}

const named = (sender: string) => /[a-z]/i.test(sender);
/** What was read, kept while the app runs: a chat is read again only after a newer message in it. */
const read = new Map<number, { at: number; from: number; list: Payment[] }>();

async function paymentsSince(from: number): Promise<Payment[]> {
  const chats = (await Native.chats()).filter((c) => c.at >= from && c.who.length === 1 && named(c.who[0].number));
  const all: Payment[] = [];
  for (const c of chats) {
    const before = read.get(c.id);
    if (!before || before.at !== c.at || before.from > from) {
      const list: Payment[] = [];
      let at = 0;
      // A bank that writes much fills more than one page.
      for (let page = 0; page < 6; page++) {
        const got = await Native.messages(c.id, at, 100);
        for (const m of got) {
          const p = m.at >= from ? paymentOf(m) : null;
          if (p) list.push(p);
        }
        const oldest = Math.min(...got.map((m) => m.at));
        if (got.length < 100 || oldest < from) break;
        at = oldest;
      }
      read.set(c.id, { at: c.at, from, list });
    }
    all.push(...read.get(c.id)!.list.filter((p) => p.at >= from));
  }
  return tidy(all);
}

export type Money = { state: 'none' | 'ask' | 'reading' | 'there'; list: Payment[]; spent: number; came: number; today: number };

/** This month's payments, out of the bank's messages on this phone. They are read here and go nowhere. */
export function useMoney(active: boolean, first: number): Money {
  const [list, setList] = useState<Payment[] | null>(null);
  const [may, setMay] = useState(() => hasMessages && Native.isDefault());
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    if (!active || !hasMessages) return;
    let gone = false;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      await learn();
      if (gone) return;
      const ok = Native.isDefault();
      setMay(ok);
      setDay(new Date().toDateString());
      if (!ok) return;
      const got = await paymentsSince(monthStart(new Date(), first));
      if (!gone) setList(got);
    };
    const soon = (ms: number) => {
      clearTimeout(wait);
      wait = setTimeout(() => load().catch(noted('Money')), ms);
    };
    soon(0);
    const off = onNative('changed', () => soon(800));
    const back = AppState.addEventListener('change', (s) => s === 'active' && soon(300));
    return () => {
      gone = true;
      clearTimeout(wait);
      off();
      back.remove();
    };
  }, [active, first]);
  return useMemo(() => {
    const all = list ?? [];
    return { state: !hasMessages ? 'none' : !may ? 'ask' : list ? 'there' : 'reading', list: all, ...sums(all, day ? new Date() : new Date(0)) } as Money;
  }, [list, may, day]);
}
