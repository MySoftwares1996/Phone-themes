import { answer } from '../src/sums';

test('sums are worked out, the usual way round', () => {
  expect(answer('250*4')).toBe(1000);
  expect(answer('2+3x4')).toBe(14);
  expect(answer('(2+3)×4')).toBe(20);
  expect(answer('1,200 + 18%')).toBe(1416);
  expect(answer('500-10%')).toBe(450);
  expect(answer('200*10%')).toBe(20);
  expect(answer('0.1+0.2=')).toBe(0.3);
  expect(answer('-5+2')).toBe(-3);
});

test('what is not a sum gets no answer', () => {
  for (const text of ['', '42', '-5', '+919000000000', 'maps', '2+', '1/0', '((2+3)', '2++3', '5%', '1.2.3+1', '('.repeat(100000) + '1+1']) expect(answer(text)).toBeNull();
});
