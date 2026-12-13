const mongoose = require('mongoose');

const clubSchema = new mongoose.Schema({
  club_name: {
    type: String,
    required: true,
    unique: true,
    enum: [
      'Cultural Club',
      'Debate Club',
      'Robotics Club',
      'Programming Club',
      'Spoken English Club'
    ]
  },
  category: { type: String, required: true, maxlength: 20 },
  description: { type: String, required: true, minlength: 10, maxlength: 500 },
  executive_ids: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
});

module.exports = mongoose.model('Club', clubSchema);