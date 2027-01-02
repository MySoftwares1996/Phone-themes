import React, {createContext, useCallback, useContext, useMemo, useState} from 'react';
import {View} from 'react-native';
import {Text} from '../design/systemFont';
import {Sheet, Switch} from './components/ui';
import {Icon} from './components/Icon';
import {Tap} from './components/Tap';
import {Native, Sim, quiet} from './native';
import {getPref, setPref} from './prefs';
import {useTheme} from './theme';

export const SIM_COLORS = ['#34C759', '#0088FF', '#FF8D28', '#AF52DE'];

/** A SIM's number on its own colour. */
export function SimSign({n, size = 40}: {n: number; size?: number}) {
  return (
    <View style={{width: size, height: size, borderRadius: size / 2, backgroundColor: SIM_COLORS[n % SIM_COLORS.length], alignItems: 'center', justifyContent: 'center'}}>
      <Text style={{color: '#fff', fontWeight: '700', fontSize: size * 0.43}}>{n + 1}</Text>
    </View>
  );
}

interface DialCtx {
  call: (number: string) => void;
  voicemail: () => void;
}
const Ctx = createContext<DialCtx>({call: () => {}, voicemail: () => {}});
export const useDial = () => useContext(Ctx);

// The SIM list rarely changes, so it is read ahead of time: a tap on a number must not wait for the phone's
// subscription database (that wait was a visible delay before every call).
let simsCache: Sim[] | null = null;
let simsLoading: Promise<Sim[]> | null = null;
function refreshSims(): Promise<Sim[]> {
  simsLoading ??= Native.sims()
    .then(list => (simsCache = list))
    .catch(() => simsCache ?? [])
    .finally(() => {
      simsLoading = null;
    });
  return simsLoading;
}
refreshSims();

/** Placing calls: on dual-SIM phones asks which SIM unless a default is saved (never for emergency numbers). */
export function DialProvider({children}: {children: React.ReactNode}) {
  const t = useTheme();
  const [pending, setPending] = useState<{number: string; sims: Sim[]} | null>(null);
  const [always, setAlways] = useState(false);

  const call = useCallback(async (number: string) => {
    if (!number.trim()) return;
    try {
      // Read before the permission was given, or before the phone knew its SIMs, there are none: asked again, or the first
      // call goes out on a SIM nobody chose.
      const sims = simsCache?.length ? simsCache : await refreshSims();
      refreshSims(); // keep the copy fresh for the next call
      if (sims.length < 2) {
        await Native.placeCall(number, null);
        return;
      }
      if (await Native.isEmergency(number)) {
        await Native.placeCall(number, null);
        return;
      }
      const saved = getPref('default_sim');
      if (saved && sims.some(s => s.id === saved)) await Native.placeCall(number, saved);
      else setPending({number, sims});
    } catch {
      await Native.placeCall(number, null).catch(quiet);
    }
  }, []);

  const voicemail = useCallback(() => {
    Native.placeVoicemail().catch(quiet);
  }, []);

  const value = useMemo(() => ({call, voicemail}), [call, voicemail]);
  const pick = (sim: Sim) => {
    if (!pending) return;
    if (always) setPref('default_sim', sim.id);
    Native.placeCall(pending.number, sim.id).catch(quiet);
    setPending(null);
    setAlways(false);
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <Sheet visible={pending !== null} onClose={() => setPending(null)} title="Call With" scroll={false}>
        <View style={{paddingHorizontal: 16, paddingBottom: 18}}>
          {pending?.sims.map((sim, i) => (
            <Tap key={sim.id} onPress={() => pick(sim)} accessibilityRole="button" accessibilityLabel={`SIM ${i + 1}, ${sim.label}`} scaleTo={0.97} style={{marginBottom: 10}}>
              <View style={{flexDirection: 'row', alignItems: 'center', height: 68, borderRadius: 34, backgroundColor: t.sheetCard, paddingLeft: 14, paddingRight: 20}}>
                <SimSign n={i} />
                <View style={{flex: 1, marginLeft: 13}}>
                  <Text style={{color: t.text, fontSize: 17, fontWeight: '600'}} numberOfLines={1}>{sim.label}</Text>
                  <Text style={{color: t.sub, fontSize: 14}}>{sim.number && sim.number.length > 4 ? `SIM ${i + 1} · •••• ${sim.number.slice(-4)}` : `SIM ${i + 1}`}</Text>
                </View>
                <Icon name="phoneFill" size={21} color={t.green} />
              </View>
            </Tap>
          ))}
          <View style={{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8}}>
            <Text style={{color: t.text, fontSize: 17, flex: 1}}>Always use this SIM</Text>
            <Switch value={always} onValueChange={setAlways} label="Always use this SIM" />
          </View>
        </View>
      </Sheet>
    </Ctx.Provider>
  );
}
