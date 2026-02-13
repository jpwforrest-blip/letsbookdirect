(function () {
  'use strict';

  // ===== Router =====
  const pages = document.querySelectorAll('.page');
  const navLinks = document.querySelectorAll('[data-page]');

  function showPage(pageId) {
    pages.forEach((p) => p.classList.remove('active'));
    const target = document.getElementById(`page-${pageId}`);
    if (target) {
      target.classList.add('active');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    navLinks.forEach((link) => {
      link.classList.toggle('active', link.dataset.page === pageId);
    });
    // Update URL without reload
    const path = pageId === 'home' ? '/' : `/${pageId}`;
    if (window.location.pathname !== path) {
      history.pushState({ page: pageId }, '', path);
    }
  }

  // Handle navigation clicks
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-page]');
    if (link) {
      e.preventDefault();
      showPage(link.dataset.page);
    }
  });

  // Handle browser back/forward
  window.addEventListener('popstate', (e) => {
    const path = window.location.pathname.replace(/^\//, '') || 'home';
    showPage(path);
  });

  // Initial page from URL
  const initPath = window.location.pathname.replace(/^\//, '') || 'home';
  showPage(initPath);

  // Mobile nav toggle
  const navToggle = document.querySelector('.nav-toggle');
  const navLinksEl = document.querySelector('.nav-links');

  navToggle.addEventListener('click', () => {
    const isOpen = navLinksEl.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', isOpen);
  });

  // Close nav on link click (mobile)
  navLinksEl.addEventListener('click', () => {
    navLinksEl.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  });

  // ===== Tab Switching =====
  const tabs = document.querySelectorAll('.input-tab');
  const panels = document.querySelectorAll('.input-panel');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      panels.forEach((p) => p.classList.remove('active'));

      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  // ===== Image Upload =====
  const uploadArea = document.getElementById('upload-area');
  const fileInput = document.getElementById('property-images');
  const uploadTrigger = document.getElementById('upload-trigger');
  const uploadPreviews = document.getElementById('upload-previews');
  let uploadedFiles = [];

  uploadTrigger.addEventListener('click', () => fileInput.click());

  uploadArea.addEventListener('click', (e) => {
    if (e.target === uploadArea || e.target.closest('.upload-placeholder')) {
      fileInput.click();
    }
  });

  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('drag-over');
  });

  uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('drag-over');
  });

  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('drag-over');
    handleFiles(e.dataTransfer.files);
  });

  fileInput.addEventListener('change', () => {
    handleFiles(fileInput.files);
  });

  function handleFiles(files) {
    const newFiles = Array.from(files).slice(0, 3 - uploadedFiles.length);
    newFiles.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      if (uploadedFiles.length >= 3) return;
      uploadedFiles.push(file);
      renderPreviews();
    });
  }

  function renderPreviews() {
    uploadPreviews.innerHTML = '';
    uploadedFiles.forEach((file, idx) => {
      const div = document.createElement('div');
      div.className = 'upload-preview';

      const img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      img.alt = 'Property photo';

      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-img';
      removeBtn.innerHTML = '&times;';
      removeBtn.type = 'button';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        uploadedFiles.splice(idx, 1);
        renderPreviews();
      });

      div.appendChild(img);
      div.appendChild(removeBtn);
      uploadPreviews.appendChild(div);
    });
  }

  // ===== Loading Progress =====
  const loadingSteps = [
    { text: 'Extracting property details...', pct: 10 },
    { text: 'Searching for direct booking links...', pct: 30 },
    { text: 'Checking property management companies...', pct: 50 },
    { text: 'Running image-based search...', pct: 65 },
    { text: 'Scoring and ranking results...', pct: 80 },
    { text: 'Preparing your results...', pct: 95 },
  ];

  let loadingInterval;

  function startLoading() {
    const section = document.getElementById('loading-section');
    const step = document.getElementById('loading-step');
    const fill = document.getElementById('progress-fill');

    section.classList.remove('hidden');
    document.getElementById('search-section').style.display = 'none';

    let idx = 0;
    step.textContent = loadingSteps[0].text;
    fill.style.width = loadingSteps[0].pct + '%';

    loadingInterval = setInterval(() => {
      idx++;
      if (idx < loadingSteps.length) {
        step.textContent = loadingSteps[idx].text;
        fill.style.width = loadingSteps[idx].pct + '%';
      }
    }, 2500);
  }

  function stopLoading() {
    clearInterval(loadingInterval);
    const fill = document.getElementById('progress-fill');
    fill.style.width = '100%';

    setTimeout(() => {
      document.getElementById('loading-section').classList.add('hidden');
    }, 300);
  }

  // ===== Search =====
  async function performSearch(payload) {
    startLoading();

    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      stopLoading();

      if (!response.ok) {
        showError(data.error || 'Search failed. Please try again.', data.suggestion);
        return;
      }

      renderResults(data);
    } catch (err) {
      stopLoading();
      showError(
        'Unable to connect to the search service. Please check your connection and try again.'
      );
    }
  }

  function showError(message, suggestion) {
    document.getElementById('search-section').style.display = '';
    const searchSection = document.getElementById('search-section');

    // Remove any existing error
    const existing = searchSection.querySelector('.error-message');
    if (existing) existing.remove();

    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.innerHTML = `<strong>${message}</strong>${
      suggestion ? `<p style="margin-top:8px">${suggestion}</p>` : ''
    }`;

    searchSection.querySelector('.container').appendChild(errorDiv);

    // Auto-remove after 10s
    setTimeout(() => errorDiv.remove(), 10000);
  }

  // ===== URL Form =====
  document.getElementById('url-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = document.getElementById('property-url').value.trim();
    if (!url) return;

    // Basic URL validation
    try {
      new URL(url);
    } catch {
      showError(
        'Please enter a valid URL.',
        'It should look like https://www.airbnb.com/rooms/12345678'
      );
      return;
    }

    performSearch({ url });
  });

  // ===== Manual Form =====
  document.getElementById('manual-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const propertyName = document.getElementById('property-name').value.trim();
    const location = document.getElementById('property-location').value.trim();

    if (!propertyName || !location) return;

    // Convert images to data URLs for the API (if any)
    const imagePromises = uploadedFiles.slice(0, 3).map(
      (file) =>
        new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(file);
        })
    );

    const images = await Promise.all(imagePromises);

    performSearch({ propertyName, location, images });
  });

  // ===== Render Results =====
  let currentSearchId = null;

  function renderResults(data) {
    const resultsSection = document.getElementById('results-section');
    const resultsList = document.getElementById('results-list');
    const noResults = document.getElementById('no-results');
    const managementSection = document.getElementById('management-section');
    const managementList = document.getElementById('management-list');

    currentSearchId = data.searchId;

    // Property info
    const prop = data.property;
    document.getElementById('result-property-name').textContent =
      prop.name || 'Property';
    document.getElementById('result-property-location').textContent =
      prop.location || '';

    if (prop.platform) {
      document.getElementById('result-platform-note').textContent =
        `Found on ${prop.platform.charAt(0).toUpperCase() + prop.platform.slice(1)}${prop.hostName ? ` \u2022 Host: ${prop.hostName}` : ''}`;
    }

    if (prop.scrapingError) {
      document.getElementById('result-platform-note').textContent +=
        ' (limited info extracted \u2013 results may be less accurate)';
    }

    // Clear previous
    resultsList.innerHTML = '';
    managementList.innerHTML = '';

    if (data.results.length === 0) {
      noResults.classList.remove('hidden');
      resultsList.style.display = 'none';
      document.querySelector('.savings-banner').classList.add('hidden');
    } else {
      noResults.classList.add('hidden');
      resultsList.style.display = '';
      document.querySelector('.savings-banner').classList.remove('hidden');

      data.results.forEach((result) => {
        const card = createResultCard(result);
        resultsList.appendChild(card);
      });
    }

    // Management companies
    if (data.managementCompanies && data.managementCompanies.length > 0) {
      managementSection.classList.remove('hidden');
      data.managementCompanies.forEach((mc) => {
        const item = document.createElement('div');
        item.className = 'management-item';
        item.innerHTML = `
          <span>${escapeHtml(mc.name)}</span>
          <a href="${escapeHtml(mc.url)}" target="_blank" rel="noopener">Visit Website</a>
        `;
        managementList.appendChild(item);
      });
    } else {
      managementSection.classList.add('hidden');
    }

    resultsSection.classList.remove('hidden');
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Track page view event
    trackEvent('search_complete', {
      results_count: data.results.length,
      property_name: prop.name,
    });
  }

  function createResultCard(result) {
    const card = document.createElement('div');
    card.className = `result-card${result.isManagementCompany ? ' result-pm' : ''}`;

    const confidenceClass =
      result.confidence === 'high'
        ? 'confidence-high'
        : result.confidence === 'medium'
        ? 'confidence-medium'
        : 'confidence-low';

    const confidenceLabel =
      result.confidence === 'high'
        ? 'High Match'
        : result.confidence === 'medium'
        ? 'Likely Match'
        : 'Possible';

    card.innerHTML = `
      <div class="result-header">
        <div class="result-title">${escapeHtml(result.title)}</div>
        <span class="confidence-badge ${confidenceClass}">${confidenceLabel}</span>
      </div>
      <div class="result-domain">${escapeHtml(result.displayLink || result.domain)}</div>
      ${result.snippet ? `<div class="result-snippet">${escapeHtml(result.snippet)}</div>` : ''}
      ${
        result.reasons && result.reasons.length > 0
          ? `<div class="result-reasons">${result.reasons
              .map((r) => `<span class="reason-tag">${escapeHtml(r)}</span>`)
              .join('')}</div>`
          : ''
      }
      <a href="${escapeHtml(result.url)}" target="_blank" rel="noopener" class="result-cta" data-url="${escapeHtml(result.url)}" data-domain="${escapeHtml(result.domain)}" data-confidence="${result.confidence}">
        ${result.isManagementCompany ? 'Visit Management Company' : 'Visit Direct Booking Site'} &rarr;
      </a>
    `;

    // Track clicks
    const cta = card.querySelector('.result-cta');
    cta.addEventListener('click', () => {
      trackClick(result.url, result.domain, result.confidence);
    });

    return card;
  }

  function trackClick(url, domain, confidence) {
    fetch('/api/search/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        searchId: currentSearchId,
        url,
        domain,
        confidence,
      }),
    }).catch(() => {});

    trackEvent('outbound_click', { domain, confidence });
  }

  // ===== Search Again =====
  document.getElementById('search-again-btn').addEventListener('click', () => {
    document.getElementById('results-section').classList.add('hidden');
    document.getElementById('search-section').style.display = '';
    document.getElementById('property-url').value = '';
    document.getElementById('property-name').value = '';
    document.getElementById('property-location').value = '';
    uploadedFiles = [];
    renderPreviews();
    document.getElementById('search-section').scrollIntoView({
      behavior: 'smooth',
    });
  });

  // ===== Email Capture =====
  document.getElementById('email-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const emailInput = document.getElementById('capture-email');
    const email = emailInput.value.trim();
    if (!email) return;

    try {
      await fetch('/api/analytics/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, context: 'no_results_capture' }),
      });
    } catch {
      // silent fail
    }

    emailInput.value = '';
    document.getElementById('email-form').style.display = 'none';
    document.getElementById('email-success').classList.remove('hidden');

    trackEvent('email_capture');
  });

  // ===== Share Buttons =====
  const shareUrl = window.location.origin;
  const shareText =
    'Found this tool that helps you find direct booking links for vacation rentals and save 10-15% on fees!';

  document.getElementById('share-whatsapp').addEventListener('click', () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`,
      '_blank'
    );
    trackEvent('share', { platform: 'whatsapp' });
  });

  document.getElementById('share-facebook').addEventListener('click', () => {
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
      '_blank'
    );
    trackEvent('share', { platform: 'facebook' });
  });

  document.getElementById('share-copy').addEventListener('click', () => {
    navigator.clipboard
      .writeText(shareUrl)
      .then(() => {
        const btn = document.getElementById('share-copy');
        const original = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => (btn.textContent = original), 2000);
      })
      .catch(() => {});
    trackEvent('share', { platform: 'copy' });
  });

  // ===== Analytics Helper =====
  function trackEvent(name, params) {
    if (window.gtag) {
      window.gtag('event', name, params || {});
    }
  }

  // ===== Utilities =====
  function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
})();
