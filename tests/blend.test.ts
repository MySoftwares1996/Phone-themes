import { over } from '../src/design/blend';

test('a see-through colour over a solid one, at the opacity asked for', () => {
  expect(over('rgba(100,200,0,0.5)', [0, 0, 100], 0.9)).toBe('rgba(50,100,50,0.9)');
  expect(over('rgba(10,20,30,0.5)', [10, 20, 30], 0)).toBe('rgba(10,20,30,0)');
});
