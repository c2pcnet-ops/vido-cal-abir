import { Server as SocketIOServer } from 'socket.io';
import { readData, writeData } from './db.js';

let io: SocketIOServer;

export function setupSocket(httpServer: any) {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  io.on('connection', (socket) => {
    console.log('User connected socket:', socket.id);

    // When a user tries to join a room
    socket.on('join-request', ({ roomId, userId, name }) => {
      const rooms = readData<any[]>('rooms.json');
      const room = rooms.find(r => r.roomId === roomId);
      
      if (!room || !room.isActive) {
        socket.emit('join-error', 'Room is invalid or inactive.');
        return;
      }

      if (room.hostUserId === userId) {
        // Host joins directly
        joinRoom(socket, roomId, userId, name, true);
      } else {
        // Notify host
        const hostSocketId = getHostSocketId(roomId);
        if (hostSocketId) {
          io.to(hostSocketId).emit('participant-join-request', { socketId: socket.id, name, userId });
        } else {
          socket.emit('join-error', 'Host is not in the room yet.');
        }
      }
    });

    socket.on('admit-participant', ({ socketId, admit }) => {
      if (admit) {
        io.to(socketId).emit('admitted', { admitted: true });
      } else {
        io.to(socketId).emit('admitted', { admitted: false });
      }
    });

    socket.on('join-room', ({ roomId, userId, name }) => {
      const rooms = readData<any[]>('rooms.json');
      const room = rooms.find(r => r.roomId === roomId);
      if (!room || !room.isActive) return;
      
      joinRoom(socket, roomId, userId, name, room.hostUserId === userId);
    });

    // WebRTC Signaling
    socket.on('signal', (data) => {
      io.to(data.to).emit('signal', {
        from: socket.id,
        signal: data.signal,
        name: data.name,
        isHost: data.isHost
      });
    });

    // Meeting Controls
    socket.on('toggle-mute', ({ roomId, isMuted }) => {
      socket.to(roomId).emit('participant-muted', { socketId: socket.id, isMuted });
    });

    socket.on('toggle-video', ({ roomId, isVideoOff }) => {
      socket.to(roomId).emit('participant-video', { socketId: socket.id, isVideoOff });
    });

    socket.on('raise-hand', ({ roomId, isRaised }) => {
      socket.to(roomId).emit('participant-hand-raised', { socketId: socket.id, isRaised });
    });

    socket.on('set-filter', ({ roomId, filter }) => {
      socket.to(roomId).emit('participant-filter', { socketId: socket.id, filter });
    });

    socket.on('send-reaction', ({ roomId, emoji }) => {
      io.to(roomId).emit('reaction', { socketId: socket.id, emoji });
    });

    socket.on('chat-message', ({ roomId, text, senderName }) => {
      io.to(roomId).emit('chat-message', {
        senderId: socket.id,
        senderName,
        text,
        timestamp: new Date().toISOString()
      });
    });

    socket.on('end-meeting', ({ roomId }) => {
      const rooms = readData<any[]>('rooms.json');
      const room = rooms.find(r => r.roomId === roomId);
      if (room) {
        room.isActive = false;
        writeData('rooms.json', rooms);
        io.to(roomId).emit('meeting-ended');
        io.in(roomId).socketsLeave(roomId);
      }
    });

    socket.on('disconnecting', () => {
      const rooms = Array.from(socket.rooms).filter(r => r !== socket.id);
      rooms.forEach(roomId => {
        socket.to(roomId).emit('participant-left', socket.id);
        
        const roomsData = readData<any[]>('rooms.json');
        const room = roomsData.find(r => r.roomId === roomId);
        if (room) {
          if (socket.data.isHost) {
            room.isActive = false;
            room.participants = [];
            writeData('rooms.json', roomsData);
            io.to(roomId).emit('meeting-ended');
          } else {
            if (room.participants && socket.data.userId) {
              room.participants = room.participants.filter((uid: string) => uid !== socket.data.userId);
              writeData('rooms.json', roomsData);
            }
          }
        }
      });
    });

    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
    });
  });
}

function joinRoom(socket: any, roomId: string, userId: string, name: string, isHost: boolean) {
  socket.join(roomId);
  socket.data.userId = userId;
  socket.data.name = name;
  socket.data.isHost = isHost;

  try {
    const history = readData<any[]>('meeting_history.json') || [];
    const alreadyConnected = history.some(h => h.roomId === roomId && h.userId === userId);
    if (!alreadyConnected) {
      history.push({
        id: Math.random().toString(36).substring(2),
        roomId,
        userId,
        userName: name,
        role: isHost ? 'host' : 'participant',
        joinedAt: new Date().toISOString()
      });
      writeData('meeting_history.json', history);
    }
  } catch (error) {
    console.error('Failed to write history in joinRoom:', error);
  }

  // Inform others
  socket.to(roomId).emit('user-joined', {
    socketId: socket.id,
    userId,
    name,
    isHost
  });
}

function getHostSocketId(roomId: string): string | null {
  if (!io) return null;
  const clients = io.sockets.adapter.rooms.get(roomId);
  if (!clients) return null;
  
  for (const clientId of clients) {
    const clientSocket = io.sockets.sockets.get(clientId);
    if (clientSocket && clientSocket.data.isHost) {
      return clientId;
    }
  }
  return null;
}

export function forceEndMeeting(roomId: string) {
  if (!io) return false;
  const rooms = readData<any[]>('rooms.json');
  const room = rooms.find(r => r.roomId === roomId);
  if (room) {
    room.isActive = false;
    writeData('rooms.json', rooms);
    io.to(roomId).emit('meeting-ended');
    io.in(roomId).socketsLeave(roomId);
    return true;
  }
  return false;
}
