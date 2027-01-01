// Deletes the signed-in person's own account and everything that belongs to it.
// A dentist with patient checks is refused: those are the patients' records.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { data: who } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''));
    const uid = who?.user?.id;
    if (!uid) return reply({ error: 'sign in' }, 401);
    if ((await req.json()).confirm !== 'DELETE') return reply({ error: 'confirm' }, 400);
    // A fresh password sign-in is required, so a phone left unlocked is not enough.
    if (Date.now() - Date.parse(who.user!.last_sign_in_at ?? '0') > 5 * 60000) return reply({ error: 'sign in' }, 401);
    if ((await db.from('owners').select('user_id').eq('user_id', uid).maybeSingle()).data) return reply({ error: 'owner' });
    const { count } = await db.from('cases').select('id', { count: 'exact', head: true }).eq('doctor_id', uid);
    if (count) return reply({ error: 'records' });

    const media = db.storage.from('media');
    for (;;) {
      const { data: folders, error } = await media.list(uid, { limit: 100 });
      if (error) throw error;
      if (!folders?.length) break;
      const paths: string[] = [];
      for (const f of folders) {
        const { data: files } = await media.list(`${uid}/${f.name}`, { limit: 100 });
        if (files?.length) paths.push(...files.map(x => `${uid}/${f.name}/${x.name}`)); else paths.push(`${uid}/${f.name}`);
      }
      const removed = await media.remove(paths);
      if (removed.error || !removed.data?.length) throw new Error('files');
    }
    const { error } = await db.auth.admin.deleteUser(uid);
    if (error) throw error;
    return reply({ ok: true });
  } catch { return reply({ error: 'server' }, 500); }
});
