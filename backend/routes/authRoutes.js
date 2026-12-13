const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();

// Register Student
router.post('/register', async (req, res) => {
  try {
    const { student_id, full_name, email, password, department } = req.body;
    const existing = await User.findOne({ $or: [{ email }, { student_id }] });
    if (existing) return res.status(400).json({ error: 'Student ID or Email already registered.' });

    const password_hash = await bcrypt.hash(password, 10);
    const user = await User.create({ student_id, full_name, email, password_hash, department });
    res.status(201).json({ message: 'Registration successful!', user_id: user._id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: 'Invalid credentials.' });

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) return res.status(400).json({ error: 'Invalid credentials.' });

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({
      token,
      user: {
        id: user._id,
        student_id: user.student_id,
        full_name: user.full_name,
        email: user.email,
        department: user.department
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
