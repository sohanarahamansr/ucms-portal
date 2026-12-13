const mongoose = require('mongoose');

const noticeSchema = new mongoose.Schema({
  club_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Club', required: true },
  title: { type: String, required: true, minlength: 5, maxlength: 100 },
  content: { type: String, required: true, minlength: 10, maxlength: 2000 },
  is_member_only: { type: Boolean, default: true },
  posted_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Notice', noticeSchema);