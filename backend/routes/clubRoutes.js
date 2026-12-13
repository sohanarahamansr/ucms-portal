const express = require('express');
const Club = require('../models/Club');
const Membership = require('../models/Membership');
const Notice = require('../models/Notice');

const router = express.Router();

// Get all 5 clubs
router.get('/', async (req, res) => {
  const clubs = await Club.find();
  res.json(clubs);
});

// Apply to a club (FR-OP-04)
router.post('/apply', async (req, res) => {
  try {
    const { user_id, club_id } = req.body;
    const existing = await Membership.findOne({ user_id, club_id });
    if (existing) return res.status(400).json({ error: `Application already ${existing.status}` });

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

// Post a Notice (FR-TAC-02)
router.post('/notices', async (req, res) => {
  try {
    const { club_id, title, content, is_member_only, posted_by } = req.body;
    const notice = await Notice.create({ club_id, title, content, is_member_only, posted_by });
    res.status(201).json(notice);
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