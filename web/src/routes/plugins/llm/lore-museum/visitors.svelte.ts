/* eslint-disable svelte/prefer-svelte-reactivity -- only `members` is reactive, on purpose */
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

/** Where a visitor is and what they do. Same as `Pose` in the llm plugin */
export type Pose = {
  // Whose room they're in, null in the hall. The position is in the coordinates of either
  place: string | null;
  x: number;
  // Above the floor, while jumping
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  // The door they have open
  door: string | null;
  // At the desk of the room
  is_writing: boolean;
  is_crouching: boolean;
};

export type Visitor = { id: number; member: DiscordMember; pose: Pose; emote: string | null };

type ServerMessage =
  | { type: 'everyone'; your_id: number; visitors: Omit<Visitor, 'emote'>[] }
  | { type: 'entered'; visitor: Omit<Visitor, 'emote'> }
  | { type: 'moved'; id: number; pose: Pose }
  | { type: 'emoted'; id: number; emote: number }
  | { type: 'left'; id: number }
  | { type: 'lore_changed' };

/** Sent as indexes: add new ones at the end. Keys 1 to 6 */
export const EMOTES = ['👋', '😂', '❤️', '👏', '🤔', '🎉'];

const RECONNECT_MS = 3000;

export type VisitorConnection = ReturnType<typeof connectVisitors>;

/** Knows who is in the museum, and makes us a visitor once we `move` */
export function connectVisitors(onlorechange: () => void) {
  // Not reactive: poses change all the time, and the scene reads them with every frame
  const visitors = new Map<number, Visitor>();
  // Everyone once, us included
  let members = $state.raw<DiscordMember[]>([]);
  let ownId: number | null = null;
  let ownPose: Pose | null = null;
  let socket: WebSocket;
  let hasConnected = false;
  let isClosed = false;
  let reconnectTimeout: ReturnType<typeof setTimeout>;

  function connect() {
    const url = new URL('/plugin-api/llm/museum', location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    socket = new WebSocket(url);
    socket.onopen = () => {
      if (ownPose) send({ type: 'move', pose: ownPose });
      // It may have changed while we were away
      if (hasConnected) onlorechange();
      hasConnected = true;
    };
    socket.onmessage = ({ data }) => receive(JSON.parse(data));
    // Also after an error
    socket.onclose = () => {
      visitors.clear();
      updateMembers();
      if (!isClosed) reconnectTimeout = setTimeout(connect, RECONNECT_MS);
    };
  }

  function receive(message: ServerMessage) {
    if (message.type === 'everyone') {
      ownId = message.your_id;
      visitors.clear();
      for (const visitor of message.visitors) visitors.set(visitor.id, { ...visitor, emote: null });
      updateMembers();
    } else if (message.type === 'entered') {
      visitors.set(message.visitor.id, { ...message.visitor, emote: null });
      updateMembers();
    } else if (message.type === 'left') {
      visitors.delete(message.id);
      updateMembers();
    } else if (message.type === 'lore_changed') {
      onlorechange();
    } else {
      const visitor = visitors.get(message.id);
      if (!visitor) return;
      if (message.type === 'moved') visitor.pose = message.pose;
      else visitor.emote = EMOTES[message.emote] ?? null;
    }
  }

  function updateMembers() {
    const byUser = new Map([...visitors.values()].map(({ member }) => [member.user_id, member]));
    members = [...byUser.values()];
  }

  function send(message: object) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  connect();

  return {
    get members() {
      return members;
    },
    others: () => [...visitors.values()].filter(({ id }) => id !== ownId),
    move(pose: Pose) {
      ownPose = pose;
      send({ type: 'move', pose });
    },
    emote: (index: number) => send({ type: 'emote', emote: index }),
    leave() {
      ownPose = null;
      send({ type: 'leave' });
    },
    close() {
      isClosed = true;
      clearTimeout(reconnectTimeout);
      socket.close();
    }
  };
}
