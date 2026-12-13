const express = require('express');
const User = require('../models/User');
const Membership = require('../models/Membership');
const Notice = require('../models/Notice');
const requireExecutive = require('../utils/requireExecutive');

const router = express.Router();

// List all users (password hashes excluded) — executive only
router.get('/', async (req, res) => {
  try {
    if (!(await requireExecutive(req.query.user_id, res))) return;
    const users = await User.find({}, { password_hash: 0 }).sort({ created_at: -1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Change a user's role (promote/demote) — executive only, can't change own role
router.patch('/:id/role', async (req, res) => {
  try {
    const { user_id, role } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    if (!['student', 'executive'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
    if (req.params.id === user_id) return res.status(400).json({ error: "You can't change your own role." });
    const updated = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    res.json({ id: updated._id, role: updated.role });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Delete a user — executive only, can't delete yourself.
// Cascades: their memberships and posted notices are removed too.
router.delete('/:id', async (req, res) => {
  try {
    const { user_id } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    if (req.params.id === user_id) return res.status(400).json({ error: "You can't delete yourself." });
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    await Membership.deleteMany({ user_id: user._id });
    await Notice.deleteMany({ posted_by: user._id });
    res.json({ message: `Deleted ${user.full_name} (memberships + notices cleaned up).` });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
