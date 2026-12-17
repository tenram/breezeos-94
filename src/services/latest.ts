// S01/S02 contract rule: an adapter discards a response that arrives after a
// newer request. `guardLatest` wraps one probe task so a superseded attempt
// resolves to null and is never presented as current.

export function guardLatest(): <T>(task: () => Promise<T>) => Promise<T | null> {
  let seq = 0;
  return <T>(task: () => Promise<T>): Promise<T | null> => {
    const id = ++seq;
    return task().then(
      (value) => (id === seq ? value : null),
      (error: unknown) => {
        if (id !== seq) return null;
        throw error;
      },
    );
  };
}