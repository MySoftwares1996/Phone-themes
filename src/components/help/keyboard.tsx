import { useEffect, useState } from 'react';
import { AppState, ToastAndroid } from 'react-native';

import { TextInput } from '../../design/systemFont';
import { Keyboard, LANGUAGES, readKeyboard, readShorts, saveKeyboard, turnOff, turnOn, type KeyboardOptions, type Language } from '../../keyboard';
import { Choice } from './choice';
import { Go } from './Go';
import { Card, DIM, FILL, Footer, Heading, INK, Row, SwitchRow, TINTS } from './ui';

const FEELS = { off: 'Off', soft: 'Soft', strong: 'Strong' } as const;
const LOOKS = { phone: 'Automatic', light: 'Light', dark: 'Dark' } as const;
const SIZES = { small: 'Small', normal: 'Normal', large: 'Large' } as const;
const all = <T extends string>(of: Record<T, string>) => Object.keys(of) as T[];

/** Settings → Keyboard. */
export function KeyboardSettings() {
  const [state, setState] = useState(() => Keyboard?.state() ?? 'off');
  const [options, setOptions] = useState(readKeyboard);
  const [tried, setTried] = useState('');
  const [sees, setSees] = useState(() => !!Keyboard?.seesPictures?.());
  const chosen = state === 'chosen';
  // Android's list and question are other windows: looked at again on the way back, and a few times after a tap.
  useEffect(() => {
    const look = () => {
      setState(Keyboard?.state() ?? 'off');
      setSees(!!Keyboard?.seesPictures?.());
    };
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    const again = setInterval(look, 1500);
    return () => {
      sub.remove();
      clearInterval(again);
    };
  }, []);
  const change = (part: Partial<KeyboardOptions>) => {
    setOptions((now) => ({ ...now, ...part }));
    saveKeyboard(part);
  };
  const flag = (key: 'offers' | 'mends' | 'capitals' | 'slides' | 'dots' | 'bubbles' | 'learns' | 'marks' | 'digits' | 'symbols' | 'sound') => ({ value: options[key], onValueChange: (on: boolean) => change({ [key]: on }) });
  const language = (l: Language, on: boolean) => {
    const next = all(LANGUAGES).filter((o) => (o === l ? on : options.languages.includes(o)));
    if (next.length) change({ languages: next });
  };
  return (
    <>
      <Card icons>
        <SwitchRow
          title="Use this keyboard"
          subtitle={chosen ? 'In every app on the phone' : 'One tap, then every app has it'}
          icon="keypad"
          tint={TINTS.blue}
          value={chosen}
          onValueChange={(on) => {
            (on ? turnOn : turnOff)();
            setTimeout(() => setState(Keyboard?.state() ?? 'off'), 300);
          }}
        />
        {state === 'on' && <Row title="Choose it" subtitle="Tap, then pick “Phone Themes keyboard”" icon="alert" tint={TINTS.orange} onPress={() => Keyboard?.choose()} chevron />}
        {state === 'off' && <Row title="Switch did not work?" subtitle="Tap, turn on “Phone Themes keyboard”, then come back" icon="help" tint={TINTS.grey} onPress={() => Keyboard?.openList()} chevron />}
      </Card>
      {chosen && (
        <Card>
          <TextInput
            value={tried}
            onChangeText={setTried}
            placeholder="Try it here"
            placeholderTextColor={DIM}
            accessibilityLabel="Try the keyboard here"
            style={{ minHeight: 50, paddingHorizontal: 16, color: INK, backgroundColor: FILL, fontSize: 17 }}
          />
        </Card>
      )}
      <Heading>Languages</Heading>
      <Card>
        {all(LANGUAGES).map((l) => (
          <SwitchRow key={l} title={LANGUAGES[l]} value={options.languages.includes(l)} onValueChange={(on) => language(l, on)} />
        ))}
      </Card>
      <Footer>
        {Keyboard?.seesPictures
          ? 'Hold the 123 key to change the language or to type with one hand. Hold the comma key for emoji.'
          : 'Hold the smiley on the keyboard to change the language or to type with one hand.'}
      </Footer>
      {Keyboard?.seesPictures && (
        <>
          <Heading>Pictures</Heading>
          <Card>
            <SwitchRow
              title="Screenshots and recordings"
              subtitle={sees ? 'New ones over the keys. One tap sends them' : 'Tap, then choose “Allow all”'}
              value={options.shots && sees}
              onValueChange={(on) => {
                change({ shots: on });
                if (on && !sees) Keyboard?.askPictures?.();
              }}
            />
          </Card>
        </>
      )}
      {Keyboard?.hasClips?.() && (
        <>
          <Heading>Less typing</Heading>
          <Card>
            <Go page="shorts" title="Short words" subtitle="Type “adr”, get your whole address" value={String(readShorts().length || 'None')} />
            <SwitchRow title="Copied words" subtitle="What you copied last, one tap away" value={options.clips} onValueChange={(clips) => change({ clips })} />
          </Card>
          <Footer>Copied words stay on this phone for a day. A pinned one stays. Passwords are never kept.</Footer>
        </>
      )}
      <Heading>Typing</Heading>
      <Card>
        <SwitchRow title="Comma and full stop" subtitle={Keyboard?.seesPictures ? 'Beside the space bar. Hold the full stop for ? ! : ;' : 'Beside the space bar. Hold them for ; : ? !'} {...flag('marks')} />
        <SwitchRow title="Numbers on the top row" subtitle="Hold a letter: Q is 1, W is 2" {...flag('digits')} />
        <SwitchRow title="Symbols on the other letters" subtitle="Hold a letter: A is @, D is ₹. Slide for more" {...flag('symbols')} />
        <SwitchRow title="Next words" subtitle="Over the keys, in grey too" {...flag('offers')} />
        <SwitchRow title="Fix typing mistakes" subtitle="Back brings your own word again" {...flag('mends')} />
        <SwitchRow title="Slide to type" subtitle="Go from letter to letter (English)" {...flag('slides')} />
        <SwitchRow title="Capital letters by itself" {...flag('capitals')} />
        <SwitchRow title="Two spaces make a full stop" {...flag('dots')} />
      </Card>
      <Heading>Look and feel</Heading>
      <Card>
        <Choice title="Light or dark" options={all(LOOKS)} value={options.look} name={(v) => LOOKS[v]} onChange={(look) => change({ look })} />
        <Choice title="Size" options={all(SIZES)} value={options.size} name={(v) => SIZES[v]} onChange={(size) => change({ size })} />
        <Choice title="Vibration" options={all(FEELS)} value={options.feel} name={(v) => FEELS[v]} onChange={(feel) => change({ feel })} />
        <SwitchRow title="Sound" {...flag('sound')} />
        <SwitchRow title="Large letter over the finger" {...flag('bubbles')} />
      </Card>
      <Heading>Your words</Heading>
      <Card>
        <SwitchRow title="Learn my words" subtitle="They stay on this phone" {...flag('learns')} />
        <Row
          title="Forget learnt words"
          danger
          onPress={() => {
            Keyboard?.forget();
            ToastAndroid.show('Forgotten', ToastAndroid.SHORT);
          }}
        />
      </Card>
      <Footer>What you type is never sent anywhere. In password boxes nothing is learnt. Word lists: wordfreq and en-te (CC BY-SA 4.0), SCOWL, wordsegment, emojibase.</Footer>
    </>
  );
}
