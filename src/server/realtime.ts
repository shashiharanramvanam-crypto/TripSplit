import type http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { verifyBearerToken, verifyGuestToken } from './auth.ts';
import { tripRepository } from './repository.ts';
import { evaluateTripAccess } from '../lib/auth/access.ts';

interface SubscribePayload {
  type?: string;
  joinCode?: string;
  authToken?: string | null;
  guestToken?: string | null;
}

/**
 * Room-based WebSocket hub for real-time multi-user sync.
 * Verifies member authorization before allowing subscriptions to private trips.
 */
export class TripRealtimeHub {
  private readonly tripRooms = new Map<string, Set<WebSocket>>();
  private wss: WebSocketServer | null = null;

  broadcastTripUpdate(joinCode: string, routeVersion: number): void {
    const key = joinCode.toUpperCase();
    const sockets = this.tripRooms.get(key);
    if (!sockets) return;
    const msg = JSON.stringify({
      type: 'trip:updated',
      joinCode: key,
      routeVersion,
      timestamp: new Date().toISOString(),
    });
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(msg);
      }
    }
  }

  broadcastPresence(joinCode: string): void {
    const key = joinCode.toUpperCase();
    const sockets = this.tripRooms.get(key);
    if (!sockets) return;
    const msg = JSON.stringify({
      type: 'presence',
      joinCode: key,
      activeConnections: sockets.size,
    });
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(msg);
      }
    }
  }

  private async canSubscribeToRoom(
    joinCode: string,
    authToken?: string | null,
    guestToken?: string | null
  ): Promise<boolean> {
    const bundle = await tripRepository.findByJoinCode(joinCode);
    if (!bundle) return false;
    if (bundle.trip.visibility !== 'private') return true;

    const user = authToken ? await verifyBearerToken(authToken) : null;
    const guestSession = guestToken ? verifyGuestToken(guestToken) : null;
    const decision = evaluateTripAccess(bundle, {
      userId: user?.id ?? null,
      guestSession,
      inviteToken: null,
    });
    return decision.allowed && decision.mode === 'full';
  }

  attach(httpServer: http.Server): WebSocketServer {
    // Attach in noServer mode so non-/ws upgrades never collide with Vite middleware
    const wss = new WebSocketServer({ noServer: true });
    this.wss = wss;

    wss.on('error', (err) => {
      console.warn('WebSocketServer error:', err.message);
    });

    httpServer.on('upgrade', (request, socket, head) => {
      const pathname = (request.url || '').split('?')[0];
      if (pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    });

    wss.on('connection', (ws) => {
      let subscribedRoom: string | null = null;

      ws.on('error', () => {
        // Ignore abrupt client disconnects so they never crash the server process
      });

      ws.on('message', async (raw) => {
        try {
          const parsed = JSON.parse(raw.toString()) as SubscribePayload;
          if (parsed.type !== 'subscribe' || !parsed.joinCode) return;

          const nextRoom = parsed.joinCode.trim().toUpperCase();
          if (!nextRoom) return;

          const allowed = await this.canSubscribeToRoom(
            nextRoom,
            parsed.authToken,
            parsed.guestToken
          );
          if (!allowed) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  code: 'FORBIDDEN',
                  message: 'Not authorized to subscribe to this private trip.',
                })
              );
            }
            return;
          }

          if (subscribedRoom && subscribedRoom !== nextRoom) {
            this.tripRooms.get(subscribedRoom)?.delete(ws);
            this.broadcastPresence(subscribedRoom);
          }

          subscribedRoom = nextRoom;
          if (!this.tripRooms.has(nextRoom)) {
            this.tripRooms.set(nextRoom, new Set());
          }
          this.tripRooms.get(nextRoom)!.add(ws);

          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'subscribed', joinCode: nextRoom }));
          }
          this.broadcastPresence(nextRoom);
        } catch {
          // Ignore malformed client frames
        }
      });

      ws.on('close', () => {
        if (!subscribedRoom) return;
        const set = this.tripRooms.get(subscribedRoom);
        if (!set) return;
        set.delete(ws);
        if (set.size === 0) {
          this.tripRooms.delete(subscribedRoom);
        } else {
          this.broadcastPresence(subscribedRoom);
        }
      });
    });

    return wss;
  }

  close(): void {
    this.wss?.close();
    this.tripRooms.clear();
  }
}
