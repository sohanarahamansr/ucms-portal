const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  student_id: { type: String, required: true, unique: true, minlength: 8, maxlength: 12 },
  full_name: { type: String, required: true, minlength: 3, maxlength: 60 },
  email: { type: String, required: true, unique: true, minlength: 6, maxlength: 50 },
  password_hash: { type: String, required: true },
  department: { type: String, required: true, minlength: 3, maxlength: 20 },
  role: { type: String, enum: ['student', 'executive'], default: 'student' },
  failed_login_attempts: { type: Number, default: 0 },
  locked_until: { type: Date, default: null },
  created_at: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', userSchema);