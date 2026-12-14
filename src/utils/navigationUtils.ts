import { useEffect } from 'react';
import { Href, router } from 'expo-router';

let lastNavTimestamp = 0;
let lastNavPathname = '';
const NAV_LOCK_MS = 700;

const SINGLETON_MODAL_ROUTES = new Set<string>([
  '/add-transaction',
  '/add-account',
  '/add-budget',
  '/add-category',
]);

const activeModalRoutes = new Set<string>();

const getHrefPathname = (href: Href): string => {
  if (typeof href === 'string') {
    return href.split('?')[0];
  }
  return href.pathname;
};

export const resetNavigationLock = (): void => {
  lastNavTimestamp = 0;
  lastNavPathname = '';
  activeModalRoutes.clear();
};

export const registerActiveModalRoute = (pathname: string): (() => void) => {
  activeModalRoutes.add(pathname);
  return () => {
    activeModalRoutes.delete(pathname);
    if (lastNavPathname === pathname) {
      lastNavPathname = '';
      lastNavTimestamp = 0;
    }
  };
};

export const useModalRouteLock = (pathname: string): void => {
  useEffect(() => {
    return registerActiveModalRoute(pathname);
  }, [pathname]);
};

export const safePush = (href: Href): void => {
  const now = Date.now();
  const pathname = getHrefPathname(href);

  if (activeModalRoutes.has(pathname)) {
    return;
  }

  if (pathname === lastNavPathname && now - lastNavTimestamp < NAV_LOCK_MS) {
    return;
  }

  lastNavPathname = pathname;
  lastNavTimestamp = now;

  if (SINGLETON_MODAL_ROUTES.has(pathname)) {
    router.navigate(href);
    return;
  }

  router.push(href);
};

export const safeNavigate = (href: Href): void => {
  const now = Date.now();
  const pathname = getHrefPathname(href);

  if (activeModalRoutes.has(pathname)) {
    return;
  }

  if (pathname === lastNavPathname && now - lastNavTimestamp < NAV_LOCK_MS) {
    return;
  }

  lastNavPathname = pathname;
  lastNavTimestamp = now;
  router.navigate(href);
};
