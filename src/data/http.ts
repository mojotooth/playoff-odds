/** Fetch JSON politely: one retry, a timeout, and a clear error. */
export async function getJson(url: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (attempt === 2) throw new Error(`${url}: ${(e as Error).message}`);
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}
export const pause = (ms = 150) => new Promise(r => setTimeout(r, ms));
