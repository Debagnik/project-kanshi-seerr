const crypto = require('crypto');
const logger = require('../logger');
const { sendRawEmail } = require('../mailer');
const { parseSeerrConfig } = require('./config');
const { renderSeerrTemplate, escapeHtml } = require('./templates');
const {
  fetchRequestDetails,
  fetchMediaDetails,
  fetchAdminRecipients,
} = require('./seerrClient');

const DEDUPE_TTL_MS = 60 * 1000;
const MISSING_EMAIL_ALERT_TTL_MS = 24 * 60 * 60 * 1000;

const recentWebhooks = new Map();
const missingEmailAlertCache = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function timingSafeSecretMatch(provided, expected) {
  if (!expected) return false;
  const a = Buffer.from(String(provided || ''), 'utf8');
  const b = Buffer.from(String(expected), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function pruneMap(map, ttlMs, now = Date.now()) {
  for (const [key, ts] of map.entries()) {
    if (now - ts >= ttlMs) map.delete(key);
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function notifySuperusersAboutMissingEmails(
  superuserEmails,
  usersMissingEmail,
  replyTo,
  sendMailFn = sendRawEmail
) {
  if (!superuserEmails.length || !usersMissingEmail.length) return;
  const now = Date.now();
  pruneMap(missingEmailAlertCache, MISSING_EMAIL_ALERT_TTL_MS, now);

  const newlyFlagged = usersMissingEmail.filter((u) => {
    const lastSent = missingEmailAlertCache.get(u.id);
    return !lastSent || now - lastSent >= MISSING_EMAIL_ALERT_TTL_MS;
  });

  if (newlyFlagged.length === 0) return;
  for (const u of newlyFlagged) {
    missingEmailAlertCache.set(u.id, now);
  }

  const listItems = newlyFlagged
    .map(
      (u) =>
        `<li><strong>${escapeHtml(u.username)}</strong> (ID: ${escapeHtml(u.id)}, Permissions: ${escapeHtml(u.permissions)})</li>`
    )
    .join('');

  const html = `<!DOCTYPE html><html><body style="background:#000000;color:#cccccc;font-family:'Poppins',sans-serif;padding:24px;"><div style="max-width:560px;margin:0 auto;background:#111318;border:1px solid #323641;border-radius:10px;padding:24px;"><h2 style="color:#da532c;margin-top:0;">Seerr Admin/Maintainer Missing Email</h2><p>The following Seerr admin/maintainer account(s) do not have a valid email address configured and were skipped:</p><ul>${listItems}</ul><p style="font-size:12px;color:#9ca3af;">This alert is rate-limited to once every 24 hours per user.</p></div></body></html>`;

  await sendMailFn({
    to: superuserEmails,
    replyTo,
    subject: '[Kanshi × Seerr] Admin/Maintainer account missing email address',
    html,
    retries: 2,
    context: { scope: 'seerr-missing-email-alert' },
  });
}

async function processSeerrWebhookEvent({ notificationType, requestId, seerrConfig, replyTo }, deps = {}) {
  const fetchReq = deps.fetchRequestDetails || fetchRequestDetails;
  const fetchMedia = deps.fetchMediaDetails || fetchMediaDetails;
  const fetchAdmins = deps.fetchAdminRecipients || fetchAdminRecipients;
  const sendMail = deps.sendRawEmail || sendRawEmail;
  const delayFn = deps.sleep || sleep;

  try {
    if (notificationType === 'MEDIA_AVAILABLE') {
      await delayFn(500);
    }

    const reqDetails = await fetchReq(seerrConfig.baseUrl, seerrConfig.apiKey, requestId);

    if (
      reqDetails.isAutoApprove &&
      (notificationType === 'MEDIA_PENDING' ||
        notificationType === 'MEDIA_APPROVED' ||
        notificationType === 'MEDIA_DECLINED')
    ) {
      logger.info('SeerrWebhook', 'Skipping auto-approved request notification', {
        notificationType,
        requestId,
      });
      return;
    }

    const mediaDetails = await fetchMedia(
      seerrConfig.baseUrl,
      seerrConfig.apiKey,
      reqDetails.mediaType,
      reqDetails.tmdbId,
      {
        publicUrl: seerrConfig.publicUrl,
        jellyfinPublicUrl: seerrConfig.jellyfinPublicUrl,
      }
    );

    const decisionStatus =
      notificationType === 'MEDIA_DECLINED'
        ? 'Declined'
        : notificationType === 'MEDIA_APPROVED'
          ? 'Approved'
          : '';

    const vars = {
      ...mediaDetails,
      requestId: reqDetails.requestId,
      requesterName: reqDetails.requesterName,
      requesterEmail: reqDetails.requesterEmail,
      actionBy: reqDetails.actionBy,
      decisionStatus,
    };

    let stage = '';
    let adminEnabled = false;
    let requesterEnabled = false;

    if (notificationType === 'MEDIA_PENDING') {
      stage = 'REQUEST_MADE';
      adminEnabled = seerrConfig.toggles.adminRequestMade;
      requesterEnabled = seerrConfig.toggles.requesterRequestMade;
    } else if (notificationType === 'MEDIA_APPROVED' || notificationType === 'MEDIA_DECLINED') {
      stage = 'REQUEST_APPROVED';
      adminEnabled = seerrConfig.toggles.adminRequestApproved;
      requesterEnabled = seerrConfig.toggles.requesterRequestApproved;
    } else if (notificationType === 'MEDIA_AVAILABLE') {
      stage = 'REQUEST_FULFILLED';
      adminEnabled = reqDetails.isAutoApprove ? false : seerrConfig.toggles.adminRequestFulfilled;
      requesterEnabled = seerrConfig.toggles.requesterRequestFulfilled;
    }

    if (adminEnabled) {
      const { adminEmails, superuserEmails, usersMissingEmail } = await fetchAdmins(
        seerrConfig.baseUrl,
        seerrConfig.apiKey
      );

      if (usersMissingEmail.length > 0) {
        logger.warn('SeerrWebhook', 'Seerr admin/maintainer accounts missing email address', {
          users: usersMissingEmail,
        });
        try {
          await notifySuperusersAboutMissingEmails(
            superuserEmails,
            usersMissingEmail,
            replyTo,
            sendMail
          );
        } catch (alertErr) {
          logger.error('SeerrWebhook', 'Failed to send missing-email alert to superusers', {
            error: alertErr.message,
          });
        }
      }

      const subject = renderSeerrTemplate(
        seerrConfig.templates[`SEERR_SUBJECT_ADMIN_${stage}`],
        vars,
        { isHtml: false }
      );
      const html = renderSeerrTemplate(
        seerrConfig.templates[`SEERR_TEMPLATE_ADMIN_${stage}`],
        vars,
        { isHtml: true }
      );

      await sendMail({
        to: adminEmails,
        replyTo,
        subject,
        html,
        retries: 2,
        context: { notificationType, requestId, recipientRole: 'admin' },
      });
    }

    if (requesterEnabled) {
      if (!reqDetails.requesterEmail || !reqDetails.requesterEmail.includes('@')) {
        logger.warn('SeerrWebhook', 'Requester has no valid email; skipping requester notification', {
          notificationType,
          requestId,
          requesterName: reqDetails.requesterName,
        });
      } else {
        const subject = renderSeerrTemplate(
          seerrConfig.templates[`SEERR_SUBJECT_REQUESTER_${stage}`],
          vars,
          { isHtml: false }
        );
        const html = renderSeerrTemplate(
          seerrConfig.templates[`SEERR_TEMPLATE_REQUESTER_${stage}`],
          vars,
          { isHtml: true }
        );

        await sendMail({
          to: [reqDetails.requesterEmail],
          replyTo,
          subject,
          html,
          retries: 2,
          context: { notificationType, requestId, recipientRole: 'requester' },
        });
      }
    }
  } catch (err) {
    logger.error('SeerrWebhook', 'Background Seerr webhook processing failed', {
      notificationType,
      requestId,
      error: err.message,
    });
  }
}

function extractWebhookSecret(headers = {}) {
  if (headers['x-webhook-secret']) {
    return String(headers['x-webhook-secret']).trim();
  }
  const auth = headers['authorization'];
  if (!auth) return '';
  const str = String(auth).trim();
  return str.toLowerCase().startsWith('bearer ') ? str.slice(7).trim() : str;
}

async function handleWebhook(req, res, scheduler, deps = {}) {
  const rawFlags = scheduler.config.rawFlags || {};
  const seerrConfig = parseSeerrConfig(rawFlags);

  const providedSecret = extractWebhookSecret(req.headers);
  if (!timingSafeSecretMatch(providedSecret, seerrConfig.webhookSecret)) {
    logger.warn('SeerrWebhook', 'Unauthorized webhook attempt', {
      ip: req.socket?.remoteAddress,
      hasHeaderSecret: Boolean(providedSecret),
      hasConfiguredSecret: Boolean(seerrConfig.webhookSecret),
      providedLength: providedSecret.length,
      configuredLength: seerrConfig.webhookSecret.length,
      configuredIsMasked: seerrConfig.webhookSecret === '********',
      headerUsed: req.headers['x-webhook-secret'] ? 'x-webhook-secret' : req.headers['authorization'] ? 'authorization' : 'none',
    });
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unauthorized' }));
    return;
  }

  if (!seerrConfig.enabled) {
    logger.info('SeerrWebhook', 'Webhook received while Seerr notifications disabled');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'disabled' }));
    return;
  }

  if (!seerrConfig.valid) {
    logger.warn('SeerrWebhook', 'Webhook ignored because Seerr config is incomplete', {
      missingKeys: seerrConfig.missingKeys,
      emptyKeys: seerrConfig.emptyKeys,
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'misconfigured',
        missingKeys: seerrConfig.missingKeys,
        emptyKeys: seerrConfig.emptyKeys,
      })
    );
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    logger.warn('SeerrWebhook', 'Invalid JSON payload received on /webhooks/seerr', {
      error: err.message,
    });
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
    return;
  }

  const notificationType = body.notification_type ? String(body.notification_type).trim() : '';
  const requestId = body.request_id || body.request?.request_id || body.request?.id || '';

  if (notificationType === 'TEST_NOTIFICATION' || !requestId) {
    logger.info('SeerrWebhook', 'Ignored test ping or empty requestId webhook', {
      notificationType: notificationType || null,
      hasRequestId: Boolean(requestId),
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ignored' }));
    return;
  }

  if (notificationType === 'MEDIA_AUTO_APPROVED') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'skipped', reason: 'auto-approved' }));
    return;
  }

  const supported = new Set(['MEDIA_PENDING', 'MEDIA_APPROVED', 'MEDIA_DECLINED', 'MEDIA_AVAILABLE']);
  if (!supported.has(notificationType)) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ignored' }));
    return;
  }

  const now = Date.now();
  pruneMap(recentWebhooks, DEDUPE_TTL_MS, now);
  const dedupeKey = `${notificationType}:${requestId}`;
  if (recentWebhooks.has(dedupeKey)) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'duplicate' }));
    return;
  }
  recentWebhooks.set(dedupeKey, now);

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ status: 'accepted' }));

  const replyTo = scheduler.config.featureFlags?.replyTo || '';
  setImmediate(() => {
    processSeerrWebhookEvent(
      { notificationType, requestId: String(requestId).trim(), seerrConfig, replyTo },
      deps
    );
  });
}

module.exports = {
  handleWebhook,
  processSeerrWebhookEvent,
  timingSafeSecretMatch,
  recentWebhooks,
  missingEmailAlertCache,
};
