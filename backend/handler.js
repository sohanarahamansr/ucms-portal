// Vercel entry point (see vercel.json). Loads the real Express app from
// server.js. If server.js throws while loading — wrong Node runtime, missing
// dependency, broken transitive dep — we export a fallback handler that
// returns the real error as JSON instead of Vercel's opaque
// "FUNCTION_INVOCATION_FAILED" page, so the failure is diagnosable from the
// outside without dashboard access.
//
// Once the deployment is healthy, point vercel.json back at server.js and
// delete this file.

const MARKER = 'diag-2026-12-14-1';

let app = null;
let loadError = null;

try {
  app = require('./server.js');
} catch (err) {
  loadError = err;
}

function report(res, stage, err) {
  res.statusCode = 500;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Diag-Marker', MARKER);
  res.end(
    JSON.stringify(
      {
        marker: MARKER,
        stage: stage,
        node: process.version,
        platform: process.platform,
        vercel_env: process.env.VERCEL || null,
        node_env: process.env.NODE_ENV || null,
        // presence only — never expose secret values
        has_mongo_uri: !!process.env.MONGO_URI,
        has_jwt_secret: !!process.env.JWT_SECRET,
        error: err && err.message,
        stack: err && String(err.stack || '').split('\n').slice(0, 12)
      },
      null,
      2
    )
  );
}

if (!app) {
  // Died during require(): report the load failure.
  module.exports = function diagnosticHandler(req, res) {
    report(res, 'load', loadError);
  };
} else {
  // Loaded fine: proxy to Express, but catch synchronous invoke crashes too.
  module.exports = function diagnosticHandler(req, res) {
    res.setHeader('X-Diag-Marker', MARKER);
    try {
      return app(req, res);
    } catch (err) {
      report(res, 'invoke', err);
    }
  };
}
