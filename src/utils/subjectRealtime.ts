import { RealtimeClient } from '@supabase/supabase-js';

export function createSubjectRealtime(url: string, apiKey: string, accessToken: () => Promise<string | null>) {
  const endpoint = new URL('realtime/v1', `${url.replace(/\/$/, '')}/`);
  endpoint.protocol = endpoint.protocol.replace('http', 'ws');
  return new RealtimeClient(endpoint.href, { params: { apikey: apiKey }, accessToken });
}
