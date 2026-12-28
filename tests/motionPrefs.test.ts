import { reduceMotion } from '../src/design/motionPrefs';

describe('reduce motion', () => {
  it('plays animations until the phone says otherwise', () => {
    expect(reduceMotion()).toBe(false);
  });
});
