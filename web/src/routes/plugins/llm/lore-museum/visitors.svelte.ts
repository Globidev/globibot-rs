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

export type Visitor = {
  id: number;
  member: DiscordMember;
  pose: Pose;
  // Until the scene shows them above their head
  emote: string | null;
  said: string | null;
};

type SentVisitor = Omit<Visitor, 'emote' | 'said'>;

export type ChatMessage = { id: number; member: DiscordMember; text: string; at: number };

type ServerMessage =
  | { type: 'everyone'; your_id: number; visitors: SentVisitor[] }
  | { type: 'entered'; visitor: SentVisitor }
  | { type: 'moved'; id: number; pose: Pose }
  | { type: 'emoted'; id: number; emote: number }
  | { type: 'said'; id: number; text: string }
  | { type: 'left'; id: number }
  | { type: 'lore_changed' };

/** Sent as indexes: add new ones at the end. Keys 1 to 6 */
export const EMOTES = ['👋', '😂', '❤️', '👏', '🤔', '🎉'];

/** Same limit in the llm plugin */
export const MAX_CHAT_CHARS = 200;
const MAX_KEPT_MESSAGES = 50;

const RECONNECT_MS = 3000;

export type VisitorConnection = ReturnType<typeof connectVisitors>;

/** Knows who is in the museum, and makes us a visitor once we `move` */
export function connectVisitors(onlorechange: () => void) {
  // Not reactive: poses change all the time, and the scene reads them with every frame
  const visitors = new Map<number, Visitor>();
  // Everyone once, us included
  let members = $state.raw<DiscordMember[]>([]);
  let messages = $state.raw<ChatMessage[]>([]);
  let nextMessageId = 0;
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
      for (const visitor of message.visitors)
        visitors.set(visitor.id, { ...visitor, emote: null, said: null });
      updateMembers();
    } else if (message.type === 'entered') {
      visitors.set(message.visitor.id, { ...message.visitor, emote: null, said: null });
      updateMembers();
    } else if (message.type === 'left') {
      visitors.delete(message.id);
      updateMembers();
    } else if (message.type === 'lore_changed') {
      onlorechange();
    } else {
      const visitor = visitors.get(message.id);
      if (!visitor) return;
      if (message.type === 'moved') {
        visitor.pose = message.pose;
      } else if (message.type === 'said') {
        visitor.said = message.text;
        const chatMessage = {
          id: nextMessageId++,
          member: visitor.member,
          text: message.text,
          at: Date.now()
        };
        messages = [...messages, chatMessage].slice(-MAX_KEPT_MESSAGES);
      } else visitor.emote = EMOTES[message.emote] ?? null;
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
    /** Ours too, oldest first */
    get messages() {
      return messages;
    },
    others: () => [...visitors.values()].filter(({ id }) => id !== ownId),
    move(pose: Pose) {
      ownPose = pose;
      send({ type: 'move', pose });
    },
    emote: (index: number) => send({ type: 'emote', emote: index }),
    say: (text: string) => send({ type: 'say', text }),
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
