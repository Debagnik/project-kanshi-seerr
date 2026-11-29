const { batchUpsertFeatureFlags } = require('../sheetsAdmin');
const { fetchConfigFromSheets } = require('../sheetsConfig');
const logger = require('../logger');
const { ALL_SEERR_KEYS, buildMissingSeedRows } = require('./config');

async function handleAdminRoute({ req, res, urlPath, body, scheduler }) {
  if (urlPath === '/api/admin/seerr/seed' && req.method === 'POST') {
    const rawFlags = scheduler.config.rawFlags || {};
    const missingRows = buildMissingSeedRows(rawFlags);
    if (missingRows.length > 0) {
      await batchUpsertFeatureFlags(missingRows);
    }
    const updatedConfig = await fetchConfigFromSheets();
    await scheduler.updateConfig(updatedConfig);
    logger.info('Admin', 'Seeded missing Seerr feature flags', {
      addedCount: missingRows.length,
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, addedKeys: missingRows.map((r) => r.key) }));
    return true;
  }

  if (urlPath === '/api/admin/seerr/config' && req.method === 'PUT') {
    const allowedSet = new Set(ALL_SEERR_KEYS);
    const incoming = Array.isArray(body.flags) ? body.flags : [];
    const filtered = incoming.filter((f) => f && allowedSet.has(f.key));

    if (filtered.length > 0) {
      await batchUpsertFeatureFlags(filtered);
    }
    const updatedConfig = await fetchConfigFromSheets();
    await scheduler.updateConfig(updatedConfig);
    logger.info('Admin', 'Updated Seerr configuration', {
      updatedCount: filtered.length,
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return true;
  }

  return false;
}

module.exports = { handleAdminRoute };
