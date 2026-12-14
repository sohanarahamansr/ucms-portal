require('dotenv').config({ quiet: true });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const Club = require('./models/Club');

const authRoutes = require('./routes/authRoutes');
const clubRoutes = require('./routes/clubRoutes');
const eventRoutes = require('./routes/eventRoutes');
const userRoutes = require('./routes/userRoutes');
const requireAuth = require('./utils/requireAuth');

const app = express();
// Render/Vercel sit behind one proxy hop that sets X-Forwarded-For. Without
// this, express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR on every
// auth request and buckets all users under the proxy's IP instead of theirs.
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

// Request log — every API call shows up in the server console
app.use((req, res, next) => {
  res.on('finish', () => {
    console.log(`${new Date().toLocaleTimeString()}  ${req.method} ${req.originalUrl} -> ${res.statusCode}`);
  });
  next();
});

// Register + login are public (rate-limited inside authRoutes).
app.use('/api/auth', authRoutes);
// Everything else under /api requires a valid JWT (see utils/requireAuth.js).
app.use('/api', requireAuth);
app.use('/api/clubs', clubRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/users', userRoutes);

async function seedClubs() {
  const defaultClubs = [
    { club_name: 'Cultural Club', category: 'Arts & Culture', description: 'Promoting music, drama, and cultural events on campus.' },
    { club_name: 'Debate Club', category: 'Public Speaking', description: 'Competitive parliamentary debating and critical thinking.' },
    { club_name: 'Robotics Club', category: 'Engineering', description: 'Hands-on hardware, automation, and robotics competitions.' },
    { club_name: 'Programming Club', category: 'Computing', description: 'Competitive programming, hackathons, and software workshops.' },
    { club_name: 'Spoken English Club', category: 'Language', description: 'Fluency practice, communication skills, and presentation sessions.' }
  ];

  for (const club of defaultClubs) {
    await Club.updateOne({ club_name: club.club_name }, { $setOnInsert: club }, { upsert: true });
  }
}

app.get('/', (req, res) => {
  const up = Math.floor(process.uptime());
  const hrs = Math.floor(up / 3600), mins = Math.floor((up % 3600) / 60), secs = up % 60;
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>UCMS API Server</title>
<style>
  body { font-family: system-ui, sans-serif; background: #0f172a; color: #e2e8f0; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
  .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 32px; max-width: 520px; width: 92%; }
  h1 { margin: 0 0 4px; font-size: 24px; color: #fff; }
  .status { color: #4ade80; font-weight: 600; font-size: 14px; margin-bottom: 16px; }
  .status::before { content: "●"; margin-right: 6px; }
  p { color: #94a3b8; font-size: 14px; line-height: 1.6; }
  ul { list-style: none; padding: 0; margin: 12px 0; }
  li { font-family: ui-monospace, monospace; font-size: 13px; padding: 8px 12px; background: #0f172a; border-radius: 8px; margin-bottom: 6px; color: #93c5fd; }
  li span { color: #64748b; }
  .meta { font-size: 12px; color: #64748b; border-top: 1px solid #334155; padding-top: 12px; margin-top: 16px; }
</style>
</head>
<body>
  <div class="card">
    <h1>UCMS API Server</h1>
    <div class="status">${mongoose.connection.readyState === 1 ? 'Running &amp; connected to MongoDB Atlas' : 'Running — MongoDB not connected yet, retrying in background'}</div>
    <p>The backend is alive. The portal frontend runs separately — open <strong>frontend/</strong> with VS Code Live Server.</p>
    <ul>
      <li>POST <span>/api/auth</span>/register · /login</li>
      <li>GET|POST <span>/api/clubs</span> · PATCH /:id · /apply · /memberships · /notices</li>
      <li>GET|POST <span>/api/events</span> · /:id/rsvp · /:id/attendance · /portfolio/:user_id</li>
      <li>GET <span>/api/users</span> · PATCH /:id/role · DELETE /:id</li>
    </ul>
    <div class="meta">Uptime: ${hrs}h ${mins}m ${secs}s · Node ${process.version} · Every request is logged to the server console.</div>
  </div>
</body>
</html>`);
});

app.get('/favicon.ico', (req, res) => res.status(204).end());

// Health check — 200 only once MongoDB is connected, so Render/uptime
// monitors can tell "port open but DB down" apart from a dead process.
app.get('/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? 'ok' : 'degraded',
    db: dbConnected ? 'connected' : 'disconnected',
    uptime: Math.floor(process.uptime()),
  });
});

const isVercel = !!process.env.VERCEL;

async function connectDB() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is not set — set it in the host dashboard env vars (Render/Vercel) or backend/.env locally.');
    return;
  }
  let attempt = 0;
  while (true) {
    attempt++;
    try {
      // Short selection timeout so a paused/electing Atlas cluster fails
      // fast and we retry, instead of hanging ~30s per attempt.
      await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
      console.log(`Connected to MongoDB Atlas (ucms_db)${attempt > 1 ? ` after ${attempt} attempts` : ''}`);
      try {
        await seedClubs();
        console.log('5 Core Clubs verified/seeded');
      } catch (seedErr) {
        console.error('Club seeding failed (non-fatal):', seedErr.message);
      }
      return;
    } catch (err) {
      console.error(`MongoDB connection attempt ${attempt} failed: ${err.message}`);
      if (isVercel) return;
      console.error('Retrying in 5s... (if this persists: resume the Atlas cluster if paused, and allow 0.0.0.0/0 in Atlas Network Access)');
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

mongoose.connection.on('disconnected', () => console.error('MongoDB disconnected — Mongoose will auto-reconnect'));
mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));

// Bind the port IMMEDIATELY, independent of MongoDB. Previously listen()
// only ran after a successful connect, so any Atlas outage (e.g.
// ReplicaSetNoPrimary from a paused cluster) meant no port was ever bound
// and Render killed the deploy with "No open ports detected".
// On Vercel the platform invokes the exported app directly (see vercel.json).
if (!isVercel) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT} (${process.env.RENDER_EXTERNAL_URL || `LAN: http://192.168.0.44:${PORT}`})`));
}
connectDB();

// Serverless entry: vercel.json routes every request to this file.
module.exports = app;