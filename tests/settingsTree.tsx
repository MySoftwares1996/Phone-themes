// Settings as a whole, worked the way a person does: by the names on its rows. What is mocked stays in each test file.
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

type Node = ReactTestInstance;
const updates = { supported: false, isUpdatePending: false, manual: 'idle', busy: false, checkNow: () => {}, apply: () => {} };

export async function openSettings({ onAddWidgets = () => {} }: { onAddWidgets?: () => void } = {}) {
  const { HelpSheet } = require('../src/components/HelpSheet');
  const { LauncherSettingsProvider } = require('../src/settings/LauncherSettings');
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(
      <LauncherSettingsProvider>
        <HelpSheet visible updates={updates} onAddWidgets={onAddWidgets} />
      </LauncherSettingsProvider>,
    );
  });
  return treeOf(r);
}

/** Works any tree by the names on it. */
export function treeOf(r: ReactTestRenderer) {
  // The page in front is the last one drawn, and a question asked is drawn after all of them.
  const named = (label: string) =>
    r.root.findAll((n) => typeof n.props?.onPress === 'function' && (n.props.accessibilityLabel === label || n.props.title === label)).at(-1) ??
    r.root.findAll((n) => typeof n.props?.onPress === 'function' && n.findAll((c) => c.props?.children === label).length > 0).at(-1);
  const title = () => r.root.findAll((n: Node) => n.props?.accessibilityRole === 'header' && typeof n.type === 'string' && n.props.numberOfLines === 1).at(-1)?.props.children as string | undefined;
  const tap = async (label: string) => {
    let hit = named(label);
    // What is for the look and the screens is one page further, under Themes.
    if (!hit && !title() && named('Themes')) {
      await act(async () => void (await named('Themes')!.props.onPress()));
      hit = named(label);
    }
    if (!hit) throw new Error(`Nothing to tap named "${label}"`);
    await act(async () => void (await hit.props.onPress()));
  };
  const field = (label: string) => r.root.findAll((n: Node) => n.props?.accessibilityLabel === label && typeof n.props.onChangeText === 'function').at(-1)!;
  return {
    root: r.root,
    unmount: () => act(() => r.unmount()),
    named,
    tap,
    /** The names tapped one after another. */
    go: async (...labels: string[]) => {
      for (const label of labels) await tap(label);
    },
    /** Whether a switch is on. */
    isOn: (label: string) => r.root.findAll((n: Node) => n.props?.accessibilityRole === 'switch' && n.props.accessibilityLabel === label).at(-1)?.props.accessibilityState.checked as boolean | undefined,
    field,
    type: (label: string, text: string) => act(async () => field(label).props.onChangeText(text)),
    shows: (text: string) => JSON.stringify(r.toJSON()).includes(text),
    /** The name at the top of the page in front. */
    title,
  };
}
export type Tree = ReturnType<typeof treeOf>;
