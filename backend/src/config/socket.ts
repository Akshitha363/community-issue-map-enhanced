import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt';
import { registerSocketEmitter } from '../services/notification.service';

export function createSocketServer(httpServer: http.Server, allowedOrigins: string[]): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true
    }
  });

  io.use((socket, next) => {
    try {
      const token =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;
      if (!token) {
        return next(new Error('Unauthorized'));
      }
      const decoded = verifyAccessToken(token);
      socket.data.userId = decoded.sub;
      socket.data.role = decoded.role;
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string | undefined;
    if (userId) {
      socket.join(`user:${userId}`);
    }
  });

  registerSocketEmitter((userId, event, payload) => {
    io.to(`user:${userId}`).emit(event, payload);
  });

  return io;
}
