import { monthStart, paymentOf, rupees, sums, tidy, type Payment } from '../../src/money/read';

const say = (text: string, from = 'VM-HDFCBK-S', at = 1000, id = 's1', thread = 1) => paymentOf({ id, thread, at, text, from, mine: false });
const sum = (text: string, from?: string) => {
  const p = say(text, from);
  return p && [p.out ? 'out' : 'in', p.rupees, p.who];
};

test('payments as the banks write them', () => {
  expect(sum('Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo CORNER STORE\nOn 01/01/27\nRef 700112345678\nNot You? Call 18002586161')).toEqual(['out', 250, 'CORNER STORE']);
  expect(sum('Rs.1,499.00 debited from A/c XX1234 on 01-01-27 to VPA shop@ybl (UPI Ref No 700112345678)')).toEqual(['out', 1499, 'shop']);
  expect(sum('INR 2,340.50 spent on your Credit Card XX99 at FRESH MART on 01-Jan-27. Avl limit INR 90,000', 'AX-ICICIT-S')).toEqual(['out', 2340.5, 'FRESH MART']);
  expect(sum('ICICI Bank Acct XX123 debited for Rs 300.00 on 01-Jan-27; RAVI STORES credited. UPI:700112345679.')).toEqual(['out', 300, 'RAVI STORES']);
  expect(sum('Dear UPI user A/C X1234 debited by Rs 60.0 on date 01Jan27 trf to TEA STALL Refno 700112345670')).toEqual(['out', 60, 'TEA STALL']);
  expect(sum('Rs 2000 withdrawn from ATM at MAIN ROAD on 01Jan27. Bal Rs 8000')).toEqual(['out', 2000, 'MAIN ROAD']);
  expect(sum('Your A/c XX1234 is credited with Rs.45,000.00 on 01-01-27 by NEFT from ACME LTD. Avl bal Rs 52,000')).toEqual(['in', 45000, 'ACME LTD']);
  expect(sum('₹500 received from ASHA on 01-01-27. UPI Ref 700112345671', 'JD-PAYTMB-S')).toEqual(['in', 500, 'ASHA']);
});

test('what is no payment is not counted', () => {
  for (const t of [
    '123456 is the OTP for txn of Rs 900.00 at SHOP. Do not share.',
    'Rs 999 will be debited from your account on 05-01-27 for OTT autopay',
    'Your credit card bill of Rs 4,500 is due on 10-01-27',
    'Your txn of Rs 700 at SHOP was declined due to insufficient balance',
    'RAVI has requested money from you: Rs 200. Approve in the app',
    'Payment of Rs 4,500 received towards your Credit Card XX99',
    'You are eligible for a pre-approved loan of Rs 5,00,000 credited in 10 minutes',
    'Your balance is Rs 12,000',
  ]) expect([t, say(t)]).toEqual([t, null]);
  // An advertisement, a friend, and one's own words.
  expect(say('Get Rs 500 credited today', 'VM-SHOPXX-P')).toBeNull();
  expect(say('I paid Rs 500', '+910000000000')).toBeNull();
  expect(paymentOf({ id: 's', thread: 1, at: 1, text: 'paid Rs 5', from: 'VM-HDFCBK-S', mine: true })).toBeNull();
});

const pay = (p: Partial<Payment>): Payment => ({ id: 'a', thread: 1, at: 0, rupees: 100, out: true, who: '', ref: '', ...p });

test('told of twice counts once; from one own account to the other not at all', () => {
  expect(tidy([pay({ ref: '700112345678' }), pay({ id: 'b', thread: 2, at: 9e6, ref: '700112345678' })])).toHaveLength(1);
  expect(tidy([pay({}), pay({ id: 'b', thread: 2, at: 60_000 })])).toHaveLength(1);
  // Two teas one after the other are two payments.
  expect(tidy([pay({ ref: '700112345671' }), pay({ id: 'b', at: 60_000, ref: '700112345672' })])).toHaveLength(2);
  expect(tidy([pay({}), pay({ id: 'b', at: 60_000 })])).toHaveLength(2);
  expect(tidy([pay({ ref: '700112345678' }), pay({ id: 'b', thread: 2, at: 5000, out: false, ref: '700112345678' })])).toHaveLength(0);
});

test('the money month, the sums and how they are written', () => {
  expect(monthStart(new Date(2027, 0, 20), 1)).toBe(new Date(2027, 0, 1).getTime());
  expect(monthStart(new Date(2027, 0, 3), 5)).toBe(new Date(2026, 11, 5).getTime());
  const now = new Date(2027, 0, 20, 12);
  const today = new Date(2027, 0, 20, 9).getTime();
  expect(sums([pay({ at: today, rupees: 120 }), pay({ at: today - 9e7, rupees: 80 }), pay({ out: false, rupees: 500 })], now)).toEqual({ spent: 200, came: 500, today: 120 });
  expect([rupees(0), rupees(999), rupees(12450), rupees(123456), rupees(12345678)]).toEqual(['₹0', '₹999', '₹12,450', '₹1,23,456', '₹1,23,45,678']);
});
