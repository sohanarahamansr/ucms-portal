const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  club_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Club', required: true },
  title: { type: String, required: true, minlength: 5, maxlength: 120 },
  date_time: { type: Date, required: true },
  venue: { type: String, required: true, minlength: 5, maxlength: 100 },
  capacity: { type: Number, min: 1, max: 500, required: true },
  registration_records: [
    {
      user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      registered_at: { type: Date, default: Date.now },
      attended_status: { type: Boolean, default: false },
      role: { type: String, default: 'Attendee' }
    }
  ]
});

module.exports = mongoose.model('Event', eventSchema);