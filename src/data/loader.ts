/** The only place that knows where data lives. loadDataset(name) can later point at Cloud Storage. */
const cache = new Map<string, Promise<unknown>>();

export function dataUrl(name: string): string {
  return `${import.meta.env.BASE_URL}data/${name}.json`;
}

export function loadDataset<T = unknown>(name: string): Promise<T> {
  const hit = cache.get(name);
  if (hit) return hit as Promise<T>;
  const p = fetch(dataUrl(name), { cache: 'no-store' }).then(async (res) => {
    if (res.status === 401) throw new Error('Not signed in: pages and data are served only behind server authentication.');
    if (!res.ok) throw new Error(`${name}.json could not be loaded (HTTP ${res.status}).`);
    return (await res.json()) as T;
  });
  p.catch(() => cache.delete(name));
  cache.set(name, p);
  return p;
}

export function clearDatasetCache(): void {
  cache.clear();
}
