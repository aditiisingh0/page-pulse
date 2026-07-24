const cheerio = require('cheerio');

const FETCH_TIMEOUT_MS = 8000;
const MAX_REDIRECTS_NOTE = 'follows redirects automatically via fetch';

class AuditError extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code; // machine-readable error code
    this.status = status; // HTTP status to send back to the client
  }
}

/**
 * Validates that a string is a well-formed absolute http/https URL.
 * Throws AuditError('INVALID_URL') otherwise.
 */
function assertValidUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new AuditError('INVALID_URL', 'A URL is required.', 400);
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (err) {
    throw new AuditError('INVALID_URL', 'That is not a valid URL.', 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AuditError('INVALID_URL', 'Only http and https URLs are supported.', 400);
  }

  return parsed;
}

/**
 * Fetches a URL with a hard timeout, wrapping network failures into AuditError.
 */
async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const start = Date.now();

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'PagePulse-Audit-Bot/1.0 (+https://digitalheroesco.com)',
      },
    });
    const responseTimeMs = Date.now() - start;
    return { response, responseTimeMs };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new AuditError('TIMEOUT', `The page did not respond within ${FETCH_TIMEOUT_MS / 1000}s.`, 504);
    }
    throw new AuditError('FETCH_FAILED', `Could not reach that URL (${err.cause?.code || err.message}).`, 502);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs a full audit on a URL and returns the report object described in the brief.
 */
async function auditUrl(rawUrl) {
  const parsedUrl = assertValidUrl(rawUrl);

  const { response, responseTimeMs } = await fetchWithTimeout(parsedUrl.toString());

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    throw new AuditError(
      'NOT_HTML',
      `That URL returned "${contentType.split(';')[0] || 'an unknown content type'}", not an HTML page.`,
      422
    );
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  const title = $('title').first().text().trim() || null;
  const metaDescription = $('meta[name="description"]').attr('content')?.trim() || null;
  const h1Count = $('h1').length;

  const images = $('img');
  let imagesMissingAlt = 0;
  images.each((_, el) => {
    const alt = $(el).attr('alt');
    if (alt === undefined || alt.trim() === '') imagesMissingAlt += 1;
  });

  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = bodyText ? bodyText.split(' ').length : 0;

  return {
    url: parsedUrl.toString(),
    httpStatus: response.status,
    responseTimeMs,
    title,
    metaDescription,
    h1Count,
    totalImages: images.length,
    imagesMissingAlt,
    wordCount,
  };
}

module.exports = { auditUrl, assertValidUrl, AuditError };
