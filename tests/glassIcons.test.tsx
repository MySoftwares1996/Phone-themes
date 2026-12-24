import { glassKind, rememberLabels } from '../src/icons/glassIcons';

test('everyday apps get the glass picture, by package or by the maker’s app name', () => {
  expect(glassKind('com.coloros.gallery3d')).toBe('photos');
  expect(glassKind('com.google.android.gm')).toBe('mail');
  expect(glassKind('com.google.android.gm@10')).toBe('mail');
  rememberLabels([
    { packageName: 'com.oplus.newgallery', label: 'Gallery' },
    { packageName: 'com.example.bank', label: 'Wallet' },
  ]);
  expect(glassKind('com.oplus.newgallery')).toBe('photos');
  // Someone else's app keeps its own picture, whatever it is called.
  expect(glassKind('com.example.bank')).toBeNull();
});
