//! The events of our Discord server, for their board in the Movie House and the Tickets app of its
//! phone. Only the ones that everyone in the server can see: the bot leaves out the others.

use std::time::Duration;

use globibot_core::{
    rpc::{self, PublicEvent},
    serenity::all::{GuildId, ScheduledEventId, ScheduledEventStatus},
};
use serde::Serialize;

use crate::museum::Museum;

const REFRESH_EVERY: Duration = Duration::from_secs(5 * 60);
/// Everyone gets them when they open the house
const MAX_EVENTS: usize = 12;
const MAX_DESCRIPTION_CHARS: usize = 600;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct DiscordEvent {
    id: ScheduledEventId,
    name: String,
    /// As written on Discord. Can be empty
    description: String,
    /// In seconds since 1970
    starts_at: i64,
    ends_at: Option<i64>,
    /// Someone started it, or Discord did
    is_active: bool,
    /// What its author wrote, or the voice channel
    place: Option<String>,
    picture: Option<String>,
    interested: u64,
    url: String,
}

impl DiscordEvent {
    /// `None` when it's over
    fn new(guild_id: GuildId, PublicEvent { event, channel }: PublicEvent) -> Option<Self> {
        let is_active = match event.status {
            ScheduledEventStatus::Scheduled => false,
            ScheduledEventStatus::Active => true,
            _ => return None,
        };
        let id = event.id;
        let description = event.description.unwrap_or_default();
        Some(Self {
            id,
            name: event.name,
            description: description.chars().take(MAX_DESCRIPTION_CHARS).collect(),
            starts_at: event.start_time.unix_timestamp(),
            ends_at: event.end_time.map(|at| at.unix_timestamp()),
            is_active,
            place: channel
                .map(|name| format!("🔊 {name}"))
                .or(event.metadata.and_then(|metadata| metadata.location)),
            picture: event.image.map(|hash| {
                format!("https://cdn.discordapp.com/guild-events/{id}/{hash}.webp?size=512")
            }),
            interested: event.user_count.unwrap_or(0),
            url: format!("https://discord.com/events/{guild_id}/{id}"),
        })
    }
}

/// The next ones first
fn sorted(guild_id: GuildId, events: Vec<PublicEvent>) -> Vec<DiscordEvent> {
    let mut events: Vec<_> = events
        .into_iter()
        .filter_map(|event| DiscordEvent::new(guild_id, event))
        .collect();
    events.sort_by_key(|event| (event.starts_at, event.id));
    events.truncate(MAX_EVENTS);
    events
}

/// Reads them again and again. What's known stays while Discord doesn't answer
pub async fn keep_fresh(museum: &Museum, rpc: rpc::ProtocolClient, guild_id: GuildId) {
    loop {
        match rpc
            .list_public_events(rpc::context::current(), guild_id)
            .await
        {
            Ok(Ok(events)) => museum.set_events(sorted(guild_id, events)),
            Ok(Err(err)) => tracing::warn!("Failed to list the events of Discord: {err}"),
            Err(err) => tracing::warn!("Failed to ask for the events of Discord: {err}"),
        }
        tokio::time::sleep(REFRESH_EVERY).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn event(id: u64, start: &str, status: u8, more: Value) -> PublicEvent {
        let mut event = json!({
            "id": id.to_string(), "guild_id": "5", "channel_id": null, "creator_id": "7",
            "name": format!("Event {id}"), "description": null, "scheduled_start_time": start,
            "scheduled_end_time": null, "privacy_level": 2, "status": status, "entity_type": 3,
            "entity_id": null, "entity_metadata": null, "user_count": 4, "image": null,
        });
        for (key, value) in more.as_object().unwrap() {
            event[key] = value.clone();
        }
        // Like through the RPC
        let public = json!({ "event": event, "channel": null });
        let public: PublicEvent = serde_json::from_value(public).unwrap();
        serde_json::from_value(serde_json::to_value(public).unwrap()).unwrap()
    }

    #[test]
    fn events_are_the_next_ones_first_without_what_is_over() {
        let hash = "0123456789abcdef0123456789abcdef";
        let place = json!({
            "entity_metadata": { "location": "The park" }, "image": hash,
            "scheduled_end_time": "2027-01-02T20:00:00+00:00",
        });
        let mut voice = event(3, "2027-01-03T18:00:00+00:00", 1, json!({}));
        voice.channel = Some("Lounge".into());
        let events = vec![
            voice,
            event(1, "2027-01-02T18:00:00+00:00", 2, place),
            event(2, "2027-01-01T18:00:00+00:00", 3, json!({})),
        ];
        let events = serde_json::to_value(sorted(GuildId::new(5), events)).unwrap();
        assert_eq!(
            events[0],
            json!({
                "id": "1", "name": "Event 1", "description": "", "starts_at": 1798912800,
                "ends_at": 1798920000, "is_active": true, "place": "The park",
                "picture": format!("https://cdn.discordapp.com/guild-events/1/{hash}.webp?size=512"),
                "interested": 4, "url": "https://discord.com/events/5/1",
            })
        );
        assert_eq!(events[1]["place"], "🔊 Lounge");
        assert_eq!(events.as_array().unwrap().len(), 2);
    }
}
