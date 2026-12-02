/**
 * Dispatches a best-effort Supabase PostgREST upsert for `ticktick_workspace` using `keepalive: true`
 * so the request survives browser tab close, page navigation, and mobile PWA backgrounding.
 */
export interface KeepaliveFlushParams {
  url: string;
  anonKey: string;
  accessToken?: string | null;
  userName: string;
  snapshot: unknown;
  fetchImpl?: typeof fetch;
}

const KEEPALIVE_MAX_BYTES = 60_000;

export function flushWorkspaceKeepalive({
  url,
  anonKey,
  accessToken,
  userName,
  snapshot,
  fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
}: KeepaliveFlushParams): boolean {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey || !fetchImpl) return false;

  const endpoint = `${cleanUrl}/rest/v1/ticktick_workspace?on_conflict=id`;
  const body = JSON.stringify({
    id: 'default',
    name: userName,
    payload: snapshot,
    updated_at: new Date().toISOString(),
  });

  // Browsers enforce a ~64KB limit on keepalive fetch bodies.
  const canUseKeepalive =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(body).length <= KEEPALIVE_MAX_BYTES
      : body.length <= KEEPALIVE_MAX_BYTES;

  try {
    const token = accessToken?.trim() || cleanKey;
    void fetchImpl(endpoint, {
      method: 'POST',
      keepalive: canUseKeepalive,
      headers: {
        apikey: cleanKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body,
    }).catch(() => {
      // Ignore network errors during unload
    });
    return true;
  } catch {
    return false;
  }
}
