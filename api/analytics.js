const express = require('express');
const router = express.Router();
const { getDb } = require('./db');

// Email capture
router.post('/email', (req, res) => {
  const { email, context } = req.body;

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email required' });
  }

  try {
    const db = getDb();
    const stmt = db.prepare(
      'INSERT INTO email_captures (email, context) VALUES (?, ?)'
    );
    stmt.run(email, context || null);
    res.json({ success: true });
  } catch (err) {
    console.error('Email capture error:', err);
    res.status(500).json({ error: 'Failed to save email' });
  }
});

module.exports = router;
