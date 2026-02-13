require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { initDb } = require('./api/db');
const searchRouter = require('./api/search');
const analyticsRouter = require('./api/analytics');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize database
initDb();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 searches per window
  message: { error: 'Too many searches, please try again in a few minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// API routes
app.use('/api/search', searchLimiter, searchRouter);
app.use('/api/analytics', analyticsRouter);

// Provide GA config to frontend
app.get('/api/config', (req, res) => {
  res.json({
    gaId: process.env.GA_MEASUREMENT_ID || null,
  });
});

// SPA routing - serve index.html for all non-API, non-static routes
app.get('*', (req, res) => {
  const indexPath = path.join(__dirname, 'public', 'index.html');
  const gaId = process.env.GA_MEASUREMENT_ID;

  if (gaId) {
    // Inject GA script tag into HTML
    const fs = require('fs');
    let html = fs.readFileSync(indexPath, 'utf8');
    const gaScript = `<script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>
    <script>gtag('config', '${gaId}');</script>`;
    html = html.replace('</head>', `${gaScript}\n</head>`);
    res.type('html').send(html);
  } else {
    res.sendFile(indexPath);
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

module.exports = app;
