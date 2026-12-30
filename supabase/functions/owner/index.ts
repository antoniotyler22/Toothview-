// The app owner's area. Signs in by username, and lets only an owner see totals and approve dentists.
// Returns no patient health information.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const env = (k: string) => Deno.env.get(k)!;
const none = { auth: { persistSession: false, autoRefreshToken: false } };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), none);
    const body = await req.json();
    if (body.action === 'login') {
      const wrong = () => reply({ error: 'wrong' });
      const { data: o } = await db.from('owners').select('*').eq('username', String(body.username ?? '').trim().toLowerCase()).maybeSingle();
      if (!o) return wrong();
      if (o.locked_until && new Date(o.locked_until) > new Date()) return reply({ error: 'locked' });
      const { data: u } = await db.auth.admin.getUserById(o.user_id);
      const { data, error } = await createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), none).auth.signInWithPassword({ email: u.user!.email!, password: String(body.password ?? '') });
      if (error || !data.session) {
        const failed = o.failed + 1; // five wrong tries lock the username for 15 minutes
        await db.from('owners').update({ failed: failed % 5, locked_until: failed >= 5 ? new Date(Date.now() + 9e5).toISOString() : null }).eq('user_id', o.user_id);
        return wrong();
      }
      await db.from('owners').update({ failed: 0, locked_until: null }).eq('user_id', o.user_id);
      return reply({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    }
    const { data: who } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''));
    const { data: owner } = who?.user ? await db.from('owners').select('user_id').eq('user_id', who.user.id).maybeSingle() : { data: null };
    if (!owner) return reply({ error: 'not allowed' }, 403);
    if (body.action === 'approve') {
      const { error } = await db.from('doctors').update({ verified: body.verified === true }).eq('id', body.id);
      if (error) throw error;
    }
    const count = async (table: string) => (await db.from(table).select('*', { count: 'exact', head: true })).count ?? 0;
    const { data: docs } = await db.from('doctors').select('id, verified, data');
    const doctors = await Promise.all((docs ?? []).map(async d => ({ id: d.id, verified: d.verified, name: d.data.name ?? '', practice: d.data.practice ?? '', phone: d.data.phone ?? '', email: (await db.auth.admin.getUserById(d.id)).data.user?.email ?? '' })));
    return reply({ doctors, totals: { patients: await count('patients'), checks: await count('cases'), visits: await count('visits'), messages: await count('messages') } });
  } catch { return reply({ error: 'server' }, 500); }
});
