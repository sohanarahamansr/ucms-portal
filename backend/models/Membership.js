const mongoose = require('mongoose');

const membershipSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  club_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Club', required: true },
  status: {
    type: String,
    enum: ['PENDING', 'APPROVED', 'REJECTED'],
    default: 'PENDING'
  },
  role: {
    type: String,
    enum: ['General Member', 'Executive', 'Volunteer'],
    default: 'General Member'
  },
  joined_date: { type: Date }
});

module.exports = mongoose.model('Membership', membershipSchema);