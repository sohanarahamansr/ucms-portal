const User = require('../models/User');

// No auth middleware in this app — the acting user id comes from the request,
// so verify their role server-side before any write.
async function requireExecutive(userId, res) {
  if (!userId) { res.status(400).json({ error: 'user_id required.' }); return false; }
  const user = await User.findById(userId);
  if (!user) { res.status(404).json({ error: 'User not found.' }); return false; }
  if (user.role !== 'executive') { res.status(403).json({ error: 'Executive access required.' }); return false; }
  return true;
}

module.exports = requireExecutive;
