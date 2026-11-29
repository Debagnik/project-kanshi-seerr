const fs = require('fs');
const path = require('path');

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

function loadTemplateFile(filename) {
  return fs.readFileSync(path.join(__dirname, 'templates', filename), 'utf8').trim();
}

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

const DEFAULT_TEMPLATES = {
  SEERR_SUBJECT_ADMIN_REQUEST_MADE: '[Netflex] New {{mediaCategory}} Request: {{mediaName}}',
  SEERR_TEMPLATE_ADMIN_REQUEST_MADE: loadTemplateFile('admin-request-made.html'),

  SEERR_SUBJECT_REQUESTER_REQUEST_MADE: '[Netflex] Request Submitted: {{mediaName}}',
  SEERR_TEMPLATE_REQUESTER_REQUEST_MADE: loadTemplateFile('requester-request-made.html'),

  SEERR_SUBJECT_ADMIN_REQUEST_APPROVED: '[Netflex] Request {{decisionStatus}}: {{mediaName}}',
  SEERR_TEMPLATE_ADMIN_REQUEST_APPROVED: loadTemplateFile('admin-request-approved.html'),

  SEERR_SUBJECT_REQUESTER_REQUEST_APPROVED: '[Netflex] Your Request Was {{decisionStatus}}: {{mediaName}}',
  SEERR_TEMPLATE_REQUESTER_REQUEST_APPROVED: loadTemplateFile('requester-request-approved.html'),

  SEERR_SUBJECT_ADMIN_REQUEST_FULFILLED: '[Netflex] Now Available: {{mediaName}}',
  SEERR_TEMPLATE_ADMIN_REQUEST_FULFILLED: loadTemplateFile('admin-request-fulfilled.html'),

  SEERR_SUBJECT_REQUESTER_REQUEST_FULFILLED: '[Netflex] Ready to Watch: {{mediaName}}',
  SEERR_TEMPLATE_REQUESTER_REQUEST_FULFILLED: loadTemplateFile('requester-request-fulfilled.html'),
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
