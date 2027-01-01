// Sends a phone notification to the other side of a patient and dentist pair.
// The message is always generic: no names and no health details leave the server.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
// Only the browsers' own push services, so a saved address cannot point the server anywhere else.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { data: who } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''));
    if (!who?.user) return reply({ error: 'sign in' }, 401);
    let { data: keys } = await db.from('server_keys').select('*').eq('id', 1).maybeSingle();
    if (!keys) {
      const k = webpush.generateVAPIDKeys();
      await db.from('server_keys').upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: 'id', ignoreDuplicates: true });
      keys = (await db.from('server_keys').select('*').eq('id', 1).single()).data;
    }
    const { action, to, patient_id, doctor_id } = await req.json();
    if (action === 'key') return reply({ key: keys.public_key });

    const { data: p } = await db.from('patients').select('owner').eq('id', patient_id).maybeSingle();
    if (!p || (to === 'doctor' ? p.owner : doctor_id) !== who.user.id) return reply({ error: 'not allowed' }, 403);
    const has = async (table: string) => !!(await db.from(table).select('patient_id').eq('patient_id', patient_id).eq('doctor_id', doctor_id).limit(1)).data?.length;
    if (!(await has('cases') || await has('visits') || await has('messages'))) return reply({ error: 'not allowed' }, 403);

    const { data: subs } = await db.from('push_subscriptions').select('*').eq('user_id', to === 'doctor' ? doctor_id : p.owner);
    let sent = 0;
    for (const s of subs ?? []) {
      try {
        const u = new URL(s.endpoint);
        if (u.protocol !== 'https:' || !PUSH_HOSTS.test(u.hostname)) continue;
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: 'ToothView', body: 'You have an update. Tienes una novedad.' }),
          { vapidDetails: { subject: 'https://antoniotyler22.github.io/Toothview-/', publicKey: keys.public_key, privateKey: keys.private_key }, TTL: 86400 });
        sent++;
      } catch (e) {
        if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
      }
    }
    return reply({ sent });
  } catch { return reply({ error: 'server' }, 500); }
});
