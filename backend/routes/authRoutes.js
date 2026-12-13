const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');

const router = express.Router();

// Generic brute-force guard per IP (per-account lockout below is the main defense).
// Generous limit so normal users never hit it; only scripted flooding does.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this device. Try again in 15 minutes.' }
});

// Account lockout settings
const MAX_FAILED_ATTEMPTS = 10;
const LOCK_MINUTES = 10;

// Register Student
router.post('/register', authLimiter, async (req, res) => {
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

// Login — 10 wrong passwords locks the account for 10 minutes
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: 'Invalid credentials.' });

    // Account currently locked?
    if (user.locked_until && user.locked_until > new Date()) {
      const mins = Math.ceil((user.locked_until - Date.now()) / 60000);
      return res.status(429).json({
        error: `Account locked after ${MAX_FAILED_ATTEMPTS} failed attempts. Try again in ${mins} minute${mins > 1 ? 's' : ''}.`
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      user.failed_login_attempts = (user.failed_login_attempts || 0) + 1;
      if (user.failed_login_attempts >= MAX_FAILED_ATTEMPTS) {
        user.locked_until = new Date(Date.now() + LOCK_MINUTES * 60000);
        user.failed_login_attempts = 0;
        await user.save();
        return res.status(429).json({
          error: `${MAX_FAILED_ATTEMPTS} wrong passwords. Account locked for ${LOCK_MINUTES} minutes.`
        });
      }
      await user.save();
      const left = MAX_FAILED_ATTEMPTS - user.failed_login_attempts;
      return res.status(401).json({ error: `Invalid credentials. ${left} attempt${left > 1 ? 's' : ''} left before lockout.` });
    }

    // Success — clear any previous failures
    if (user.failed_login_attempts || user.locked_until) {
      user.failed_login_attempts = 0;
      user.locked_until = null;
      await user.save();
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({
      token,
      user: {
        id: user._id,
        student_id: user.student_id,
        full_name: user.full_name,
        email: user.email,
        department: user.department,
        role: user.role || 'student'
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
