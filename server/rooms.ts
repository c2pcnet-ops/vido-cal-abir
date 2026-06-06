import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { readData, writeData } from './db.js';
import { verifyUser } from './auth.js';

const router = express.Router();

function generateRoomId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const segment = () => Array.from({length: 3}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${segment()}-${segment()}-${segment()}`;
}

// User meeting history
router.get('/history', verifyUser, (req: any, res: any) => {
  const history = readData<any[]>('meeting_history.json') || [];
  const rooms = readData<any[]>('rooms.json') || [];
  const userHistory = history.filter(h => h.userId === req.userId);
  
  const hostedCount = userHistory.filter(h => h.role === 'host').length;
  const participatedCount = userHistory.filter(h => h.role === 'participant').length;
  
  res.json({
    history: userHistory.map(h => {
      const roomInfo = rooms.find(r => r.roomId === h.roomId);
      return {
        ...h,
        isActive: roomInfo ? roomInfo.isActive : false
      };
    }),
    hostedCount,
    participatedCount,
    totalCount: userHistory.length
  });
});

router.post('/create', verifyUser, (req: any, res: any) => {
  const rooms = readData<any[]>('rooms.json');

  // Check if user is associated with any active meeting (as host or participant)
  const activeMeeting = rooms.find(r => r.isActive && (r.hostUserId === req.userId || (r.participants && r.participants.includes(req.userId))));
  if (activeMeeting) {
    return res.status(400).json({ error: 'You are currently associated with another active meeting. Please leave or end it before starting a new one.' });
  }

  const roomId = generateRoomId();
  
  const newRoom = {
    roomId,
    hostUserId: req.userId,
    createdAt: new Date().toISOString(),
    participants: [],
    isActive: false
  };
  
  rooms.push(newRoom);
  writeData('rooms.json', rooms);
  
  res.json({ roomId });
});

router.get('/:roomId', verifyUser, (req: any, res: any) => {
  const rooms = readData<any[]>('rooms.json');
  const room = rooms.find(r => r.roomId === req.params.roomId);
  
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  
  const isHost = room.hostUserId === req.userId;

  // Check if user is associated with an active meeting elsewhere
  const activeMeetingElsewhere = rooms.find(r => r.roomId !== req.params.roomId && r.isActive && (r.hostUserId === req.userId || (r.participants && r.participants.includes(req.userId))));
  if (activeMeetingElsewhere) {
    return res.status(400).json({ error: 'You are currently participating in another active meeting. Please end or leave that first.' });
  }

  // If the room is not active yet, and the requester is NOT the host, they cannot join.
  if (!room.isActive && !isHost) {
    return res.status(400).json({ error: 'This meeting hasn\'t started yet. Please wait for the host to join.' });
  }

  // Once host joins, activate the meeting
  if (isHost && !room.isActive) {
    room.isActive = true;
  }

  // Add user to participants list if they are not the host
  if (!isHost) {
    if (!room.participants) {
      room.participants = [];
    }
    if (!room.participants.includes(req.userId)) {
      room.participants.push(req.userId);
    }
  }

  writeData('rooms.json', rooms);

  const settings = readData<any>('settings.json');
  if (room.participants.length >= (settings.maxParticipants || 200)) {
    return res.status(400).json({ error: 'Room is full' });
  }

  res.json({ roomId: room.roomId, isHost });
});

export default router;
