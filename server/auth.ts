import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { readData, writeData } from './db.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretzoomclone';

router.post('/signup', (req, res) => {
  const { name, email, password } = req.body;
  
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Invalid input. Password must be at least 6 characters.' });
  }

  const users = readData<any[]>('users.json');
  if (users.find(u => u.email === email)) {
    return res.status(400).json({ error: 'Email already exists.' });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);
  const newUser = {
    id: uuidv4(),
    name,
    email,
    password: hashedPassword,
    createdAt: new Date().toISOString(),
    isBanned: false,
    isDeleted: false
  };

  users.push(newUser);
  writeData('users.json', users);

  res.json({ success: true });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  const users = readData<any[]>('users.json');
  
  const user = users.find(u => u.email === email);
  if (!user || user.isDeleted || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid credentials or deleted account.' });
  }

  if (user.isBanned) {
    return res.status(403).json({ error: 'Account is banned.' });
  }

  const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '24h' });
  const tokens = readData<Record<string, string>>('tokens.json');
  tokens[token] = user.id;
  writeData('tokens.json', tokens);

  const notices = readData<any[]>('notices.json');

  res.json({ token, user: { id: user.id, name: user.name, email: user.email }, notices });
});

router.post('/google-login', (req, res) => {
  const { uid, email, name, photoURL } = req.body;
  if (!uid || !email) {
    return res.status(400).json({ error: 'Invalid Google login data' });
  }

  const users = readData<any[]>('users.json');
  let user = users.find(u => u.email === email);

  if (!user) {
    // Create new user if they don't exist
    user = {
      id: uid, // Use Firebase UID as the user ID here
      name: name || 'Google User',
      email,
      photoURL,
      password: '', // No password for Google users
      createdAt: new Date().toISOString(),
      isBanned: false,
      isDeleted: false
    };
    users.push(user);
    writeData('users.json', users);
  } else {
    // Update existing user's photo or name if needed, or just proceed
    if (!user.photoURL) {
      user.photoURL = photoURL;
      writeData('users.json', users);
    }
  }

  if (user.isBanned) return res.status(403).json({ error: 'Account is banned.' });
  if (user.isDeleted) return res.status(401).json({ error: 'Account deleted.' });

  const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '24h' });
  const tokens = readData<Record<string, string>>('tokens.json');
  tokens[token] = user.id;
  writeData('tokens.json', tokens);

  const notices = readData<any[]>('notices.json');

  res.json({ token, user: { id: user.id, name: user.name, email: user.email, photoURL: user.photoURL }, notices });
});

export function verifyUser(req: any, res: any, next: any) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const decoded: any = jwt.verify(token, JWT_SECRET);
    const users = readData<any[]>('users.json');
    const user = users.find(u => u.id === decoded.id);
    if (!user || user.isDeleted || user.isBanned) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    req.userId = user.id;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
}

router.get('/me', verifyUser, (req: any, res: any) => {
  const users = readData<any[]>('users.json');
  const user = users.find(u => u.id === req.userId);
  if (user) {
    const notices = readData<any[]>('notices.json');
    res.json({ user: { id: user.id, name: user.name, email: user.email, photoURL: user.photoURL }, notices });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

router.post('/update-password', verifyUser, (req: any, res: any) => {
  const { currentPassword, newPassword } = req.body;
  const users = readData<any[]>('users.json');
  const userIndex = users.findIndex(u => u.id === req.userId);
  
  if (userIndex === -1 || !bcrypt.compareSync(currentPassword, users[userIndex].password)) {
    return res.status(400).json({ error: 'Invalid current password' });
  }
  
  users[userIndex].password = bcrypt.hashSync(newPassword, 10);
  writeData('users.json', users);
  res.json({ success: true });
});

router.post('/delete-account', verifyUser, (req: any, res: any) => {
  const users = readData<any[]>('users.json');
  const userIndex = users.findIndex(u => u.id === req.userId);
  
  if (userIndex > -1) {
    users[userIndex].isDeleted = true;
    writeData('users.json', users);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

export default router;
