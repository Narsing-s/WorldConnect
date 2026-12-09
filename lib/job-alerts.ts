import type { SupabaseClient } from "@supabase/supabase-js";

type NewJob = {
  external_id: string; title: string; company: string; location: string;
  description: string; application_url: string; source: string; tags: string[];
  salary?: string | null;
};
type Preferences = {
  user_id: string; target_titles: string[]; skills: string[];
  locations: string[]; work_modes: string[]; email_alerts_enabled: boolean;
};
const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));

function matches(job: NewJob, pref: Preferences) {
  const title = job.title.toLowerCase();
  const text = [job.title, job.description, ...(job.tags || [])].join(" ").toLowerCase();
  const dimensions: boolean[] = [];
  if (pref.target_titles?.length) dimensions.push(pref.target_titles.some(term => title.includes(term.toLowerCase())));
  if (pref.skills?.length) dimensions.push(pref.skills.some(term => text.includes(term.toLowerCase())));
  if (pref.locations?.length) dimensions.push(pref.locations.some(term => job.location.toLowerCase().includes(term.toLowerCase()) || (job.location.toLowerCase().includes("remote") && /remote|anywhere/i.test(term))));
  if (pref.work_modes?.length) dimensions.push(pref.work_modes.some(mode => mode === "Remote" ? /remote|work from home|distributed/i.test(job.location + " " + job.description) : mode === "Hybrid" ? /hybrid/i.test(job.location + " " + job.description) : /on[ -]?site|office based|in office/i.test(job.location + " " + job.description)));
  return dimensions.length > 0 && dimensions.some(Boolean);
}

export async function sendNewJobAlerts(db: SupabaseClient, jobs: NewJob[]) {
  const result = { eligibleMembers: 0, emailsSent: 0, jobsNotified: 0, errors: [] as string[] };
  if (!jobs.length) return result;
  const mailerUrl = process.env.GOOGLE_APPS_SCRIPT_MAILER_URL;
  const mailerSecret = process.env.GOOGLE_APPS_SCRIPT_MAILER_SECRET;
  const from = process.env.JOB_ALERT_FROM_EMAIL || process.env.WELCOME_FROM_EMAIL;
  if (!mailerUrl || !mailerSecret) {
    result.errors.push("Job alerts not sent: configure GOOGLE_APPS_SCRIPT_MAILER_URL and GOOGLE_APPS_SCRIPT_MAILER_SECRET.");
    return result;
  }
  const { data: prefRows, error: prefError } = await db.from("wc_candidate_preferences")
    .select("user_id,target_titles,skills,locations,work_modes,email_alerts_enabled")
    .eq("email_alerts_enabled", true);
  if (prefError) { result.errors.push("Could not load job-alert preferences: " + prefError.message); return result; }
  const prefs = (prefRows || []) as Preferences[];
  if (!prefs.length) return result;

  const users = new Map<string, string>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 500 });
    if (error) { result.errors.push("Could not load member email addresses: " + error.message); return result; }
    for (const user of data.users) if (user.email) users.set(user.id, user.email);
    if (data.users.length < 500) break;
  }

  for (const pref of prefs) {
    const email = users.get(pref.user_id);
    if (!email) continue;
    const matchesForMember = jobs.filter(job => matches(job, pref));
    if (!matchesForMember.length) continue;
    const ids = matchesForMember.map(job => job.external_id);
    const { data: sentRows, error: sentError } = await db.from("wc_job_alert_deliveries")
      .select("job_external_id").eq("user_id", pref.user_id).in("job_external_id", ids);
    if (sentError) { result.errors.push("Could not check alert history for a member: " + sentError.message); continue; }
    const alreadySent = new Set((sentRows || []).map(row => row.job_external_id));
    const pending = matchesForMember.filter(job => !alreadySent.has(job.external_id));
    if (!pending.length) continue;
    result.eligibleMembers++;
    const rows = pending.slice(0, 20);
    const subject = rows.length === 1
      ? `New job match: ${rows[0].title} at ${rows[0].company}`
      : `${rows.length} new jobs match your WorldConnect preferences`;
    const cards = rows.map(job => `<div style="padding:16px 0;border-bottom:1px solid #e5e7eb"><h2 style="font-size:18px;margin:0 0 8px">${esc(job.title)}</h2><strong>${esc(job.company)}</strong><p style="margin:6px 0;color:#475569">${esc(job.location)} · ${esc(job.source)}${job.salary ? " · " + esc(job.salary) : ""}</p><p style="color:#475569">${esc((job.description || "").slice(0, 260))}</p><a href="${esc(job.application_url)}" style="display:inline-block;background:#168052;color:white;padding:10px 16px;border-radius:6px;text-decoration:none">View job &amp; apply</a></div>`).join("");
    const response = await fetch(mailerUrl, {
      method: "POST",
      headers: { Authorization: "Bearer " + mailerSecret, "Content-Type": "application/json" },
      body: JSON.stringify({ secret: mailerSecret, to: email, subject,
        htmlBody: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;padding:28px;color:#172b22"><h1 style="color:#168052">New opportunities for you 🌍</h1><p>We found new jobs matching the preferences you saved in WorldConnect.</p>${cards}<p style="font-size:12px;color:#64748b">You received this because daily job email alerts are enabled in your WorldConnect preferences. You can turn them off in Job Match Preferences.</p></div>`,
        replyTo: from || undefined })
    });
    const delivery = await response.json().catch(() => null) as { ok?: boolean } | null;
    if (!response.ok || delivery?.ok !== true) { result.errors.push("Email delivery failed for a matching member (HTTP " + response.status + ")."); continue; }
    const deliveryRows = rows.map(job => ({ user_id: pref.user_id, job_external_id: job.external_id, email, sent_at: new Date().toISOString() }));
    const { error: logError } = await db.from("wc_job_alert_deliveries").upsert(deliveryRows, { onConflict: "user_id,job_external_id", ignoreDuplicates: true });
    if (logError) result.errors.push("Email sent but alert history could not be saved: " + logError.message);
    result.emailsSent++;
    result.jobsNotified += rows.length;
  }
  return result;
}
