// An empty index.ts still builds a bundle, but nothing starts on the phone: check that it registers the home screen.
const mockRegister = jest.fn();
jest.mock('expo', () => ({ ...jest.requireActual('expo'), registerRootComponent: mockRegister }));
jest.mock('../App', () => () => null);

test('the app registers its home screen at start-up', () => {
  require('../index');
  expect(mockRegister).toHaveBeenCalledTimes(1);
});
