/** Простая защита от параллельных submit одного пользователя в одном процессе. */
const inflight = new Set<number>();

export function tryAcquireSubmitLock(userId: number): boolean {
  if (inflight.has(userId)) return false;
  inflight.add(userId);
  return true;
}

export function releaseSubmitLock(userId: number): void {
  inflight.delete(userId);
}
