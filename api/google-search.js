const fetch = require('node-fetch');

const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;
const GOOGLE_CX = process.env.GOOGLE_CX;

// Domains to exclude from results (the platforms themselves)
const EXCLUDED_DOMAINS = [
  'airbnb.com',
  'airbnb.co.uk',
  'airbnb.com.au',
  'booking.com',
  'vrbo.com',
  'homeaway.com',
  'tripadvisor.com',
  'expedia.com',
  'hotels.com',
  'agoda.com',
  'kayak.com',
  'trivago.com',
  'google.com',
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'pinterest.com',
  'reddit.com',
  'tiktok.com',
  'wikipedia.org',
];

// Domains that strongly indicate a direct booking site
const DIRECT_BOOKING_INDICATORS = [
  'book',
  'reserve',
  'stay',
  'villa',
  'rental',
  'cottage',
  'chalet',
  'lodge',
  'retreat',
  'getaway',
  'holiday',
  'vacation',
  'accommodation',
  'property',
  'management',
  'hospitality',
  'homes',
  'apartments',
  'suites',
  'residences',
];

// Property management company keywords
const PM_KEYWORDS = [
  'property management',
  'vacation rental management',
  'holiday letting',
  'rental management',
  'managed by',
  'professionally managed',
];

async function textSearch(query, excludeSites = []) {
  if (!GOOGLE_API_KEY || !GOOGLE_CX) {
    throw new Error('Google API credentials not configured');
  }

  // Build exclusion query
  const exclusions = [...EXCLUDED_DOMAINS, ...excludeSites]
    .map((d) => `-site:${d}`)
    .join(' ');

  const fullQuery = `${query} ${exclusions}`;

  const params = new URLSearchParams({
    key: GOOGLE_API_KEY,
    cx: GOOGLE_CX,
    q: fullQuery,
    num: '10',
  });

  const url = `https://www.googleapis.com/customsearch/v1?${params}`;

  const response = await fetch(url, { timeout: 10000 });
  if (!response.ok) {
    const err = await response.text();
    console.error('Google Search API error:', err);
    throw new Error(`Search API error: ${response.status}`);
  }

  const data = await response.json();
  return data.items || [];
}

async function imageSearch(imageUrl) {
  if (!GOOGLE_API_KEY || !GOOGLE_CX) {
    throw new Error('Google API credentials not configured');
  }

  // Google Custom Search API supports reverse image search via searchByImage
  const exclusions = EXCLUDED_DOMAINS.map((d) => `-site:${d}`).join(' ');

  const params = new URLSearchParams({
    key: GOOGLE_API_KEY,
    cx: GOOGLE_CX,
    searchType: 'image',
    q: exclusions,
    imgUrl: imageUrl,
    num: '10',
  });

  // Note: For true reverse image search, we use the image URL approach
  // Google CSE supports this but results may be limited
  const url = `https://www.googleapis.com/customsearch/v1?${params}`;

  try {
    const response = await fetch(url, { timeout: 10000 });
    if (!response.ok) {
      console.error('Image search failed:', response.status);
      return [];
    }
    const data = await response.json();
    return data.items || [];
  } catch (err) {
    console.error('Image search error:', err.message);
    return [];
  }
}

function isExcludedDomain(url) {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return EXCLUDED_DOMAINS.some(
      (d) => hostname === d || hostname.endsWith(`.${d}`)
    );
  } catch {
    return false;
  }
}

function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function hasDirectBookingIndicator(url, title, snippet) {
  const combined = `${url} ${title} ${snippet}`.toLowerCase();
  return DIRECT_BOOKING_INDICATORS.some((indicator) =>
    combined.includes(indicator)
  );
}

function hasPMIndicator(title, snippet) {
  const combined = `${title} ${snippet}`.toLowerCase();
  return PM_KEYWORDS.some((kw) => combined.includes(kw));
}

module.exports = {
  textSearch,
  imageSearch,
  isExcludedDomain,
  getDomain,
  hasDirectBookingIndicator,
  hasPMIndicator,
  EXCLUDED_DOMAINS,
};
