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

// Executive Marks Attendance (FR-TAC-04) — executive only.
// Marks the exec's own record by default, or any registrant's when
// target_user_id is sent (the executive attendance panel does this).
router.patch('/:id/attendance', async (req, res) => {
  try {
    const { user_id, target_user_id, attended_status, role } = req.body;
    if (!(await requireExecutive(user_id, res))) return;
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    const target = target_user_id || user_id;
    const record = event.registration_records.find((r) => r.user_id.toString() === target);
    if (!record) return res.status(404).json({ error: 'Registration record not found.' });

    record.attended_status = attended_status;
    if (role) record.role = role;
    await event.save();
    res.json({ message: 'Attendance updated!', event });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Registrant list for the executive attendance panel — executive only
router.get('/:id/registrants', async (req, res) => {
  try {
    if (!(await requireExecutive(req.query.user_id, res))) return;
    const event = await Event.findById(req.params.id)
      .populate('registration_records.user_id', 'full_name student_id department');
    if (!event) return res.status(404).json({ error: 'Event not found' });
    res.json(event.registration_records.map((r) => ({
      user_id: r.user_id && r.user_id._id ? r.user_id._id.toString() : String(r.user_id),
      full_name: r.user_id && r.user_id.full_name ? r.user_id.full_name : 'Unknown',
      student_id: r.user_id && r.user_id.student_id ? r.user_id.student_id : '-',
      department: r.user_id && r.user_id.department ? r.user_id.department : '-',
      attended_status: !!r.attended_status,
      role: r.role
    })));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Attendance overview — executive only (club-wise, member-wise, monthly tracker)
router.get('/attendance/overview', async (req, res) => {
  try {
    if (!(await requireExecutive(req.query.user_id, res))) return;
    const events = await Event.find()
      .populate('club_id', 'club_name')
      .populate('registration_records.user_id', 'full_name student_id department');

    const clubs = new Map();
    const members = new Map();
    const months = new Map();
    let totalRegistered = 0;
    let totalAttended = 0;

    for (const ev of events) {
      const clubName = ev.club_id ? ev.club_id.club_name : 'Unknown Club';
      const ym = ev.date_time.toISOString().slice(0, 7);
      const club = clubs.get(clubName) || { club_name: clubName, registered: 0, attended: 0 };
      const mon = months.get(ym) || { month: ym, registered: 0, attended: 0 };

      for (const r of ev.registration_records) {
        totalRegistered++;
        const didAttend = !!r.attended_status;
        if (didAttend) totalAttended++;
        club.registered++;
        mon.registered++;
        if (didAttend) { club.attended++; mon.attended++; }

        const u = r.user_id;
        const key = u && u._id ? u._id.toString() : String(r.user_id);
        const m = members.get(key) || {
          user_id: key,
          full_name: u && u.full_name ? u.full_name : 'Unknown',
          student_id: u && u.student_id ? u.student_id : '-',
          department: u && u.department ? u.department : '-',
          registered: 0,
          attended: 0
        };
        m.registered++;
        if (didAttend) m.attended++;
        members.set(key, m);
      }
      clubs.set(clubName, club);
      months.set(ym, mon);
    }

    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    res.json({
      totals: {
        events: events.length,
        registered: totalRegistered,
        attended: totalAttended,
        rate: pct(totalAttended, totalRegistered),
        members: members.size
      },
      clubs: [...clubs.values()].map(c => ({ ...c, rate: pct(c.attended, c.registered) })),
      members: [...members.values()]
        .map(m => ({ ...m, rate: pct(m.attended, m.registered) }))
        .sort((a, b) => b.rate - a.rate || b.registered - a.registered),
      timeline: [...months.values()].sort((a, b) => a.month.localeCompare(b.month))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// One student's own attendance record
router.get('/attendance/mine/:user_id', async (req, res) => {
  try {
    const userId = req.params.user_id;
    const events = await Event.find({ 'registration_records.user_id': userId })
      .populate('club_id', 'club_name')
      .sort({ date_time: -1 });

    const clubs = new Map();
    const history = [];
    let registered = 0;
    let attended = 0;

    for (const ev of events) {
      const rec = ev.registration_records.find(r => r.user_id.toString() === userId);
      if (!rec) continue;
      registered++;
      const didAttend = !!rec.attended_status;
      if (didAttend) attended++;
      const clubName = ev.club_id ? ev.club_id.club_name : 'Unknown Club';
      const c = clubs.get(clubName) || { club_name: clubName, registered: 0, attended: 0 };
      c.registered++;
      if (didAttend) c.attended++;
      clubs.set(clubName, c);
      history.push({
        event_id: ev._id,
        title: ev.title,
        club_name: clubName,
        date_time: ev.date_time,
        venue: ev.venue,
        attended: didAttend,
        role: rec.role
      });
    }

    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    res.json({
      totals: {
        registered,
        attended,
        missed: registered - attended,
        rate: pct(attended, registered)
      },
      clubs: [...clubs.values()].map(c => ({ ...c, rate: pct(c.attended, c.registered) })),
      history
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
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