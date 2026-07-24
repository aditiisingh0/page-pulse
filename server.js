const path = require('path');
const express = require('express');
const { auditUrl, AuditError } = require('./lib/audit');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/audit', async (req, res) => {
  const { url } = req.body || {};

  try {
    const report = await auditUrl(url);
    res.status(200).json({ ok: true, report });
  } catch (err) {
    if (err instanceof AuditError) {
      return res.status(err.status).json({ ok: false, code: err.code, error: err.message });
    }
    // Unexpected/unhandled error - never crash the process.
    console.error('Unexpected /api/audit error:', err);
    return res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', error: 'Something went wrong on our end.' });
  }
});

// Fallback: never let an unhandled rejection or exception take the process down.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

app.listen(PORT, () => {
  console.log(`Page Pulse listening on port ${PORT}`);
});

module.exports = app;
