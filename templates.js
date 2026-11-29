const HTML_ESCAPE_KEYS = new Set([
  'mediaName',
  'mediaCategory',
  'mediaType',
  'requesterName',
  'requesterEmail',
  'actionBy',
  'decisionStatus',
  'requestId',
  'overview',
]);

const URL_ESCAPE_KEYS = new Set(['posterUrl', 'requestUrl', 'jellyfinUrl']);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeUrlAttr(str) {
  return String(str).replace(/"/g, '&quot;');
}

/**
 * Shared dark-mode email shell styled after https://debagnik.in.
 */
function buildCardTemplate({ badgeText, badgeBg, badgeColor, headingText, introHtml, detailsRowsHtml, ctaUrl, ctaLabel, footerNote }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><style>@import url('https://fonts.googleapis.com/css?family=Poppins:400,600,700');</style><title>${headingText}</title></head><body style="margin:0; padding:0; background-color:#000000; font-family:'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#cccccc;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#000000; padding:32px 16px;"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px; width:100%; background-color:#111318; border-radius:12px; overflow:hidden; border:1px solid #323641;"><tr><td align="center" style="background-color:#000000; padding:18px 28px; border-bottom:1px solid #323641;"><img src="https://debagnik.in/img/favicon.png" alt="Debagnik.in" width="36" height="36" style="display:inline-block; vertical-align:middle; border:0; border-radius:6px;" /><span style="display:inline-block; vertical-align:middle; margin-left:10px; font-size:15px; font-weight:700; color:#ffffff; letter-spacing:0.3px;">Kanshi <span style="color:#3deaa4;">× Seerr</span></span></td></tr><tr><td style="padding:24px 28px 16px 28px;"><span style="display:inline-block; background-color:${badgeBg}; color:${badgeColor}; font-size:11px; font-weight:700; letter-spacing:0.8px; text-transform:uppercase; padding:5px 12px; border-radius:999px;">${badgeText}</span><h1 style="margin:12px 0 6px 0; font-size:22px; font-weight:700; line-height:1.3; color:#ffffff;">${headingText}</h1><p style="margin:0; font-size:14px; line-height:1.6; color:#cccccc;">${introHtml}</p></td></tr><tr><td style="padding:8px 28px 24px 28px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#181a20; border:1px solid #323641; border-radius:10px; overflow:hidden;"><tr><td width="136" valign="top" style="padding:14px;"><img src="{{posterUrl}}" alt="{{mediaName}}" width="120" style="display:block; width:120px; height:auto; border-radius:8px; border:1px solid #323641;" /></td><td valign="top" style="padding:14px 16px 14px 4px;"><div style="font-size:16px; font-weight:700; color:#ffffff; margin-bottom:6px;">{{mediaName}}</div><span style="display:inline-block; background-color:#000000; color:#3deaa4; border:1px solid #323641; font-size:11px; font-weight:600; padding:3px 9px; border-radius:999px; margin-bottom:10px;">{{mediaCategory}}</span><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px; line-height:1.6;">${detailsRowsHtml}</table><div style="margin-top:16px;"><a href="${ctaUrl}" style="display:inline-block; background-color:#3deaa4; color:#000000; font-size:13px; font-weight:700; text-decoration:none; padding:9px 18px; border-radius:4px;">${ctaLabel}</a></div></td></tr></table></td></tr><tr><td style="background-color:#000000; padding:18px 28px; border-top:1px solid #323641; font-size:12px; color:#9ca3af; text-align:center; line-height:1.6;"><div>${footerNote}</div><div style="margin-top:6px;">Powered by <a href="https://debagnik.in" style="color:#3deaa4; text-decoration:underline; font-weight:600;">debagnik.in</a> • <a href="https://github.com/Debagnik/project-kanshi" style="color:#da532c; text-decoration:underline;">Kanshi</a></div></td></tr></table></td></tr></table></body></html>`;
}

const DEFAULT_TEMPLATES = {
  SEERR_SUBJECT_ADMIN_REQUEST_MADE: '[Seerr] New {{mediaCategory}} Request: {{mediaName}}',
  SEERR_TEMPLATE_ADMIN_REQUEST_MADE: buildCardTemplate({
    badgeText: '● Pending Approval',
    badgeBg: 'rgba(218,83,44,0.2)',
    badgeColor: '#da532c',
    headingText: 'New Media Request',
    introHtml: 'A new request has been submitted and is awaiting admin approval.',
    detailsRowsHtml:
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Requested By</td><td style="color:#ffffff; font-weight:600;">{{requesterName}}</td></tr>' +
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Email</td><td style="color:#cccccc;">{{requesterEmail}}</td></tr>',
    ctaUrl: '{{requestUrl}}',
    ctaLabel: 'Review Request',
    footerNote: 'You are receiving this because you are a Seerr admin or maintainer.',
  }),

  SEERR_SUBJECT_REQUESTER_REQUEST_MADE: '[Seerr] Request Submitted: {{mediaName}}',
  SEERR_TEMPLATE_REQUESTER_REQUEST_MADE: buildCardTemplate({
    badgeText: '● Request Submitted',
    badgeBg: 'rgba(61,234,164,0.16)',
    badgeColor: '#3deaa4',
    headingText: 'Awaiting Approval',
    introHtml: 'Your request has been received and is awaiting approval from an admin.',
    detailsRowsHtml:
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Status</td><td style="color:#3deaa4; font-weight:600;">Pending Approval</td></tr>',
    ctaUrl: '{{requestUrl}}',
    ctaLabel: 'View Request Status',
    footerNote: 'You will receive another email once an admin reviews your request.',
  }),

  SEERR_SUBJECT_ADMIN_REQUEST_APPROVED: '[Seerr] Request {{decisionStatus}}: {{mediaName}}',
  SEERR_TEMPLATE_ADMIN_REQUEST_APPROVED: buildCardTemplate({
    badgeText: '● Request {{decisionStatus}}',
    badgeBg: 'rgba(61,234,164,0.16)',
    badgeColor: '#3deaa4',
    headingText: 'Request {{decisionStatus}}',
    introHtml: 'A media request has been <strong style="color:#ffffff;">{{decisionStatus}}</strong>.',
    detailsRowsHtml:
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Decision</td><td style="color:#3deaa4; font-weight:700;">{{decisionStatus}}</td></tr>' +
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Action By</td><td style="color:#ffffff; font-weight:600;">{{actionBy}}</td></tr>' +
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Requester</td><td style="color:#cccccc;">{{requesterName}}</td></tr>',
    ctaUrl: '{{requestUrl}}',
    ctaLabel: 'View Request',
    footerNote: 'You are receiving this because you are a Seerr admin or maintainer.',
  }),

  SEERR_SUBJECT_REQUESTER_REQUEST_APPROVED: '[Seerr] Your Request Was {{decisionStatus}}: {{mediaName}}',
  SEERR_TEMPLATE_REQUESTER_REQUEST_APPROVED: buildCardTemplate({
    badgeText: '● {{decisionStatus}}',
    badgeBg: 'rgba(61,234,164,0.16)',
    badgeColor: '#3deaa4',
    headingText: 'Request {{decisionStatus}}',
    introHtml: 'Your request for <strong style="color:#ffffff;">{{mediaName}}</strong> has been <strong style="color:#3deaa4;">{{decisionStatus}}</strong> by an admin. If approved, it will be available on Jellyfin in some time.',
    detailsRowsHtml:
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Decision</td><td style="color:#ffffff; font-weight:700;">{{decisionStatus}}</td></tr>',
    ctaUrl: '{{requestUrl}}',
    ctaLabel: 'View Request',
    footerNote: 'We will notify you again once the download finishes.',
  }),

  SEERR_SUBJECT_ADMIN_REQUEST_FULFILLED: '[Seerr] Now Available: {{mediaName}}',
  SEERR_TEMPLATE_ADMIN_REQUEST_FULFILLED: buildCardTemplate({
    badgeText: '✓ Available on Jellyfin',
    badgeBg: 'rgba(61,234,164,0.2)',
    badgeColor: '#3deaa4',
    headingText: 'Download Completed',
    introHtml: 'Requested media has finished downloading and is now live on Jellyfin.',
    detailsRowsHtml:
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Requester</td><td style="color:#ffffff; font-weight:600;">{{requesterName}}</td></tr>' +
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Request</td><td style="color:#cccccc;"><a href="{{requestUrl}}" style="color:#3deaa4; text-decoration:underline;">View Request</a></td></tr>',
    ctaUrl: '{{jellyfinUrl}}',
    ctaLabel: 'Watch on Jellyfin',
    footerNote: 'You are receiving this because you are a Seerr admin or maintainer.',
  }),

  SEERR_SUBJECT_REQUESTER_REQUEST_FULFILLED: '[Seerr] Ready to Watch: {{mediaName}}',
  SEERR_TEMPLATE_REQUESTER_REQUEST_FULFILLED: buildCardTemplate({
    badgeText: '✓ Ready to Watch',
    badgeBg: 'rgba(61,234,164,0.2)',
    badgeColor: '#3deaa4',
    headingText: 'Your Media is Ready!',
    introHtml: '<strong style="color:#ffffff;">{{mediaName}}</strong> has finished downloading and is now available to stream on Jellyfin.',
    detailsRowsHtml:
      '<tr><td style="color:#9ca3af; padding:2px 8px 2px 0;">Category</td><td style="color:#3deaa4; font-weight:600;">{{mediaCategory}}</td></tr>',
    ctaUrl: '{{jellyfinUrl}}',
    ctaLabel: 'Watch on Jellyfin',
    footerNote: 'Enjoy watching!',
  }),
};

/**
 * Interpolates {{key}} placeholders in Seerr email subjects or HTML bodies.
 */
function renderSeerrTemplate(templateStr, variables = {}, { isHtml = true } = {}) {
  const source = String(templateStr || '');
  return source.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const raw = variables[key] !== undefined && variables[key] !== null ? String(variables[key]) : '';
    if (!isHtml) return raw;
    if (URL_ESCAPE_KEYS.has(key)) return escapeUrlAttr(raw);
    if (HTML_ESCAPE_KEYS.has(key)) return escapeHtml(raw);
    return raw;
  });
}

module.exports = {
  DEFAULT_TEMPLATES,
  renderSeerrTemplate,
  escapeHtml,
};

