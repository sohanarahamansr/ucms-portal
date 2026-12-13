const express = require('express');
const PDFDocument = require('pdfkit');
const Event = require('../models/Event');
const User = require('../models/User');
const Membership = require('../models/Membership');
const requireExecutive = require('../utils/requireExecutive');

const router = express.Router();

// Get all events
router.get('/', async (req, res) => {
  const events = await Event.find().populate('club_id', 'club_name').sort({ date_time: 1 });
  res.json(events);
});

// Create an Event (FR-TAC-03) — executive only
router.post('/', async (req, res) => {
  try {
    const { club_id, title, date_time, venue, capacity, user_id } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    const event = await Event.create({ club_id, title, date_time, venue, capacity });
    res.status(201).json(event);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Student Event RSVP (FR-OP-05)
router.post('/:id/rsvp', async (req, res) => {
  try {
    const { user_id } = req.body;
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (event.registration_records.length >= event.capacity) {
      return res.status(400).json({ error: 'Event is at full capacity.' });
    }
    const already = event.registration_records.find((r) => r.user_id.toString() === user_id);
    if (already) return res.status(400).json({ error: 'Already registered for this event.' });

    event.registration_records.push({ user_id, attended_status: false, role: 'Attendee' });
    await event.save();
    res.json({ message: 'RSVP confirmed!' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Executive Marks Attendance (FR-TAC-04) — executive only
router.patch('/:id/attendance', async (req, res) => {
  try {
    const { user_id, attended_status, role } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    const event = await Event.findById(req.params.id);
    const record = event.registration_records.find((r) => r.user_id.toString() === user_id);
    if (!record) return res.status(404).json({ error: 'Registration record not found.' });

    record.attended_status = attended_status;
    if (role) record.role = role;
    await event.save();
    res.json({ message: 'Attendance updated!', event });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Generate Co-Curricular Performance PDF Portfolio (FR-STRAT-01)
router.get('/portfolio/:user_id', async (req, res) => {
  try {
    const user = await User.findById(req.params.user_id);
    if (!user) return res.status(404).json({ error: 'Student not found.' });

    const memberships = await Membership.find({ user_id: user._id, status: 'APPROVED' }).populate('club_id', 'club_name');
    const events = await Event.find({
      registration_records: { $elemMatch: { user_id: user._id, attended_status: true } }
    }).populate('club_id', 'club_name');

    const doc = new PDFDocument();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=UCMS_Portfolio_${user.student_id}.pdf`);
    doc.pipe(res);

    doc.fontSize(20).text('University Clubs Management System (UCMS)', { align: 'center' });
    doc.fontSize(14).text('Verified Co-Curricular Performance Portfolio', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Student Name: ${user.full_name}`);
    doc.text(`Student ID: ${user.student_id}`);
    doc.text(`Department: ${user.department}`);
    doc.moveDown();

    doc.fontSize(14).text('Active Club Memberships:', { underline: true });
    if (memberships.length === 0) doc.fontSize(11).text('- No approved club memberships yet.');
    memberships.forEach((m) => {
      doc.fontSize(11).text(`• ${m.club_id.club_name} (${m.role})`);
    });
    doc.moveDown();

    doc.fontSize(14).text(`Verified Event Participations (${events.length}):`, { underline: true });
    if (events.length === 0) doc.fontSize(11).text('- No attended events logged yet.');
    events.forEach((ev) => {
      const rec = ev.registration_records.find((r) => r.user_id.toString() === user._id.toString());
      doc.fontSize(11).text(`• ${ev.title} [${ev.club_id.club_name}] - Role: ${rec ? rec.role : 'Attendee'}`);
    });

    doc.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;