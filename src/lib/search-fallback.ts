import type { SearchResult } from '@/lib/types';

const BACKUP_ORIGIN = 'https://moon.riku1998.cn';
const BACKUP_SOURCES = new Set([
  '量子资源',
  '暴风',
  'IK',
  'dyttzy',
  'ruyi',
  'ffzy',
  'jisu',
  'ikun',
]);

export function canRetryViaBackup(key: string, error: string): boolean {
  return (
    BACKUP_SOURCES.has(key) &&
    (error === '请求失败' ||
      error === '请求超时' ||
      error === '网络错误')
  );
}

export async function searchViaBackup(
  query: string,
  sourceKeys: string[],
  requestSignal: AbortSignal
): Promise<SearchResult[]> {
  const password = process.env.MOONTV_SEARCH_BACKUP_PASSWORD;
  if (!password || sourceKeys.length === 0 || requestSignal.aborted) return [];

  const controller = new AbortController();
  const abort = () => controller.abort();
  requestSignal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 14000);
  const options = {
    signal: controller.signal,
    cache: 'no-store',
    redirect: 'error',
  } as const;
  try {
    const login = await fetch(new URL('/api/login', BACKUP_ORIGIN), {
      ...options,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const cookie = login.headers
      .get('set-cookie')
      ?.match(/(?:^|,\s*)(auth=[^;,\r\n]+)/)?.[1];
    await login.body?.cancel();
    if (!login.ok || !cookie) return [];

    const url = new URL('/api/search', BACKUP_ORIGIN);
    url.search = new URLSearchParams({
      q: query,
      sources: sourceKeys.join(','),
      stream: '0',
      timeout: '5',
    }).toString();
    const response = await fetch(url, {
      ...options,
      headers: { Cookie: cookie },
    });
    if (!response.ok) {
      await response.body?.cancel();
      return [];
    }

    const { results } = (await response.json()) as { results?: SearchResult[] };
    return Array.isArray(results)
      ? results.filter((result) => sourceKeys.includes(result.source))
      : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
    requestSignal.removeEventListener('abort', abort);
  }
}
