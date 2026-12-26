//! Who is in the lore museum of the website, so that visitors see each other. Everyone on the lore
//! book page is connected, for the count on its banner: they become visitors by sending a pose.
//!
//! Poses are passed around as they are: the browsers know the museum's layout, not the plugin.

use std::{
    collections::BTreeMap,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant},
};

use axum::{
    Extension,
    extract::{
        State,
        ws::{Message, Utf8Bytes, WebSocket, WebSocketUpgrade},
    },
    response::Response,
};
use globibot_core::{serenity::all::UserId, storage::DiscordProfile};
use itertools::Itertools;
use parking_lot::Mutex;
use tokio::sync::broadcast::{self, error::RecvError};

/// Messages a connection can be late by before it gets everyone's pose again instead
const MAX_LATE_MESSAGES: usize = 256;
/// Cloudflare and nginx close connections that stay silent for a minute or more
const PING_EVERY: Duration = Duration::from_secs(25);
/// Two missed pings: they lost their connection without closing it
const GONE_AFTER: Duration = Duration::from_secs(60);
const SEND_TIMEOUT: Duration = Duration::from_secs(10);
/// The website sends 10 poses a second
const MAX_MESSAGES_PER_SECOND: u32 = 40;
const MAX_MESSAGE_BYTES: usize = 1024;
/// Same limit on the website
const MAX_CHAT_CHARS: usize = 200;
/// Faster than anyone types
const MIN_BETWEEN_CHATS: Duration = Duration::from_millis(300);

#[derive(Debug)]
pub struct Museum {
    /// By connection: someone can visit in two tabs
    visitors: Mutex<BTreeMap<u64, Visitor>>,
    next_id: AtomicU64,
    /// Sent to while `visitors` is locked, for changes to arrive in order
    messages: broadcast::Sender<Utf8Bytes>,
}

#[derive(Debug, Clone, serde::Serialize)]
struct Visitor {
    id: u64,
    member: DiscordProfile,
    pose: Pose,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
struct Pose {
    /// Whose room they are in, `None` in the hall. The position is relative to it
    place: Option<UserId>,
    x: f32,
    /// Above the floor, while jumping
    #[serde(default)]
    y: f32,
    z: f32,
    yaw: f32,
    pitch: f32,
    /// The door they have open
    door: Option<UserId>,
    /// At the desk of the room
    is_writing: bool,
    #[serde(default)]
    is_crouching: bool,
}

#[derive(Debug, serde::Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum FromVisitor {
    /// The first one enters the museum
    Move {
        pose: Pose,
    },
    /// An index in the website's list
    Emote {
        emote: u8,
    },
    /// To everyone in the museum. Not kept: whoever comes later doesn't see it
    Say {
        text: String,
    },
    Leave,
}

#[derive(Debug, serde::Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ToVisitor<'a> {
    /// First, and again after being late. Replaces everything before it
    Everyone {
        your_id: u64,
        visitors: Vec<&'a Visitor>,
    },
    Entered {
        visitor: &'a Visitor,
    },
    Moved {
        id: u64,
        pose: &'a Pose,
    },
    Emoted {
        id: u64,
        emote: u8,
    },
    Said {
        id: u64,
        text: &'a str,
    },
    Left {
        id: u64,
    },
    /// The lore book is worth loading again
    LoreChanged,
}

impl ToVisitor<'_> {
    fn to_json(&self) -> Utf8Bytes {
        serde_json::to_string(self)
            .expect("museum messages are valid JSON")
            .into()
    }
}

impl Default for Museum {
    fn default() -> Self {
        Self {
            visitors: Mutex::default(),
            next_id: AtomicU64::new(1),
            messages: broadcast::Sender::new(MAX_LATE_MESSAGES),
        }
    }
}

impl Museum {
    pub fn lore_changed(&self) {
        self.send(ToVisitor::LoreChanged);
    }

    fn send(&self, message: ToVisitor) {
        // Fails when nobody is connected
        self.messages.send(message.to_json()).ok();
    }

