const cache = new Map<string,{expires:number;value:unknown}>();
const pending = new Map<string,Promise<unknown>>();
export async function cachedRead<T>(key: string, ttl: number, read: () => Promise<T>): Promise<T> {
  const hit = cache.get(key); if (hit && hit.expires > Date.now()) return hit.value as T;
  const active = pending.get(key); if (active) return active as Promise<T>;
  const task = read().then(value => {
    if (cache.size > 500) cache.delete(cache.keys().next().value ?? "");
    cache.set(key,{expires:Date.now()+ttl,value}); return value;
  }).finally(() => pending.delete(key));
  pending.set(key,task); return task;
}
export async function fetchOfficial(url: string): Promise<Response> {
  const response = await fetch(url,{headers:{"User-Agent":"Mozilla/5.0","Referer":"https://www.nseindia.com/"},signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error("Official report unavailable");
  return response;
}
export async function exchangeJson(path: string): Promise<Record<string,unknown>[]> {
  const body: unknown = await (await fetchOfficial(`https://www.nseindia.com/api/${path}`)).json();
  if (!Array.isArray(body)) throw new Error("Unexpected exchange report");
  return body.filter((row):row is Record<string,unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row));
}