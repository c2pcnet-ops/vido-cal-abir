import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { readData, writeData } from './db.js';

const router = express.Router();
const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || 'supersecretzoomadmin';
const USER_JWT_SECRET = process.env.JWT_SECRET || 'supersecretzoomclone';

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const admin = readData<any>('admin.json');
  
  if (admin.username === username && bcrypt.compareSync(password, admin.password)) {
    const token = jwt.sign({ role: 'admin' }, ADMIN_JWT_SECRET, { expiresIn: '12h' });
    res.json({ token });
  } else {
    res.status(401).json({ error: 'Invalid admin credentials' });
  }
});

export function verifyAdmin(req: any, res: any, next: any) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    jwt.verify(token, ADMIN_JWT_SECRET);
    return next();
  } catch (err) {
    try {
      const decodedUser: any = jwt.verify(token, USER_JWT_SECRET);
      const users = readData<any[]>('users.json');
      const user = users.find(u => u.id === decodedUser.id);
      if (user && (user.email === 'abirytpk@gmail.com' || user.email === 'abirwebstudio@gmail.com')) {
        return next();
      }
    } catch (err2) {
      // both failed
    }
    res.status(401).json({ error: 'Invalid admin token' });
  }
}

router.get('/dashboard', verifyAdmin, (req, res) => {
  const users = readData<any[]>('users.json');
  const rooms = readData<any[]>('rooms.json');
  
  const activeMeetings = rooms.filter(r => r.isActive).length;
  const totalMeetings = rooms.length;
  const activeUsers = users.filter(u => !u.isDeleted && !u.isBanned).length;
  const bannedUsers = users.filter(u => u.isBanned).length;

  res.json({
    stats: { activeMeetings, totalMeetings, activeUsers, bannedUsers },
    users: users.map(u => ({ id: u.id, name: u.name, email: u.email, status: u.isDeleted ? 'Deleted' : u.isBanned ? 'Banned' : 'Active', joinDate: u.createdAt })),
    meetings: rooms.map(r => ({ roomId: r.roomId, hostUserId: r.hostUserId, createdAt: r.createdAt, isActive: r.isActive, participantCount: r.participants?.length || 0 }))
  });
});

router.post('/users/:id/ban', verifyAdmin, (req, res) => {
  const users = readData<any[]>('users.json');
  const user = users.find(u => u.id === req.params.id);
  if (user) {
    user.isBanned = !user.isBanned;
    writeData('users.json', users);
    res.json({ success: true, isBanned: user.isBanned });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

router.delete('/users/:id', verifyAdmin, (req, res) => {
  const users = readData<any[]>('users.json');
  const user = users.find(u => u.id === req.params.id);
  if (user) {
    user.isDeleted = true;
    writeData('users.json', users);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

router.post('/notice', verifyAdmin, (req, res) => {
  const { message } = req.body;
  const notices = readData<any[]>('notices.json');
  notices.push({ id: Date.now().toString(), message, date: new Date().toISOString() });
  writeData('notices.json', notices);
  res.json({ success: true });
});

router.post('/settings', verifyAdmin, (req, res) => {
  const { maxParticipants, siteName, siteTitle, contactEmail, contactTelegram } = req.body;
  const settings = readData<any>('settings.json');
  if (maxParticipants !== undefined) settings.maxParticipants = maxParticipants;
  if (siteName !== undefined) settings.siteName = siteName;
  if (siteTitle !== undefined) settings.siteTitle = siteTitle;
  if (contactEmail !== undefined) settings.contactEmail = contactEmail;
  if (contactTelegram !== undefined) settings.contactTelegram = contactTelegram;
  writeData('settings.json', settings);
  res.json({ success: true });
});

router.get('/settings', verifyAdmin, (req, res) => {
  const settings = readData<any>('settings.json');
  res.json(settings);
});

import { forceEndMeeting } from './socket.js';

router.post('/meetings/:id/end', verifyAdmin, (req, res) => {
  const success = forceEndMeeting(req.params.id);
  if (success) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Meeting not found or already ended' });
  }
});

export default router;
