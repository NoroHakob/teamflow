import { useCallback, useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const THREAD_PARAM = "thread";

// The open thread is kept in the URL as ?thread=<messageId>, and window.location
// is the only copy of it. Next.js updates useSearchParams in a transition that
// can lag behind the URL, so the panel follows this store instead: it is told
// about every change made here and by the back and forward buttons at once.

const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function currentThread() {
  return new URLSearchParams(window.location.search).get(THREAD_PARAM) || null;
}

function hrefWith(messageId: string | null) {
  const url = new URL(window.location.href);
  if (messageId === null) url.searchParams.delete(THREAD_PARAM);
  else url.searchParams.set(THREAD_PARAM, messageId);
  return `${url.pathname}${url.search}${url.hash}`;
}

// The native History API: the router would render the channel page on the server
// again for every change.

export function openThread(messageId: string) {
  const current = currentThread();
  if (messageId === current) return;
  const href = hrefWith(messageId);
  // Opening adds a history entry, so the back button closes the panel. Going
  // from one thread to another doesn't: back still closes it.
  if (current === null) window.history.pushState(null, "", href);
  else window.history.replaceState(null, "", href);
  notify();
}

export function closeThread() {
  if (currentThread() === null) return;
  window.history.replaceState(null, "", hrefWith(null));
  notify();
}

/**
 * The id of the open thread's message, or null. Links to a channel don't carry
 * the param, so switching channels closes the thread.
 */
export function useThreadParam() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // While the router renders another channel, window.location is still the old
  // one: its thread doesn't belong to the page being rendered.
  const getSnapshot = useCallback(
    () => (window.location.pathname === pathname ? currentThread() : null),
    [pathname],
  );
  // For the server and hydration, where the router's value is the URL's.
  const getServerSnapshot = () => searchParams.get(THREAD_PARAM) || null;

  // The router's own navigations change the URL without a popstate.
  useEffect(notify, [pathname, searchParams]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
