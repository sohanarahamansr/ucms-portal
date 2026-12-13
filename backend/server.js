require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const Club = require('./models/Club');

const authRoutes = require('./routes/authRoutes');
const clubRoutes = require('./routes/clubRoutes');
const eventRoutes = require('./routes/eventRoutes');
const userRoutes = require('./routes/userRoutes');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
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
  res.json({ message: 'UCMS Backend API is running!' });
});

mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('Connected to MongoDB Atlas (ucms_db)');
    await seedClubs();
    console.log('5 Core Clubs verified/seeded');
    const PORT = process.env.PORT || 5000;
   app.listen(PORT, '0.0.0.0', () => console.log(`Server running on http://192.168.0.44:${PORT}`));
  })
  .catch((err) => console.error('MongoDB connection error:', err));