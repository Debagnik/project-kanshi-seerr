const axios = require('axios');

const MISSING_POSTER_URL = 'https://placehold.co/810x1200/EEE/31343C?font=lora&text=Poster+Missing';
const PERMISSION_ADMIN = 2;
const PERMISSION_MANAGE_REQUESTS = 16;
const ADMIN_MAINTAINER_MASK = PERMISSION_ADMIN | PERMISSION_MANAGE_REQUESTS; // 18

function createClient(baseUrl, apiKey) {
  return axios.create({
    baseURL: String(baseUrl || '').replace(/\/+$/, ''),
    timeout: 10000,
    headers: {
      'X-Api-Key': apiKey,
      Accept: 'application/json',
    },
  });
}

async function fetchRequestDetails(baseUrl, apiKey, requestId) {
  const client = createClient(baseUrl, apiKey);
  const res = await client.get(`/api/v1/request/${encodeURIComponent(requestId)}`);
  const data = res.data || {};
  const media = data.media || {};
  const requestedBy = data.requestedBy || {};
  const modifiedBy = data.modifiedBy || null;

  return {
    requestId: data.id || requestId,
    mediaType: media.mediaType === 'tv' ? 'tv' : 'movie',
    tmdbId: media.tmdbId,
    requesterName: requestedBy.displayName || requestedBy.username || requestedBy.email || 'Unknown User',
    requesterEmail: requestedBy.email ? String(requestedBy.email).trim() : '',
    actionBy: modifiedBy
      ? modifiedBy.displayName || modifiedBy.username || modifiedBy.email || 'Admin'
      : 'Admin',
    isAutoApprove: Boolean(data.isAutoApprove),
  };
}

function classifyMediaCategory(mediaType, mediaData) {
  const genres = Array.isArray(mediaData.genres) ? mediaData.genres : [];
  const isAnimation = genres.some(
    (g) => g && (g.id === 16 || String(g.name || '').toLowerCase() === 'animation')
  );
  const isJapanese =
    mediaData.originalLanguage === 'ja' ||
    (Array.isArray(mediaData.originCountry) && mediaData.originCountry.includes('JP'));

  if (isAnimation && isJapanese) {
    return 'Anime';
  }
  return mediaType === 'tv' ? 'TV' : 'Movie';
}

async function fetchMediaDetails(baseUrl, apiKey, mediaType, tmdbId, { publicUrl, jellyfinPublicUrl }) {
  const client = createClient(baseUrl, apiKey);
  const endpointType = mediaType === 'tv' ? 'tv' : 'movie';
  const res = await client.get(`/api/v1/${endpointType}/${encodeURIComponent(tmdbId)}`);
  const data = res.data || {};

  const title = data.title || data.name || 'Unknown Title';
  const rawDate = data.releaseDate || data.firstAirDate || '';
  const year = rawDate && String(rawDate).length >= 4 ? String(rawDate).slice(0, 4) : '';
  const mediaName = year ? `${title} (${year})` : title;

  const posterUrl = data.posterPath
    ? `https://image.tmdb.org/t/p/w500${data.posterPath}`
    : MISSING_POSTER_URL;

  const mediaCategory = classifyMediaCategory(endpointType, data);
  const cleanPublicUrl = String(publicUrl || '').replace(/\/+$/, '');
  const requestUrl = `${cleanPublicUrl}/${endpointType}/${tmdbId}`;

  const mediaInfo = data.mediaInfo || {};
  const cleanJfUrl = String(jellyfinPublicUrl || '').replace(/\/+$/, '');
  let jellyfinUrl = cleanJfUrl;
  if (cleanJfUrl && mediaInfo.jellyfinMediaId) {
    jellyfinUrl = `${cleanJfUrl}/web/#/details?id=${encodeURIComponent(mediaInfo.jellyfinMediaId)}`;
  } else if (mediaInfo.mediaUrl) {
    const rawMediaUrl = String(mediaInfo.mediaUrl).trim();
    if (cleanJfUrl) {
      try {
        const parsed = new URL(rawMediaUrl);
        jellyfinUrl = `${cleanJfUrl}${parsed.pathname}${parsed.search}${parsed.hash}`;
      } catch {
        jellyfinUrl = cleanJfUrl;
      }
    } else {
      jellyfinUrl = rawMediaUrl;
    }
  }

  return {
    mediaName,
    mediaCategory,
    mediaType: endpointType,
    posterUrl,
    requestUrl,
    jellyfinUrl,
    overview: data.overview || '',
  };
}

/**
 * Fetches all Seerr admins & maintainers (permissions & 18) with pagination.
 * Throws if the API fails or zero valid admin/maintainer emails exist.
 */
async function fetchAdminRecipients(baseUrl, apiKey) {
  const client = createClient(baseUrl, apiKey);
  const take = 100;
  let skip = 0;
  let totalResults = Infinity;
  const allUsers = [];

  while (skip < totalResults) {
    const res = await client.get('/api/v1/user', { params: { take, skip } });
    const data = res.data || {};
    const results = Array.isArray(data.results) ? data.results : [];
    allUsers.push(...results);
    totalResults = data.pageInfo?.results ?? results.length;
    if (results.length === 0) break;
    skip += results.length;
  }

  const adminEmailSet = new Set();
  const superuserEmailSet = new Set();
  const usersMissingEmail = [];

  for (const user of allUsers) {
    const perms = Number(user.permissions || 0);
    if ((perms & ADMIN_MAINTAINER_MASK) === 0) continue;

    const email = user.email ? String(user.email).trim() : '';
    const hasValidEmail = Boolean(email && email.includes('@'));

    if (!hasValidEmail) {
      usersMissingEmail.push({
        id: user.id,
        username: user.username || user.displayName || `user#${user.id}`,
        permissions: perms,
      });
      continue;
    }

    adminEmailSet.add(email);
    if ((perms & PERMISSION_ADMIN) !== 0) {
      superuserEmailSet.add(email);
    }
  }

  const adminEmails = [...adminEmailSet];
  const superuserEmails = [...superuserEmailSet];

  if (adminEmails.length === 0) {
    throw new Error('No valid admin or maintainer email addresses found in Seerr');
  }

  return {
    adminEmails,
    superuserEmails,
    usersMissingEmail,
  };
}

module.exports = {
  MISSING_POSTER_URL,
  PERMISSION_ADMIN,
  PERMISSION_MANAGE_REQUESTS,
  ADMIN_MAINTAINER_MASK,
  fetchRequestDetails,
  fetchMediaDetails,
  fetchAdminRecipients,
  classifyMediaCategory,
};

