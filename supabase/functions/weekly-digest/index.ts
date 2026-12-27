// Supabase Edge Function: weekly-digest
// Sends personalized weekly strictly sober city digests via Resend.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async () => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!resendKey) {
    return new Response(JSON.stringify({ ok: false, error: 'RESEND_API_KEY not configured' }), { status: 400 });
  }

  const supabase = createClient(url, serviceKey);
  const { data: subs } = await supabase.from('digest_settings').select('*').eq('active', true).limit(200);
  let sent = 0;

  for (const sub of subs || []) {
    const { data: listings } = await supabase
      .from('sober_listings')
      .select('title,place,event_date,start_time,kind')
      .eq('city_slug', sub.city_slug)
      .eq('guardrail_status', 'approved')
      .eq('is_active', true)
      .limit(6);

    const rowsHtml = (listings || [])
      .map(l => `<li style="margin-bottom:8px"><strong>${l.title}</strong> (${l.kind}) at ${l.place || 'TBD'}</li>`)
      .join('');

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#121318">
        <h1 style="font-size:24px;margin-bottom:8px">Your sober week on SoberOnly</h1>
        <p style="color:#464852;font-size:14px">Strictly alcohol free plans and meetings coming up in ${sub.city_slug}.</p>
        <ul style="padding-left:18px;font-size:14px">${rowsHtml || '<li>Check SoberOnly for new plans added today.</li>'}</ul>
        <a href="https://soberonly.com/" style="display:inline-block;margin-top:14px;padding:10px 18px;background:#FF5A2C;color:#fff;border-radius:999px;text-decoration:none;font-weight:700">Open SoberOnly</a>
      </div>`;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'SoberOnly <onboarding@resend.dev>',
        to: [sub.email],
        subject: 'Your sober week on SoberOnly',
        html
      })
    });
    if (res.ok) sent += 1;
  }

  return new Response(JSON.stringify({ ok: true, sent }), {
    headers: { 'Content-Type': 'application/json' }
  });
});
