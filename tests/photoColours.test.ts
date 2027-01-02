// One's own photo as the wallpaper: the status bar's strip, the recent apps and the glass take the photo's colours, not those
// of the picture hung before.
import { coloursOf, stripesOfPixels } from '../src/wallpaper/photoColours';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { addListener: () => ({ remove: () => {} }), getSetting: () => null, setSetting: () => {} } }));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: () => null, Image: () => null }));

/** A photo 4 dots wide and 10 high: light sky at the top, green in the middle, dark ground at its foot. */
function photo(): { width: number; height: number; data: Uint8Array } {
  const width = 4;
  const height = 10;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const c = y < 2 ? [200, 220, 250] : y < 8 ? [40, 160, 60] : [20, 20, 20];
      data.set([...c, 255], (y * width + x) * 4);
    }
  return { width, height, data };
}

test('a photo gives its top, middle and foot', () => {
  expect(stripesOfPixels(photo())).toEqual(['#c8dcfa', '#28a03c', '#141414']);
});

test('nothing to be seen yet: no colours', () => {
  expect(stripesOfPixels({ width: 2, height: 2, data: new Uint8Array(16) })).toBeUndefined();
});

test('with a photo, never the colours of the picture hung before', () => {
  const picture = { colors: ['#111111', '#222222', '#333333'] } as never;
  expect(coloursOf({ picture, photo: '' }, null, ['#000000'])).toEqual(['#111111', '#222222', '#333333']);
  expect(coloursOf({ picture, photo: 'file:///a.jpg' }, ['#c8dcfa', '#28a03c', '#141414'], ['#000000'])).toEqual(['#c8dcfa', '#28a03c', '#141414']);
  expect(coloursOf({ picture, photo: 'file:///a.jpg' }, null, ['#000000'])).toEqual(['#000000']);
});
