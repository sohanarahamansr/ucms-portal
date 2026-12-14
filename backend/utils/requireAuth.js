const jwt = require('jsonwebtoken');

// Verifies the JWT on every API request except /api/auth/register and /api/auth/login.
// Accepts the token from `Authorization: Bearer <token>` (normal API calls) or
// `?token=<token>` (browser window.open links like the PDF portfolio download).
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : (req.query.token || null);
  if (!token) return res.status(401).json({ error: 'Authentication required. Please login again.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.auth_user_id = payload.id;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please login again.' });
  }
}

module.exports = requireAuth;
