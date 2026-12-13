const express = require('express');
const Club = require('../models/Club');
const Membership = require('../models/Membership');
const Notice = require('../models/Notice');
const User = require('../models/User');
const requireExecutive = require('../utils/requireExecutive');

const router = express.Router();

// Clean a departments array: trim, drop empties, dedupe, cap at 20
function sanitizeDepartments(departments) {
  if (!Array.isArray(departments)) return [];
  return [...new Set(departments.map(d => String(d).trim()).filter(Boolean))].slice(0, 20);
}

// Get all 5 clubs
router.get('/', async (req, res) => {
  const clubs = await Club.find();
  res.json(clubs);
});

// Create a club — executive only
router.post('/', async (req, res) => {
  try {
    const { user_id, club_name, category, description, departments } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    const club = await Club.create({ club_name, category, description, departments: sanitizeDepartments(departments) });
    res.status(201).json(club);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Update club details — executive only
router.patch('/:id', async (req, res) => {
  try {
    const { user_id, club_name, category, description, departments } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    const update = {};
    if (club_name !== undefined) update.club_name = club_name;
    if (category !== undefined) update.category = category;
    if (description !== undefined) update.description = description;
    if (departments !== undefined) update.departments = sanitizeDepartments(departments);
    const updated = await Club.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ error: 'Club not found.' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Apply to a club (FR-OP-04) — students can only join clubs open to their department
router.post('/apply', async (req, res) => {
  try {
    const { user_id, club_id } = req.body;
    const existing = await Membership.findOne({ user_id, club_id });
    if (existing) return res.status(400).json({ error: `Application already ${existing.status}` });

    const [club, user] = await Promise.all([Club.findById(club_id), User.findById(user_id)]);
    if (!club) return res.status(404).json({ error: 'Club not found.' });
    if (!user) return res.status(404).json({ error: 'User not found.' });

    // Department restriction: empty departments = open to everyone
    if (club.departments && club.departments.length > 0) {
      const allowed = club.departments.map(d => String(d).toUpperCase());
      if (!allowed.includes(String(user.department || '').toUpperCase())) {
        return res.status(403).json({ error: `This club is only open to: ${club.departments.join(', ')}.` });
      }
    }

    const membership = await Membership.create({ user_id, club_id });
    res.status(201).json({ message: 'Application submitted (PENDING).', membership });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get memberships (all for executive review, or filtered by user_id)
router.get('/memberships', async (req, res) => {
  const filter = req.query.user_id ? { user_id: req.query.user_id } : {};
  const list = await Membership.find(filter).populate('user_id', 'full_name student_id department').populate('club_id', 'club_name');
  res.json(list);
});

// Approve or Reject application (FR-TAC-01)
router.patch('/memberships/:id', async (req, res) => {
  try {
    const { status, role } = req.body; // status: 'APPROVED' or 'REJECTED'
    const update = { status };
    if (status === 'APPROVED') {
      update.joined_date = new Date();
      if (role) update.role = role;
    }
    const updated = await Membership.findByIdAndUpdate(req.params.id, update, { new: true });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Post a Notice (FR-TAC-02) — executive only
router.post('/notices', async (req, res) => {
  try {
    const { club_id, title, content, is_member_only, posted_by } = req.body;
    if (!(await requireExecutive(posted_by, res))) return;
    const notice = await Notice.create({ club_id, title, content, is_member_only, posted_by });
    res.status(201).json(notice);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Update a Notice — executive only
router.patch('/notices/:id', async (req, res) => {
  try {
    const { user_id, title, content, is_member_only } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    const update = {};
    if (title !== undefined) update.title = title;
    if (content !== undefined) update.content = content;
    if (is_member_only !== undefined) update.is_member_only = is_member_only;
    const updated = await Notice.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ error: 'Notice not found.' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Delete a Notice — executive only
router.delete('/notices/:id', async (req, res) => {
  try {
    const { user_id } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    const deleted = await Notice.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Notice not found.' });
    res.json({ message: 'Notice deleted.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get Notices (Public + Member-only for approved clubs)
router.get('/notices', async (req, res) => {
  const { user_id } = req.query;
  let approvedClubIds = [];
  if (user_id) {
    const approved = await Membership.find({ user_id, status: 'APPROVED' });
    approvedClubIds = approved.map((m) => m.club_id);
  }
  const notices = await Notice.find({
    $or: [{ is_member_only: false }, { club_id: { $in: approvedClubIds } }]
  })
    .populate('club_id', 'club_name')
    .sort({ created_at: -1 });
  res.json(notices);
});

module.exports = router;