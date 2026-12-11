export function createEngineSubjectLoader<T>(fetchOptions: (userId: string, signal: AbortSignal) => Promise<T>, { timeoutMs = 30000, cacheMs = 60000 } = {}) {
  const cached = new Map<string, { value: T; expiresAt: number }>();
  const pending = new Map<string, Promise<T>>();
  return (userId: string): Promise<T> => {
    if (!userId) return Promise.reject(new Error('Sign in to load subjects.'));
    const existing = cached.get(userId);
    if (existing && existing.expiresAt > Date.now()) return Promise.resolve(existing.value);
    const running = pending.get(userId);
    if (running) return running;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const request = new Promise<T>((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Loading subjects timed out. Please retry.'));
        controller.abort();
      }, timeoutMs);
      Promise.resolve().then(() => fetchOptions(userId, controller.signal)).then(resolve, reject);
    }).then(value => {
      cached.set(userId, { value, expiresAt: Date.now() + cacheMs });
      return value;
    }).finally(() => {
      clearTimeout(timer);
      if (pending.get(userId) === request) pending.delete(userId);
    });
    pending.set(userId, request);
    return request;
  };
}
export function withEngineLoadTimeout<T>(operation: Promise<T>, timeoutMs = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Loading timed out. Please retry.')), timeoutMs);
    operation.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