    /// What `id` has to know, and everything that happens after it
    fn join(&self, id: u64) -> (Utf8Bytes, broadcast::Receiver<Utf8Bytes>) {
        let visitors = self.visitors.lock();
        let everyone = ToVisitor::Everyone {
            your_id: id,
            visitors: visitors.values().collect(),
        };
        (everyone.to_json(), self.messages.subscribe())
    }

    fn receive(&self, id: u64, member: &DiscordProfile, message: FromVisitor) {
        let mut visitors = self.visitors.lock();
        match message {
            FromVisitor::Move { pose } => match visitors.get_mut(&id) {
                Some(visitor) => {
                    visitor.pose = pose;
                    self.send(ToVisitor::Moved {
                        id,
                        pose: &visitor.pose,
                    });
                }
                None => {
                    let member = member.clone();
                    let visitor = Visitor { id, member, pose };
                    self.send(ToVisitor::Entered { visitor: &visitor });
                    visitors.insert(id, visitor);
                }
            },
            FromVisitor::Emote { emote } => {
                if visitors.contains_key(&id) {
                    self.send(ToVisitor::Emoted { id, emote });
                }
            }
            FromVisitor::Say { text } => {
                // One line, whatever was sent
                let text = text.split_whitespace().join(" ");
                let is_sendable = !text.is_empty() && text.chars().count() <= MAX_CHAT_CHARS;
                if is_sendable && visitors.contains_key(&id) {
                    self.send(ToVisitor::Said { id, text: &text });
                }
            }
            FromVisitor::Leave => {
                if visitors.remove(&id).is_some() {
                    self.send(ToVisitor::Left { id });
                }
            }
        }
    }

    async fn stay_connected(&self, mut socket: WebSocket, member: DiscordProfile) {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        if let Err(why) = self.exchange(id, &member, &mut socket).await {
            tracing::debug!("Museum connection of {} closed: {why}", member.username);
        }
        self.receive(id, &member, FromVisitor::Leave);
    }

    /// Until the connection closes, or has to be closed
    async fn exchange(
        &self,
        id: u64,
        member: &DiscordProfile,
        socket: &mut WebSocket,
    ) -> anyhow::Result<()> {
        let (everyone, mut messages) = self.join(id);
        send(socket, Message::Text(everyone)).await?;

        let mut ping = tokio::time::interval(PING_EVERY);
        let mut last_seen = Instant::now();
        let mut second = Instant::now();
        let mut messages_this_second = 0;
        let mut last_chat: Option<Instant> = None;
        loop {
            tokio::select! {
                received = socket.recv() => {
                    let Some(received) = received else { return Ok(()) };
                    last_seen = Instant::now();
                    if second.elapsed() >= Duration::from_secs(1) {
                        second = Instant::now();
                        messages_this_second = 0;
                    }
                    messages_this_second += 1;
                    // Twice as many: a slow network delivers the last second's all at once
                    anyhow::ensure!(
                        messages_this_second <= 2 * MAX_MESSAGES_PER_SECOND,
                        "too many messages"
                    );
                    match received? {
                        Message::Text(text) => {
                            let message = serde_json::from_str(&text)?;
                            if matches!(message, FromVisitor::Say { .. }) {
                                if last_chat.is_some_and(|at| at.elapsed() < MIN_BETWEEN_CHATS) {
                                    continue;
                                }
                                last_chat = Some(Instant::now());
                            }
                            self.receive(id, member, message);
                        }
                        Message::Close(_) => return Ok(()),
                        // Pings are answered by axum
                        _ => {}
                    }
                }
                message = messages.recv() => match message {
                    Ok(message) => send(socket, Message::Text(message)).await?,
                    Err(RecvError::Lagged(_)) => {
                        let (everyone, new_messages) = self.join(id);
                        messages = new_messages;
                        send(socket, Message::Text(everyone)).await?;
                        // It could be one of the missed messages
                        send(socket, Message::Text(ToVisitor::LoreChanged.to_json())).await?;
                    }
                    Err(RecvError::Closed) => return Ok(()),
                },
                _ = ping.tick() => {
                    anyhow::ensure!(last_seen.elapsed() < GONE_AFTER, "no answer to pings");
                    send(socket, Message::Ping(Default::default())).await?;
                }
            }
        }
    }
}

