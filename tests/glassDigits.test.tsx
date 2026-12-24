import { Image } from 'react-native';
import { act, create } from 'react-test-renderer';

import { LockClock } from '../src/lockscreen/LockClock';

const look = { style: 'tallGlass', font: 'stretch', color: 'white', finish: 'contrast', clarity: 0.55, weight: 'light', align: 'center', size: 150 } as const;
const draw = async (change = {}) => {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<LockClock now={new Date(2026, 0, 1, 9, 41)} format={() => '9:41'} look={{ ...look, ...change }} maxWidth={330} />);
  });
  return tree.root.findAllByType(Image);
};

test('Tall glass is drawn with the edged digit pictures: a body and an edge for each character', async () => {
  expect(await draw()).toHaveLength(8);
});

test('another font picked by hand is drawn as text', async () => {
  expect(await draw({ font: 'serif' })).toHaveLength(0);
});
