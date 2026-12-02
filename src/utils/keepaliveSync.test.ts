import { describe, expect, it, vi } from 'vitest';
import { flushWorkspaceKeepalive } from './keepaliveSync';

describe('flushWorkspaceKeepalive', () => {
  it('returns false when Supabase credentials are missing', () => {
    const mockFetch = vi.fn();
    const result = flushWorkspaceKeepalive({
      url: '',
      anonKey: '',
      userName: 'Alice',
      snapshot: { tasks: [] },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(result).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('sends a keepalive PostgREST upsert with auth headers on close', () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    const result = flushWorkspaceKeepalive({
      url: 'https://example.supabase.co/',
      anonKey: 'anon-123',
      accessToken: 'jwt-user-456',
      userName: 'Mukesh',
      snapshot: { tasks: [{ id: '1', title: 'Test' }] },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(result).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [endpoint, init] = mockFetch.mock.calls[0];
    expect(endpoint).toBe('https://example.supabase.co/rest/v1/ticktick_workspace?on_conflict=id');
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect(init.headers).toMatchObject({
      apikey: 'anon-123',
      Authorization: 'Bearer jwt-user-456',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    });
    const parsedBody = JSON.parse(init.body);
    expect(parsedBody.id).toBe('default');
    expect(parsedBody.name).toBe('Mukesh');
    expect(parsedBody.payload.tasks).toHaveLength(1);
  });
});
