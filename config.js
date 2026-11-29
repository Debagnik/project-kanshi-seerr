const { DEFAULT_TEMPLATES } = require('./templates');
const logger = require('../logger');

const SEERR_MASTER_KEY = 'SEERR_NOTIFICATIONS_ENABLED';

const SEERR_TOGGLE_KEYS = [
  'SEERR_EMAIL_ADMIN_REQUEST_MADE',
  'SEERR_EMAIL_REQUESTER_REQUEST_MADE',
  'SEERR_EMAIL_ADMIN_REQUEST_APPROVED',
  'SEERR_EMAIL_REQUESTER_REQUEST_APPROVED',
  'SEERR_EMAIL_ADMIN_REQUEST_FULFILLED',
  'SEERR_EMAIL_REQUESTER_REQUEST_FULFILLED',
];

const SEERR_CONNECTION_KEYS = [
  'SEERR_BASE_URL',
  'SEERR_PUBLIC_URL',
  'SEERR_API_KEY',
  'SEERR_WEBHOOK_SECRET',
  'SEERR_JELLYFIN_PUBLIC_URL',
];

const SEERR_TEMPLATE_KEYS = Object.keys(DEFAULT_TEMPLATES);

const ALL_REQUIRED_KEYS = [
  ...SEERR_TOGGLE_KEYS,
  ...SEERR_CONNECTION_KEYS,
  ...SEERR_TEMPLATE_KEYS,
];

const ALL_SEERR_KEYS = [SEERR_MASTER_KEY, ...ALL_REQUIRED_KEYS];

function parseBool(val, defaultVal = false) {
  if (val === undefined || val === null || val === '') return defaultVal;
  return String(val).trim().toLowerCase() === 'true';
}

function getSeerrSchema() {
  return {
    masterKey: SEERR_MASTER_KEY,
    toggleKeys: SEERR_TOGGLE_KEYS,
    connectionKeys: SEERR_CONNECTION_KEYS,
    templateKeys: SEERR_TEMPLATE_KEYS,
    allKeys: ALL_SEERR_KEYS,
    defaults: DEFAULT_TEMPLATES,
    placeholders: [
      '{{mediaName}}',
      '{{mediaCategory}}',
      '{{mediaType}}',
      '{{posterUrl}}',
      '{{requesterName}}',
      '{{requesterEmail}}',
      '{{actionBy}}',
      '{{decisionStatus}}',
      '{{requestUrl}}',
      '{{jellyfinUrl}}',
      '{{requestId}}',
      '{{overview}}',
    ],
  };
}

/**
 * Validates raw FeatureFlags for Seerr notifications without throwing.
 * If SEERR_NOTIFICATIONS_ENABLED is missing, silently defaults to false.
 */
function validateSeerrConfig(rawFlags = {}) {
  const hasMasterKey = Object.prototype.hasOwnProperty.call(rawFlags, SEERR_MASTER_KEY);
  const enabled = hasMasterKey ? parseBool(rawFlags[SEERR_MASTER_KEY], false) : false;

  if (!enabled) {
    return {
      enabled: false,
      valid: true,
      missingKeys: [],
      emptyKeys: [],
    };
  }

  const missingKeys = [];
  const emptyKeys = [];

  for (const key of ALL_REQUIRED_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(rawFlags, key)) {
      missingKeys.push(key);
    } else if (
      (SEERR_CONNECTION_KEYS.includes(key) || SEERR_TEMPLATE_KEYS.includes(key)) &&
      String(rawFlags[key] ?? '').trim() === ''
    ) {
      emptyKeys.push(key);
    }
  }

  const valid = missingKeys.length === 0 && emptyKeys.length === 0;
  if (!valid) {
    logger.error('SeerrConfig', 'Seerr notifications enabled but configuration is incomplete', {
      missingKeys,
      emptyKeys,
    });
  }

  return {
    enabled: true,
    valid,
    missingKeys,
    emptyKeys,
  };
}

function parseSeerrConfig(rawFlags = {}) {
  const validation = validateSeerrConfig(rawFlags);
  return {
    ...validation,
    toggles: {
      adminRequestMade: parseBool(rawFlags.SEERR_EMAIL_ADMIN_REQUEST_MADE, true),
      requesterRequestMade: parseBool(rawFlags.SEERR_EMAIL_REQUESTER_REQUEST_MADE, true),
      adminRequestApproved: parseBool(rawFlags.SEERR_EMAIL_ADMIN_REQUEST_APPROVED, true),
      requesterRequestApproved: parseBool(rawFlags.SEERR_EMAIL_REQUESTER_REQUEST_APPROVED, true),
      adminRequestFulfilled: parseBool(rawFlags.SEERR_EMAIL_ADMIN_REQUEST_FULFILLED, true),
      requesterRequestFulfilled: parseBool(rawFlags.SEERR_EMAIL_REQUESTER_REQUEST_FULFILLED, true),
    },
    baseUrl: String(rawFlags.SEERR_BASE_URL || '').trim().replace(/\/+$/, ''),
    publicUrl: String(rawFlags.SEERR_PUBLIC_URL || '').trim().replace(/\/+$/, ''),
    apiKey: String(rawFlags.SEERR_API_KEY || '').trim(),
    webhookSecret: String(rawFlags.SEERR_WEBHOOK_SECRET || '').trim(),
    jellyfinPublicUrl: String(rawFlags.SEERR_JELLYFIN_PUBLIC_URL || '').trim().replace(/\/+$/, ''),
    templates: Object.fromEntries(
      SEERR_TEMPLATE_KEYS.map((k) => [k, rawFlags[k] || DEFAULT_TEMPLATES[k]])
    ),
  };
}

function buildMissingSeedRows(rawFlags = {}) {
  const rows = [];
  if (!Object.prototype.hasOwnProperty.call(rawFlags, SEERR_MASTER_KEY)) {
    rows.push({
      key: SEERR_MASTER_KEY,
      value: 'false',
      type: 'boolean',
      comment: 'Master toggle for Seerr webhook email notifications',
    });
  }
  for (const key of SEERR_TOGGLE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(rawFlags, key)) {
      rows.push({
        key,
        value: 'true',
        type: 'boolean',
        comment: `Seerr notification toggle for ${key}`,
      });
    }
  }
  for (const key of SEERR_CONNECTION_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(rawFlags, key)) {
      rows.push({
        key,
        value: '',
        type: 'string',
        comment: `Seerr connection setting (${key})`,
      });
    }
  }
  for (const key of SEERR_TEMPLATE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(rawFlags, key)) {
      rows.push({
        key,
        value: DEFAULT_TEMPLATES[key],
        type: 'string',
        comment: `Seerr email ${key.includes('_SUBJECT_') ? 'subject' : 'HTML template'}`,
      });
    }
  }
  return rows;
}

module.exports = {
  SEERR_MASTER_KEY,
  SEERR_TOGGLE_KEYS,
  SEERR_CONNECTION_KEYS,
  SEERR_TEMPLATE_KEYS,
  ALL_SEERR_KEYS,
  getSeerrSchema,
  validateSeerrConfig,
  parseSeerrConfig,
  buildMissingSeedRows,
};

