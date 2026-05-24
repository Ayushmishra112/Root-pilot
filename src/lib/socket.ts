"use client";

import { io } from 'socket.io-client';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';

/**
 * Shared Socket.IO client instance for real-time telemetry and SRE incident alerts.
 * Configured with autoConnect: false to prevent evaluation side-effects during server-side pre-renders.
 */
export const socket = io(BACKEND_URL, {
  autoConnect: false,
  transports: ['websocket'],
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});

