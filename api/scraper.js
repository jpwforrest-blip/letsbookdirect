const fetch = require('node-fetch');
const cheerio = require('cheerio');

// Platform detection patterns
const PLATFORMS = {
  airbnb: {
    patterns: [/airbnb\.(com|co\.uk|com\.au|ca|de|fr|es|it|pt|nl|ie)/i],
    extract: extractAirbnb,
  },
  booking: {
    patterns: [/booking\.com/i],
    extract: extractBooking,
  },
  vrbo: {
    patterns: [/vrbo\.com|homeaway\.com/i],
    extract: extractVrbo,
  },
};

function detectPlatform(url) {
  for (const [name, config] of Object.entries(PLATFORMS)) {
    if (config.patterns.some((p) => p.test(url))) {
      return name;
    }
  }
  return null;
}

async function fetchPage(url) {
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Cache-Control': 'no-cache',
  };

  const response = await fetch(url, {
    headers,
    redirect: 'follow',
    timeout: 15000,
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch page: ${response.status}`);
  }

  return response.text();
}

async function extractAirbnb(url) {
  const html = await fetchPage(url);
  const $ = cheerio.load(html);

  const result = {
    platform: 'airbnb',
    propertyName: '',
    location: '',
    hostName: '',
    images: [],
    description: '',
  };

  // Try multiple selectors for property name
  result.propertyName =
    $('meta[property="og:title"]').attr('content') ||
    $('h1').first().text().trim() ||
    $('title').text().replace(/ - Airbnb.*$/, '').trim();

  // Location from meta or structured data
  result.location =
    $('meta[property="og:locality"]').attr('content') ||
    $('meta[property="airbedandbreakfast:city"]').attr('content') ||
    '';

  const region =
    $('meta[property="og:region"]').attr('content') ||
    $('meta[property="airbedandbreakfast:region"]').attr('content') ||
    '';

  const country =
    $('meta[property="og:country-name"]').attr('content') || '';

  if (region && result.location) {
    result.location += `, ${region}`;
  } else if (!result.location && region) {
    result.location = region;
  }
  if (country) {
    result.location += result.location ? `, ${country}` : country;
  }

  // Try to get location from breadcrumbs or address sections
  if (!result.location) {
    $('[data-testid="listing-location"] span, .location-title').each(
      (_, el) => {
        const text = $(el).text().trim();
        if (text && text.length > 3) {
          result.location = text;
          return false;
        }
      }
    );
  }

  // Host name
  result.hostName =
    $('meta[property="airbedandbreakfast:host"]').attr('content') || '';
  if (!result.hostName) {
    $('[data-testid="host-profile"] h2, .host-name').each((_, el) => {
      const text = $(el).text().trim();
      if (text) {
        result.hostName = text.replace(/^Hosted by\s+/i, '');
        return false;
      }
    });
  }

  // Images
  $('meta[property="og:image"]').each((i, el) => {
    if (i < 3) {
      const imgUrl = $(el).attr('content');
      if (imgUrl) result.images.push(imgUrl);
    }
  });

  // Also try to extract from JSON-LD
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).html());
      if (data['@type'] === 'VacationRental' || data['@type'] === 'LodgingBusiness') {
        if (!result.propertyName && data.name) result.propertyName = data.name;
        if (!result.location && data.address) {
          const addr = data.address;
          result.location = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
            .filter(Boolean)
            .join(', ');
        }
      }
    } catch (e) {
      // ignore parse errors
    }
  });

  // Description snippet for better matching
  result.description =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    '';

  return result;
}

async function extractBooking(url) {
  const html = await fetchPage(url);
  const $ = cheerio.load(html);

  const result = {
    platform: 'booking',
    propertyName: '',
    location: '',
    hostName: '',
    images: [],
    description: '',
  };

  result.propertyName =
    $('meta[property="og:title"]').attr('content') ||
    $('h2#hp_hotel_name').text().trim() ||
    $('h1').first().text().trim() ||
    $('title').text().replace(/ \|.*$/, '').trim();

  result.location =
    $('meta[property="hotel:locality"]').attr('content') || '';

  const region = $('meta[property="hotel:region"]').attr('content') || '';
  const country = $('meta[property="hotel:country"]').attr('content') || '';

  if (region) result.location += result.location ? `, ${region}` : region;
  if (country) result.location += result.location ? `, ${country}` : country;

  if (!result.location) {
    result.location =
      $('[data-node_tt_id="location_score_tooltip"]').text().trim() ||
      $('.hp_address_subtitle').text().trim() ||
      '';
  }

  $('meta[property="og:image"]').each((i, el) => {
    if (i < 3) {
      const imgUrl = $(el).attr('content');
      if (imgUrl) result.images.push(imgUrl);
    }
  });

  result.description =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    '';

  return result;
}

async function extractVrbo(url) {
  const html = await fetchPage(url);
  const $ = cheerio.load(html);

  const result = {
    platform: 'vrbo',
    propertyName: '',
    location: '',
    hostName: '',
    images: [],
    description: '',
  };

  result.propertyName =
    $('meta[property="og:title"]').attr('content') ||
    $('h1').first().text().trim() ||
    $('title').text().replace(/ \|.*$/, '').trim();

  result.location =
    $('meta[property="og:locality"]').attr('content') || '';

  const region = $('meta[property="og:region"]').attr('content') || '';
  const country = $('meta[property="og:country-name"]').attr('content') || '';

  if (region) result.location += result.location ? `, ${region}` : region;
  if (country) result.location += result.location ? `, ${country}` : country;

  $('meta[property="og:image"]').each((i, el) => {
    if (i < 3) {
      const imgUrl = $(el).attr('content');
      if (imgUrl) result.images.push(imgUrl);
    }
  });

  result.description =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    '';

  // Try JSON-LD
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).html());
      if (data['@type'] === 'VacationRental' || data['@type'] === 'LodgingBusiness') {
        if (!result.propertyName && data.name) result.propertyName = data.name;
        if (!result.location && data.address) {
          const addr = data.address;
          result.location = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
            .filter(Boolean)
            .join(', ');
        }
      }
    } catch (e) {
      // ignore
    }
  });

  return result;
}

async function scrapeProperty(url) {
  const platform = detectPlatform(url);
  if (!platform) {
    throw new Error(
      'Unsupported platform. Please provide a URL from Airbnb, Booking.com, or VRBO.'
    );
  }

  try {
    const data = await PLATFORMS[platform].extract(url);
    data.sourceUrl = url;
    return data;
  } catch (err) {
    // If scraping fails, return minimal data with platform info
    console.error(`Scraping failed for ${url}:`, err.message);
    return {
      platform,
      propertyName: '',
      location: '',
      hostName: '',
      images: [],
      description: '',
      sourceUrl: url,
      scrapingError: err.message,
    };
  }
}

module.exports = { scrapeProperty, detectPlatform };
