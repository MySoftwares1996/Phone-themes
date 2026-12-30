import React, {createContext, useCallback, useContext, useMemo, useState} from 'react';
import {View} from 'react-native';
import {Text} from '../design/systemFont';
import {Sheet, Switch} from './components/ui';
import {Tap} from './components/Tap';
import {Glass} from './components/glass';
import {Native, Sim, quiet} from './native';
import {getPref, setPref} from './prefs';
import {useTheme} from './theme';

const SIM_COLORS = ['#30C35B', '#0A7CFF', '#FF9500', '#AF52DE'];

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
      <Sheet visible={pending !== null} onClose={() => setPending(null)} title="Call with" scroll={false}>
        <View style={{paddingHorizontal: 16, paddingBottom: 16}}>
          {pending?.sims.map((sim, i) => (
            <Tap key={sim.id} onPress={() => pick(sim)} accessibilityRole="button" accessibilityLabel={`SIM ${i + 1}, ${sim.label}`} scaleTo={0.97} style={{marginBottom: 10}}>
              <Glass radius={20} style={{flexDirection: 'row', alignItems: 'center', padding: 14}}>
                <View style={{width: 40, height: 40, borderRadius: 12, backgroundColor: SIM_COLORS[i % SIM_COLORS.length], alignItems: 'center', justifyContent: 'center', marginRight: 14}}>
                  <Text style={{color: '#fff', fontWeight: '800', fontSize: 17}}>{i + 1}</Text>
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: t.text, fontSize: 16.5, fontWeight: '600'}} numberOfLines={1}>{sim.label}</Text>
                  <Text style={{color: t.sub, fontSize: 13.5, marginTop: 1}}>{sim.number && sim.number.length > 4 ? `SIM ${i + 1} · •••• ${sim.number.slice(-4)}` : `SIM ${i + 1}`}</Text>
                </View>
              </Glass>
            </Tap>
          ))}
          <Glass radius={16} style={{flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10}}>
            <Text style={{color: t.text, fontSize: 15.5, flex: 1}}>Always use this SIM</Text>
            <Switch value={always} onValueChange={setAlways} label="Always use this SIM" />
          </Glass>
        </View>
      </Sheet>
    </Ctx.Provider>
  );
}
