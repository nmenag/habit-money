import { router } from 'expo-router';
import {
  registerActiveModalRoute,
  resetNavigationLock,
  safeNavigate,
  safePush,
} from '../navigationUtils';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    navigate: jest.fn(),
  },
}));

describe('navigationUtils', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetNavigationLock();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-13T12:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('uses router.navigate and deduplicates rapid taps for singleton modal routes like /add-transaction', () => {
    safePush('/add-transaction');
    safePush('/add-transaction');

    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith('/add-transaction');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('blocks opening a second /add-transaction modal while one is already mounted', () => {
    const unregister = registerActiveModalRoute('/add-transaction');

    safePush('/add-transaction');
    jest.advanceTimersByTime(2000);
    safePush({ pathname: '/add-transaction', params: { accountId: 'acc-1' } });

    expect(router.navigate).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();

    unregister();
    safePush('/add-transaction');
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it('deduplicates rapid repeated safePush calls to standard stack routes', () => {
    safePush('/accounts');
    safePush('/accounts');

    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/accounts');
  });

  it('allows safePush to the same route after cooldown elapses', () => {
    safePush('/accounts');
    jest.advanceTimersByTime(800);
    safePush('/accounts');

    expect(router.push).toHaveBeenCalledTimes(2);
  });

  it('allows immediate navigation to a different route', () => {
    safePush('/add-transaction');
    safePush('/add-account');

    expect(router.navigate).toHaveBeenCalledTimes(2);
  });

  it('deduplicates rapid repeated safeNavigate calls', () => {
    safeNavigate('/(tabs)/transactions');
    safeNavigate('/(tabs)/transactions');

    expect(router.navigate).toHaveBeenCalledTimes(1);
  });
});
