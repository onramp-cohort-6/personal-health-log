let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined') return null;
  return (channel ??= new BroadcastChannel('phl-auth'));
}

/** Tell other tabs the signed-in account changed */
export function announceAuthChange(): void {
  getChannel()?.postMessage('changed');
}

/** Run `fn` when another tab signs in or out. Returns an unsubscribe. */
export function onAuthChangeElsewhere(fn: () => void): () => void {
  const c = getChannel();
  if (!c) return () => {};
  c.addEventListener('message', fn);
  return () => c.removeEventListener('message', fn);
}
