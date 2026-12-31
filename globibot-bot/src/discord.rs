use crate::events::Publisher;

use globibot_core::events::{Event, ReactionChange};
use globibot_core::serenity::all::GatewayIntents;
use globibot_core::serenity::{
    self, Client, async_trait,
    client::Context,
    gateway::ChunkGuildFilter,
    model::{
        application::Interaction,
        channel::{Message, Reaction},
        event::MessageUpdateEvent,
        guild::Guild,
        id::{ChannelId, GuildId, MessageId},
    },
};

struct EventHandler {
    publisher: Publisher,
}

#[async_trait]
impl serenity::client::EventHandler for EventHandler {
    async fn message(&self, _ctx: Context, mut new_message: Message) {
        drop_unreadable(&mut new_message);
        self.publisher.broadcast(Event::MessageCreate {
            message: Box::new(new_message),
        });
    }

    async fn message_update(
        &self,
        ctx: Context,
        _old_if_available: Option<Message>,
        new: Option<Message>,
        event: MessageUpdateEvent,
    ) {
        // Discord also sends updates when embeds load: only edits set the edited timestamp
        if event.edited_timestamp.is_none() {
            return;
        }
        // `new` needs the old message in serenity's message cache, which is off: fetch it
        let mut message = match new {
            Some(message) => message,
            None => match event.channel_id.message(&ctx, event.id).await {
                Ok(message) => message,
                Err(why) => {
                    tracing::warn!("Failed to fetch edited message {}: {why}", event.id);
                    return;
                }
            },
        };
        // Fetched messages have no guild or member: without them it would look like a DM
        message.guild_id = message.guild_id.or(event.guild_id);
        if message.member.is_none() {
            message.member = event.member.flatten();
        }
        drop_unreadable(&mut message);
        self.publisher.broadcast(Event::MessageEdit {
            message: Box::new(message),
        });
    }

    async fn interaction_create(&self, _ctx: Context, interaction: Interaction) {
        let Some(mut command) = interaction.command() else {
            return;
        };
        command
            .data
            .resolved
            .messages
            .values_mut()
            .for_each(drop_unreadable);
        self.publisher.broadcast(Event::InteractionCreate {
            interaction: Box::new(command),
        });
    }

    /// Discord only sends a few members with the guild: ask for all of them, so the cache can
    /// name everyone (mentions in `content_safe` otherwise become "@invalid-user"). Here
    /// rather than in `cache_ready`, which a reconnect doesn't repeat.
    async fn guild_create(&self, ctx: Context, guild: Guild, _is_new: Option<bool>) {
        ctx.shard
            .chunk_guild(guild.id, None, false, ChunkGuildFilter::None, None);
    }

    async fn cache_ready(&self, _ctx: Context, guilds: Vec<GuildId>) {
        tracing::info!("discord cache ready: {} guilds", guilds.len());
    }

    async fn reaction_add(&self, _ctx: Context, reaction: Reaction) {
        let Some(user_id) = reaction.user_id else {
            return;
        };
        self.broadcast_reaction(
            &reaction,
            ReactionChange::Add {
                user_id,
                emoji: reaction.emoji.clone(),
            },
        );
    }

    async fn reaction_remove(&self, _ctx: Context, reaction: Reaction) {
        let Some(user_id) = reaction.user_id else {
            return;
        };
        self.broadcast_reaction(
            &reaction,
            ReactionChange::Remove {
                user_id,
                emoji: reaction.emoji.clone(),
            },
        );
    }

    async fn reaction_remove_all(
        &self,
        _ctx: Context,
        channel_id: ChannelId,
        message_id: MessageId,
    ) {
        self.publisher.broadcast(Event::Reaction {
            channel_id,
            message_id,
            change: ReactionChange::RemoveAll,
        });
    }

    async fn reaction_remove_emoji(&self, _ctx: Context, removed: Reaction) {
        self.broadcast_reaction(
            &removed,
            ReactionChange::RemoveEmoji {
                emoji: removed.emoji.clone(),
            },
        );
    }

    async fn message_delete(
        &self,
        _ctx: Context,
        channel_id: ChannelId,
        message_id: MessageId,
        _gid: Option<GuildId>,
    ) {
        self.publisher.broadcast(Event::MessageDelete {
            channel_id,
            message_id,
        });
    }
}

impl EventHandler {
    fn broadcast_reaction(&self, reaction: &Reaction, change: ReactionChange) {
        self.publisher.broadcast(Event::Reaction {
            channel_id: reaction.channel_id,
            message_id: reaction.message_id,
            change,
        });
    }
}

/// Serenity 0.12.5 writes forwarded messages (`message_snapshots`) and the `waveform` of voice
/// messages in a shape it can't read back, so plugins would fail to decode the whole message.
/// Nothing reads them: drop them.
pub fn drop_unreadable(message: &mut Message) {
    message.message_snapshots.clear();
    // Of voice messages
    for attachment in &mut message.attachments {
        attachment.waveform = None;
    }
    if let Some(replied) = &mut message.referenced_message {
        drop_unreadable(replied);
    }
}

pub async fn client(
    token: &str,
    application_id: u64,
    publisher: Publisher,
) -> serenity::Result<Client> {
    Client::builder(
        token,
        GatewayIntents::default()
            .union(GatewayIntents::MESSAGE_CONTENT | GatewayIntents::GUILD_MEMBERS),
    )
    .event_handler(EventHandler { publisher })
    .application_id(application_id.into())
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// A reply to a forwarded message, as Discord sends it
    fn reply_to_forward() -> Message {
        let message = |id: &str| {
            json!({
                "id": id, "channel_id": "20", "content": "",
                "timestamp": "2026-11-04T19:00:00.000000+00:00", "edited_timestamp": null,
                "tts": false, "mention_everyone": false, "mentions": [], "mention_roles": [],
                "attachments": [], "embeds": [], "pinned": false, "type": 0,
                "author": { "id": "1", "username": "alice", "avatar": null, "discriminator": "0" },
            })
        };
        let mut forward = message("30");
        forward["message_snapshots"] = json!([{ "message": {
            "content": "forwarded", "timestamp": "2026-11-04T18:00:00.000000+00:00",
            "edited_timestamp": null, "mentions": [], "attachments": [], "embeds": [], "type": 0,
        }}]);
        let mut reply = message("31");
        reply["referenced_message"] = forward;
        serde_json::from_value(reply).unwrap()
    }

    fn round_trips(message: &Message) -> bool {
        serde_json::from_value::<Message>(serde_json::to_value(message).unwrap()).is_ok()
    }

    #[test]
    fn plugins_can_decode_voice_messages() {
        let mut message = reply_to_forward();
        drop_unreadable(&mut message);
        let voice = json!({
            "id": "40", "filename": "voice-message.ogg", "size": 100, "url": "", "proxy_url": "",
            "duration_secs": 1.5, "waveform": "AAEC",
        });
        // Also in what's replied to
        let replied = message.referenced_message.as_mut().unwrap();
        replied.attachments = vec![serde_json::from_value(voice.clone()).unwrap()];
        message.attachments = vec![serde_json::from_value(voice).unwrap()];
        assert!(!round_trips(&message));

        drop_unreadable(&mut message);
        assert!(round_trips(&message));
        assert_eq!(message.attachments[0].duration_secs, Some(1.5));
    }

    #[test]
    fn forwards_are_dropped_so_plugins_can_decode_messages() {
        let mut message = reply_to_forward();
        // Fails once serenity writes snapshots the way it reads them: drop_unreadable can then go
        assert!(!round_trips(&message));

        drop_unreadable(&mut message);
        assert!(round_trips(&message));
    }
}
