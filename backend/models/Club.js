const mongoose = require('mongoose');

const clubSchema = new mongoose.Schema({
  club_name: { type: String, required: true, unique: true, maxlength: 60 },
  category: { type: String, required: true, maxlength: 20 },
  description: { type: String, required: true, minlength: 10, maxlength: 500 },
  // Departments this club is open to; empty array = open to all departments
  departments: { type: [{ type: String, maxlength: 20 }], default: [] },
  executive_ids: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
});

module.exports = mongoose.model('Club', clubSchema);