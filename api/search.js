const express = require('express');
const router = express.Router();
const { scrapeProperty, detectPlatform } = require('./scraper');
const {
  textSearch,
  imageSearch,
  isExcludedDomain,
  getDomain,
  hasDirectBookingIndicator,
  hasPMIndicator,
} = require('./google-search');
const { getDb } = require('./db');

// Main search endpoint
router.post('/', async (req, res) => {
  try {
    const { url, propertyName, location, images } = req.body;

    let property = {
      propertyName: propertyName || '',
      location: location || '',
      hostName: '',
      images: images || [],
      platform: '',
      sourceUrl: url || '',
    };

    // Step 1: If URL provided, scrape the listing
    if (url) {
      const platform = detectPlatform(url);
      if (!platform) {
        return res.status(400).json({
          error: 'Unsupported URL. Please provide a link from Airbnb, Booking.com, or VRBO.',
          suggestion: 'You can also enter the property name and location manually.',
        });
      }

      try {
        property = await scrapeProperty(url);
      } catch (err) {
        console.error('Scraping error:', err);
        // Continue with whatever we have
      }
    }

    // Validate we have enough info to search
    if (!property.propertyName && !property.location && property.images.length === 0) {
      return res.status(400).json({
        error: 'Not enough information to search. Please provide a property name and location, or try a different URL.',
      });
    }

    // Step 2: Perform searches in parallel
    const searchPromises = [];
    const searchQueries = [];

    // Text search 1: Property name + location + "vacation rental"
    if (property.propertyName && property.location) {
      const q1 = `"${property.propertyName}" ${property.location} vacation rental`;
      searchQueries.push(q1);
      searchPromises.push(textSearch(q1).catch(() => []));
    }

    // Text search 2: Property name + location + "property management"
    if (property.propertyName && property.location) {
      const q2 = `"${property.propertyName}" ${property.location} property management`;
      searchQueries.push(q2);
      searchPromises.push(textSearch(q2).catch(() => []));
    }

    // Text search 3: Property name + "book direct"
    if (property.propertyName) {
      const q3 = `"${property.propertyName}" book direct`;
      searchQueries.push(q3);
      searchPromises.push(textSearch(q3).catch(() => []));
    }

    // Text search 4: Host/management company name
    if (property.hostName) {
      const q4 = `"${property.hostName}" ${property.location || ''} vacation rental management`;
      searchQueries.push(q4);
      searchPromises.push(textSearch(q4).catch(() => []));
    }

    // Text search 5: Broader search without quotes
    if (property.propertyName && property.location) {
      const q5 = `${property.propertyName} ${property.location} direct booking`;
      searchQueries.push(q5);
      searchPromises.push(textSearch(q5).catch(() => []));
    }

    // Image search: Use first available image
    if (property.images && property.images.length > 0) {
      searchPromises.push(imageSearch(property.images[0]).catch(() => []));
    }

    const searchResults = await Promise.all(searchPromises);

    // Step 3: Combine and deduplicate results
    const allResults = searchResults.flat();
    const resultMap = new Map();

    for (const item of allResults) {
      if (!item || !item.link) continue;
      if (isExcludedDomain(item.link)) continue;

      const domain = getDomain(item.link);
      const key = domain;

      if (resultMap.has(key)) {
        // Merge: increase score for duplicate appearances
        const existing = resultMap.get(key);
        existing.appearances += 1;
        // Keep the most informative title/snippet
        if (item.title && item.title.length > (existing.title || '').length) {
          existing.title = item.title;
        }
        if (item.snippet && item.snippet.length > (existing.snippet || '').length) {
          existing.snippet = item.snippet;
        }
      } else {
        resultMap.set(key, {
          url: item.link,
          domain,
          title: item.title || '',
          snippet: item.snippet || '',
          appearances: 1,
          displayLink: item.displayLink || domain,
        });
      }
    }

    // Step 4: Score and rank results
    const scoredResults = Array.from(resultMap.values()).map((r) => {
      let score = 0;
      const reasons = [];

      // Multiple search appearances (strong signal)
      if (r.appearances >= 3) {
        score += 30;
        reasons.push('Found across multiple searches');
      } else if (r.appearances >= 2) {
        score += 20;
        reasons.push('Found in multiple searches');
      }

      // Property name appears in title or snippet
      if (property.propertyName) {
        const nameLower = property.propertyName.toLowerCase();
        const nameWords = nameLower.split(/\s+/).filter((w) => w.length > 3);

        if (r.title.toLowerCase().includes(nameLower)) {
          score += 25;
          reasons.push('Exact property name in title');
        } else {
          const matchingWords = nameWords.filter(
            (w) =>
              r.title.toLowerCase().includes(w) ||
              r.snippet.toLowerCase().includes(w)
          );
          if (matchingWords.length > 0) {
            score += 10 + matchingWords.length * 3;
            reasons.push('Property name keywords match');
          }
        }
      }

      // Location match
      if (property.location) {
        const locWords = property.location
          .toLowerCase()
          .split(/[\s,]+/)
          .filter((w) => w.length > 2);
        const matchingLocWords = locWords.filter(
          (w) =>
            r.title.toLowerCase().includes(w) ||
            r.snippet.toLowerCase().includes(w)
        );
        if (matchingLocWords.length > 0) {
          score += 5 + matchingLocWords.length * 2;
          reasons.push('Location match');
        }
      }

      // Direct booking indicators in URL/title/snippet
      if (hasDirectBookingIndicator(r.url, r.title, r.snippet)) {
        score += 15;
        reasons.push('Direct booking indicators found');
      }

      // Property management company indicator
      if (hasPMIndicator(r.title, r.snippet)) {
        score += 10;
        reasons.push('Property management company');
        r.isManagementCompany = true;
      }

      // Host name match
      if (property.hostName) {
        const hostLower = property.hostName.toLowerCase();
        if (
          r.title.toLowerCase().includes(hostLower) ||
          r.snippet.toLowerCase().includes(hostLower) ||
          r.domain.toLowerCase().includes(hostLower.replace(/\s+/g, ''))
        ) {
          score += 20;
          reasons.push('Host/manager name match');
        }
      }

      // Penalize generic results
      const genericDomains = ['yelp.com', 'bbb.org', 'linkedin.com', 'glassdoor.com'];
      if (genericDomains.some((d) => r.domain.includes(d))) {
        score -= 20;
      }

      // Boost domains that look like booking sites
      if (/\.(direct|book|stay|reserve)/i.test(r.domain)) {
        score += 10;
        reasons.push('Domain suggests direct booking');
      }

      r.score = Math.max(0, score);
      r.reasons = reasons;

      // Confidence level
      if (r.score >= 40) {
        r.confidence = 'high';
      } else if (r.score >= 20) {
        r.confidence = 'medium';
      } else {
        r.confidence = 'low';
      }

      return r;
    });

    // Sort by score descending
    scoredResults.sort((a, b) => b.score - a.score);

    // Take top 5
    const topResults = scoredResults.slice(0, 5);

    // Identify management companies
    const managementCompanies = scoredResults
      .filter((r) => r.isManagementCompany)
      .slice(0, 3)
      .map((r) => ({
        name: r.title.replace(/\s*[-|].*$/, '').trim(),
        url: r.url,
        domain: r.domain,
      }));

    // Step 5: Log search to database
    let searchId = null;
    try {
      const db = getDb();
      const stmt = db.prepare(
        'INSERT INTO searches (property_name, location, source_platform, source_url, results_count) VALUES (?, ?, ?, ?, ?)'
      );
      const result = stmt.run(
        property.propertyName || null,
        property.location || null,
        property.platform || null,
        property.sourceUrl || null,
        topResults.length
      );
      searchId = result.lastInsertRowid;
    } catch (dbErr) {
      console.error('DB logging error:', dbErr);
    }

    // Step 6: Return results
    res.json({
      success: true,
      property: {
        name: property.propertyName,
        location: property.location,
        platform: property.platform,
        hostName: property.hostName,
        scrapingError: property.scrapingError || null,
      },
      results: topResults.map((r) => ({
        url: r.url,
        domain: r.domain,
        displayLink: r.displayLink,
        title: r.title,
        snippet: r.snippet,
        confidence: r.confidence,
        score: r.score,
        reasons: r.reasons,
        isManagementCompany: r.isManagementCompany || false,
      })),
      managementCompanies,
      searchId,
      totalResultsFound: scoredResults.length,
    });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({
      error: 'Search failed. Please try again.',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  }
});

// Track link clicks
router.post('/click', (req, res) => {
  const { searchId, url, domain, confidence } = req.body;

  try {
    const db = getDb();
    const stmt = db.prepare(
      'INSERT INTO link_clicks (search_id, clicked_url, domain, confidence) VALUES (?, ?, ?, ?)'
    );
    stmt.run(searchId || null, url, domain, confidence);
    res.json({ success: true });
  } catch (err) {
    console.error('Click tracking error:', err);
    res.json({ success: false });
  }
});

module.exports = router;