async fn send(socket: &mut WebSocket, message: Message) -> anyhow::Result<()> {
    Ok(tokio::time::timeout(SEND_TIMEOUT, socket.send(message)).await??)
}

/// Other websites can't connect as our users: browsers leave the `SameSite=Lax` session cookie out
pub async fn web_connect(
    State(museum): State<Arc<Museum>>,
    Extension(member): Extension<DiscordProfile>,
    upgrade: WebSocketUpgrade,
) -> Response {
    upgrade
        .max_message_size(MAX_MESSAGE_BYTES)
        .on_upgrade(async move |socket| museum.stay_connected(socket, member).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn member() -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(7),
            username: "Alice".to_string(),
            avatar_url: None,
        }
    }

    fn message(json: Value) -> FromVisitor {
        serde_json::from_value(json).unwrap()
    }

    fn pose(x: f32) -> Value {
        json!({ "place": "42", "x": x, "y": 0.5, "z": -2.5, "yaw": 0.0, "pitch": 0.0, "door": null, "is_writing": false, "is_crouching": true })
    }

    fn parse(json: &Utf8Bytes) -> Value {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn visitors_enter_move_and_leave() {
        let museum = Museum::default();
        let (everyone, mut messages) = museum.join(1);
        assert_eq!(parse(&everyone)["visitors"], json!([]));
        let mut next = || messages.try_recv().ok().map(|json| parse(&json));

        // Only connected: not a visitor yet
        museum.receive(
            2,
            &member(),
            message(json!({ "type": "emote", "emote": 1 })),
        );
        museum.receive(2, &member(), message(json!({ "type": "leave" })));
        assert_eq!(next(), None);

        museum.receive(
            2,
            &member(),
            message(json!({ "type": "move", "pose": pose(1.0) })),
        );
        let entered = next().unwrap();
        assert_eq!(entered["type"], "entered");
        assert_eq!(entered["visitor"]["member"]["username"], "Alice");
        assert_eq!(entered["visitor"]["pose"], pose(1.0));

        museum.receive(
            2,
            &member(),
            message(json!({ "type": "move", "pose": pose(1.5) })),
        );
        assert_eq!(
            next().unwrap(),
            json!({ "type": "moved", "id": 2, "pose": pose(1.5) })
        );
        museum.receive(
            2,
            &member(),
            message(json!({ "type": "emote", "emote": 1 })),
        );
        assert_eq!(
            next().unwrap(),
            json!({ "type": "emoted", "id": 2, "emote": 1 })
        );

        let mut say = |text: &str| {
            museum.receive(
                2,
                &member(),
                message(json!({ "type": "say", "text": text })),
            );
            next()
        };
        assert_eq!(
            say(" hi\n there ").unwrap(),
            json!({ "type": "said", "id": 2, "text": "hi there" })
        );
        assert_eq!(say(" \n"), None);
        assert_eq!(say(&"é".repeat(MAX_CHAT_CHARS + 1)), None);
        assert!(say(&"é".repeat(MAX_CHAT_CHARS)).is_some());

        // Whoever comes later sees them where they are now
        let everyone = parse(&museum.join(3).0);
        assert_eq!(everyone["your_id"], 3);
        assert_eq!(everyone["visitors"][0]["pose"], pose(1.5));

        museum.receive(2, &member(), message(json!({ "type": "leave" })));
        assert_eq!(next().unwrap(), json!({ "type": "left", "id": 2 }));
        assert_eq!(parse(&museum.join(4).0)["visitors"], json!([]));
    }
}
