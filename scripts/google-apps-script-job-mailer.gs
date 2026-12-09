/**
 * WorldConnect job-alert mail relay.
 *
 * Deploy as a Google Apps Script Web App:
 *   Execute as: Me
 *   Who has access: Anyone
 * Store MAILER_SECRET in Script Properties before deploying.
 * Gmail/Google account sending quotas apply.
 */
function doPost(e) {
  try {
    const expected = PropertiesService.getScriptProperties().getProperty("MAILER_SECRET");
    const auth = (e && e.parameter && e.parameter.token) || "";
    // Apps Script web apps do not consistently expose Authorization headers,
    // so the shared secret is passed in the JSON body as well.
    const payload = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!expected || payload.secret !== expected) {
      return json({ ok: false, error: "Unauthorized" });
    }
    const to = String(payload.to || "");
    const subject = String(payload.subject || "").slice(0, 180);
    const htmlBody = String(payload.htmlBody || "");
    const replyTo = String(payload.replyTo || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !htmlBody) {
      return json({ ok: false, error: "Invalid email payload" });
    }
    MailApp.sendEmail({
      to: to,
      subject: subject,
      htmlBody: htmlBody,
      body: "New WorldConnect job matches are available. Open WorldConnect to view them.",
      name: "WorldConnect",
      ...(replyTo ? { replyTo: replyTo } : {})
    });
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}
function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
