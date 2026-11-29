const { validateSeerrConfig, getSeerrSchema } = require('./config');
const { handleWebhook } = require('./webhookHandler');
const { handleAdminRoute } = require('./adminRoutes');

function getAdminStatus(config = {}) {
  const rawFlags = config.rawFlags || {};
  const validation = validateSeerrConfig(rawFlags);
  return {
    available: true,
    ...validation,
    schema: getSeerrSchema(),
  };
}

module.exports = {
  handleWebhook,
  handleAdminRoute,
  getAdminStatus,
  validateSeerrConfig,
};
