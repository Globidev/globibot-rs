//! The marquee of the Movie House: people plan a film (or anything to watch together) for a time,
//! others take a ticket, and whoever has one is called on Discord ten minutes before, and when it
//! starts. Posts go to the general channel (`LLM_LOUNGE_CHANNEL_ID`). With a link, the TV of the
//! cinema plays it then. Otherwise that's up to the host, with what the cinema has.

use std::{sync::Arc, time::Duration};

use globibot_core::{
    rpc,
    serenity::all::{ChannelId, UserId},
    storage::{self, DiscordProfile, StorageValue},
};
use serde::{Deserialize, Serialize};

use crate::{
    karaoke::is_youtube_video,
    museum::{Museum, channel_name},
    nightly_lore::HOUSE_URL,
    unix_now,
};

/// Same on the website, like all of these. Messages have to stay below `MAX_MESSAGE_BYTES`
const MAX_TITLE_CHARS: usize = 60;
const MAX_NOTE_CHARS: usize = 160;
const MAX_NIGHTS: usize = 5;
const MIN_AHEAD_SECS: u64 = 5 * 60;
const MAX_AHEAD_SECS: u64 = 90 * 86_400;
/// How long it's on for, unless its host ends it
const SHOWING_SECS: u64 = 3 * 3600;

const CALL_SECS_BEFORE: u64 = 10 * 60;
/// Nobody is called for what started longer ago, like when the plugin was down
const LATE_SECS: u64 = 15 * 60;
/// About the nights of the same person, a day. More are planned without a word
const MAX_POSTS_EACH: usize = 3;
/// For the pings to fit in a message
const PINGS_PER_POST: usize = 70;
const LOOK_EVERY: Duration = Duration::from_secs(5);

pub const NIGHTS_KEY: &str = "latest";

/// What the TV of the cinema can play by itself
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "site", rename_all = "snake_case")]
pub enum Link {
    Twitch {
        channel: String,
    },
    /// Its id. Also of a live one
    Youtube {
        video: String,
    },
}

impl Link {
    fn is_valid(&self) -> bool {
        match self {
            Self::Twitch { channel } => channel_name(channel).is_some(),
            Self::Youtube { video } => is_youtube_video(video),
        }
    }
}

/// For the cinema, now
#[derive(Debug, Clone)]
pub struct Film {
    pub link: Link,
    pub title: String,
    pub host: DiscordProfile,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Night {
    id: u32,
    host: DiscordProfile,
    title: String,
    /// Or a link. Can be empty
    note: String,
    #[serde(default)]
    link: Option<Link>,
    /// In seconds since 1970, like everything here
    starts_at: u64,
    /// The host has the first one
    tickets: Vec<DiscordProfile>,
    #[serde(default)]
    was_called: bool,
    #[serde(default)]
    was_started: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct MovieNights {
    nights: Vec<Night>,
    last_id: u32,
    /// Who caused the last posts, and when
    #[serde(default)]
    posted: Vec<(UserId, u64)>,
    /// For the general channel, sent by [`run`]
    #[serde(skip)]
    posts: Vec<String>,
    /// For the cinema
    #[serde(skip)]
    films: Vec<Film>,
}

impl StorageValue for MovieNights {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_movie_nights";
}

/// What its host says about it
#[derive(Debug, Clone, Deserialize)]
pub struct Plan {
    title: String,
    note: String,
    /// Older pages have none
    #[serde(default)]
    link: Option<Link>,
    starts_at: u64,
}

impl Plan {
    /// On one line each. `None` when they can't be, or the link isn't one
    fn texts(&self) -> Option<(String, String)> {
        if self.link.as_ref().is_some_and(|link| !link.is_valid()) {
            return None;
        }
        let cleaned = |text: &str, max: usize| {
            let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
            let is_text = text.chars().count() <= max && !text.chars().any(char::is_control);
            is_text.then_some(text)
        };
        let title = cleaned(&self.title, MAX_TITLE_CHARS).filter(|title| !title.is_empty())?;
        Some((title, cleaned(&self.note, MAX_NOTE_CHARS)?))
    }

    fn is_in_time(&self, now: u64) -> bool {
        (now + MIN_AHEAD_SECS..=now + MAX_AHEAD_SECS).contains(&self.starts_at)
    }
}

/// As it is on Discord: no pings, links nor formatting
fn plain(text: &str) -> String {
    let mut plain = String::new();
    for char in text.chars() {
        if char.is_ascii_punctuation() {
            plain.push('\\');
        }
        plain.push(char);
        // Not a mention, whatever comes next
        if char == '@' {
            plain.push('\u{200b}');
        }
    }
    plain
}

impl Night {
    fn is_gone(&self, now: u64) -> bool {
        now >= self.starts_at + SHOWING_SECS
    }

    /// In as many posts as it takes
    fn call(&self, text: &str, without: Option<UserId>) -> Vec<String> {
        let holders = self.tickets.iter().map(|member| member.user_id);
        let holders: Vec<_> = holders.filter(|id| Some(*id) != without).collect();
        let calls = holders.chunks(PINGS_PER_POST).enumerate().map(|(i, ids)| {
            let pings: Vec<_> = ids.iter().map(|id| format!("<@{id}>")).collect();
            let pings = pings.join(" ");
            if i == 0 {
                format!("{text}\n{pings}")
            } else {
                pings
            }
        });
        calls.collect()
    }
}

impl MovieNights {
    /// The next one first
    pub fn all(&self, now: u64) -> Vec<&Night> {
        let mut nights: Vec<_> = self.nights.iter().filter(|it| !it.is_gone(now)).collect();
        nights.sort_by_key(|night| (night.starts_at, night.id));
        nights
    }

    /// Unless there were too many because of them
    fn post(&mut self, by: UserId, posts: Vec<String>, now: u64) {
        self.posted.retain(|(_, at)| at + 86_400 > now);
        let count = self.posted.iter().filter(|(who, _)| *who == by).count();
        if posts.is_empty() || count >= MAX_POSTS_EACH {
            return;
        }
        self.posted.push((by, now));
        self.posts.extend(posts);
    }

    /// Returns whether something changed, like all of these
    pub fn plan(&mut self, host: &DiscordProfile, plan: &Plan, now: u64) -> bool {
        self.nights.retain(|night| !night.is_gone(now));
        let is_waiting = |it: &Night| it.host.user_id == host.user_id && it.starts_at > now;
        let is_full = self.nights.len() >= MAX_NIGHTS || self.nights.iter().any(is_waiting);
        let starts_at = plan.starts_at;
        let Some((title, note)) = plan.texts().filter(|_| !is_full && plan.is_in_time(now)) else {
            return false;
        };
        self.last_id += 1;
        let text = format!(
            "🎬 **{}** is planning a movie night: **{}**, <t:{starts_at}:F> (<t:{starts_at}:R>).\n\
             🎟️ Take your ticket at the marquee of the [Movie House](<{HOUSE_URL}>)",
            plain(&host.username),
            plain(&title)
        );
        self.nights.push(Night {
            id: self.last_id,
            host: host.clone(),
            title,
            note,
            link: plan.link.clone(),
            starts_at,
            tickets: vec![host.clone()],
            // They've just read about it
            was_called: starts_at <= now + CALL_SECS_BEFORE,
            was_started: false,
        });
        self.post(host.user_id, vec![text], now);
        true
    }

    /// Theirs, or any for the admin
    fn owned(&mut self, by: UserId, is_admin: bool, id: u32) -> Option<&mut Night> {
        let night = self.nights.iter_mut().find(|night| night.id == id)?;
        (is_admin || night.host.user_id == by).then_some(night)
    }

    /// Until it starts
    pub fn change(&mut self, by: UserId, is_admin: bool, id: u32, plan: &Plan, now: u64) -> bool {
        let Some(night) = self.owned(by, is_admin, id) else {
            return false;
        };
        // Another title is fine right before it starts
        let has_moved = night.starts_at != plan.starts_at;
        if night.starts_at <= now || (has_moved && !plan.is_in_time(now)) {
            return false;
        }
        let Some((title, note)) = plan.texts() else {
            return false;
        };
        night.title = title;
        night.note = note;
        night.link = plan.link.clone();
        if has_moved {
            let at = plan.starts_at;
            night.starts_at = at;
            night.was_called = at <= now + CALL_SECS_BEFORE;
            let title = plain(&night.title);
            let text = format!("🎬 **{title}** has moved to <t:{at}:F> (<t:{at}:R>)");
            let posts = night.call(&text, Some(by));
            self.post(by, posts, now);
        }
        true
    }

    /// Or its end, once it has started
    pub fn cancel(&mut self, by: UserId, is_admin: bool, id: u32, now: u64) -> bool {
        let Some(night) = self.owned(by, is_admin, id) else {
            return false;
        };
        let posts = if night.starts_at > now {
            let text = format!("🎬 **{}** won't take place", plain(&night.title));
            night.call(&text, Some(by))
        } else {
            Vec::new()
        };
        self.nights.retain(|night| night.id != id);
        self.post(by, posts, now);
        true
    }

    /// The host keeps theirs
    pub fn hold_ticket(&mut self, member: &DiscordProfile, id: u32, is_held: bool) -> bool {
        let Some(night) = self.nights.iter_mut().find(|night| night.id == id) else {
            return false;
        };
        if night.host.user_id == member.user_id {
            return false;
        }
        let before = night.tickets.len();
        let had_one = (night.tickets.iter()).any(|holder| holder.user_id == member.user_id);
        if !is_held {
            night
                .tickets
                .retain(|holder| holder.user_id != member.user_id);
        } else if !had_one {
            night.tickets.push(member.clone());
        }
        night.tickets.len() != before
    }

    /// What to post now, each only once. Also whether there's something to save
    pub fn take_posts(&mut self, now: u64) -> (Vec<String>, bool) {
        let mut posts = std::mem::take(&mut self.posts);
        let mut has_changed = false;
        for night in &mut self.nights {
            let (title, at) = (plain(&night.title), night.starts_at);
            let house = format!("[Movie House](<{HOUSE_URL}>)");
            let text = if !night.was_started && now >= at {
                night.was_called = true;
                night.was_started = true;
                if let Some(link) = night.link.clone().filter(|_| now < at + LATE_SECS) {
                    self.films.push(Film {
                        link,
                        title: night.title.clone(),
                        host: night.host.clone(),
                    });
                }
                (now < at + LATE_SECS).then(|| {
                    format!("🍿 **{title}** is starting now, in the cinema of the {house}!")
                })
            } else if !night.was_called && now + CALL_SECS_BEFORE >= at {
                night.was_called = true;
                Some(format!(
                    "🎟️ **{title}** starts <t:{at}:R> in the {house}. Time to get snacks!"
                ))
            } else {
                continue;
            };
            has_changed = true;
            posts.extend(text.into_iter().flat_map(|text| night.call(&text, None)));
        }
        (posts, has_changed)
    }

    /// What starts now, once [`Self::take_posts`] saw it
    pub fn take_films(&mut self) -> Vec<Film> {
        std::mem::take(&mut self.films)
    }
}

/// Posts what there is to say. Never returns, even with no channel set
pub async fn run(museum: Arc<Museum>, channel_id: Option<ChannelId>, rpc: rpc::ProtocolClient) {
    loop {
        for text in museum.take_movie_posts(unix_now()) {
            let Some(channel_id) = channel_id else {
                continue;
            };
            let sent = rpc
                .send_message(rpc::context::current(), channel_id, text)
                .await;
            if !matches!(sent, Ok(Ok(_))) {
                tracing::error!("Failed to post about a movie night: {sent:?}");
            }
        }
        tokio::time::sleep(LOOK_EVERY).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: u64 = 1_800_000_000;
    const HOUR: u64 = 3600;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member_{id}"),
            avatar_url: None,
        }
    }

    fn plan(title: &str, starts_at: u64) -> Plan {
        Plan {
            title: title.into(),
            note: String::new(),
            link: None,
            starts_at,
        }
    }

    #[test]
    fn links_play_once_at_the_start() {
        let mut nights = MovieNights::default();
        let alice = member(1);
        let channel = |channel: &str| Link::Twitch {
            channel: channel.into(),
        };
        let mut plan = plan("A", NOW + HOUR);
        for link in [
            channel("a/b"),
            Link::Youtube {
                video: "short".into(),
            },
        ] {
            plan.link = Some(link);
            assert!(!nights.plan(&alice, &plan, NOW));
        }
        plan.link = Some(channel("somebody"));
        assert!(nights.plan(&alice, &plan, NOW));
        nights.take_posts(NOW + HOUR - 1);
        assert!(nights.take_films().is_empty());
        let json = serde_json::to_string(&nights).unwrap();
        for (late, count) in [(0, 1), (LATE_SECS, 0)] {
            let mut nights: MovieNights = serde_json::from_str(&json).unwrap();
            nights.take_posts(NOW + HOUR + late);
            assert_eq!(nights.take_films().len(), count);
            nights.take_posts(NOW + HOUR + late + 5);
            assert!(nights.take_films().is_empty());
        }
        // Without one
        plan.link = None;
        assert!(nights.change(alice.user_id, false, 1, &plan, NOW));
        nights.take_posts(NOW + HOUR);
        assert!(nights.take_films().is_empty());
    }

    #[test]
    fn ticket_holders_are_called_twice() {
        let mut nights = MovieNights::default();
        let (alice, bob) = (member(1), member(2));
        assert!(nights.plan(&alice, &plan(" The  Bird ", NOW + HOUR), NOW));
        assert!(nights.hold_ticket(&bob, 1, true) && !nights.hold_ticket(&bob, 1, true));
        assert!(!nights.hold_ticket(&alice, 1, false));
        let (posts, _) = nights.take_posts(NOW);
        assert_eq!(posts.len(), 1);
        assert!(posts[0].contains("**Member\\_1** is planning a movie night: **The Bird**"));
        assert!(!posts[0].contains("<@"));
        assert_eq!(nights.take_posts(NOW + 40 * 60), (vec![], false));

        // Saved in between
        let json = serde_json::to_string(&nights).unwrap();
        let mut nights: MovieNights = serde_json::from_str(&json).unwrap();
        let soon = NOW + HOUR - CALL_SECS_BEFORE;
        let (posts, has_changed) = nights.take_posts(soon);
        assert!(has_changed && posts[0].ends_with("\n<@1> <@2>"));
        assert_eq!(nights.take_posts(soon + 1), (vec![], false));
        let (posts, _) = nights.take_posts(NOW + HOUR);
        assert!(posts[0].contains("starting now") && posts[0].contains("<@2>"));
        assert_eq!(nights.take_posts(NOW + HOUR + 1), (vec![], false));

        assert_eq!(nights.all(NOW + HOUR + SHOWING_SECS - 1).len(), 1);
        assert!(nights.all(NOW + HOUR + SHOWING_SECS).is_empty());
    }

    #[test]
    fn nobody_is_called_long_after() {
        let mut nights = MovieNights::default();
        nights.plan(&member(1), &plan("A", NOW + HOUR), NOW);
        nights.take_posts(NOW);
        let late = NOW + HOUR + LATE_SECS;
        assert_eq!(nights.take_posts(late), (vec![], true));
        assert_eq!(nights.take_posts(late + 5), (vec![], false));
    }

    #[test]
    fn plans_have_limits() {
        let mut nights = MovieNights::default();
        let alice = member(1);
        for (title, at) in [
            ("  ", NOW + HOUR),
            ("Too soon", NOW + 60),
            ("Too late", NOW + MAX_AHEAD_SECS + 1),
            ("Past", 0),
            (&"é".repeat(MAX_TITLE_CHARS + 1), NOW + HOUR),
        ] {
            assert!(!nights.plan(&alice, &plan(title, at), NOW), "{title}");
        }
        // One each, five in all, the next one first
        for id in 1..=MAX_NIGHTS as u64 {
            let at = NOW + (10 - id) * HOUR;
            assert!(nights.plan(&member(id), &plan("A", at), NOW));
            assert!(!nights.plan(&member(id), &plan("B", at), NOW));
        }
        assert!(!nights.plan(&member(9), &plan("C", NOW + HOUR), NOW));
        assert_eq!(nights.all(NOW)[0].id, MAX_NIGHTS as u32);
    }

    #[test]
    fn only_hosts_and_the_admin_change_them() {
        let mut nights = MovieNights::default();
        let (alice, bob) = (member(1), member(2));
        nights.plan(&alice, &plan("A", NOW + HOUR), NOW);
        nights.hold_ticket(&bob, 1, true);
        nights.take_posts(NOW);
        let later = plan("B", NOW + 2 * HOUR);
        assert!(!nights.change(bob.user_id, false, 1, &later, NOW));
        assert!(!nights.change(alice.user_id, false, 1, &plan("B", NOW), NOW));
        assert!(nights.change(alice.user_id, false, 1, &later, NOW));
        let (posts, _) = nights.take_posts(NOW);
        assert!(posts[0].contains("has moved to") && posts[0].ends_with("\n<@2>"));

        // Only its title, a minute before
        let last_minute = NOW + 2 * HOUR - 60;
        nights.take_posts(last_minute);
        let renamed = plan("C", NOW + 2 * HOUR);
        assert!(nights.change(alice.user_id, false, 1, &renamed, last_minute));
        let night = nights.all(NOW)[0];
        assert_eq!(
            (night.title.as_str(), night.starts_at),
            ("C", NOW + 2 * HOUR)
        );
        assert!(nights.take_posts(last_minute).0.is_empty());
        // Nor once it has started
        assert!(!nights.change(alice.user_id, false, 1, &renamed, NOW + 2 * HOUR));

        assert!(!nights.cancel(bob.user_id, false, 1, NOW));
        assert!(nights.cancel(bob.user_id, true, 1, NOW));
        assert!(nights.take_posts(NOW).0[0].ends_with("\n<@1>"));
    }

    #[test]
    fn nobody_floods_the_channel() {
        let mut nights = MovieNights::default();
        let alice = member(1);
        for i in 0..10 {
            assert!(nights.plan(&alice, &plan("@everyone <@5>", NOW + HOUR), NOW));
            assert!(nights.cancel(alice.user_id, false, i + 1, NOW));
        }
        let (posts, _) = nights.take_posts(NOW);
        assert_eq!(posts.len(), MAX_POSTS_EACH);
        assert!(!posts[0].contains("@everyone") && !posts[0].contains("<@5>"));

        let mut full = MovieNights::default();
        full.plan(&alice, &plan(&"_".repeat(MAX_TITLE_CHARS), NOW + HOUR), NOW);
        for id in 0..150 {
            let mut guest = member(u64::MAX - 1 - id);
            guest.username = "a".into();
            full.hold_ticket(&guest, 1, true);
        }
        let (posts, _) = full.take_posts(NOW + HOUR);
        assert!(posts.iter().all(|post| post.chars().count() <= 2000));
        assert_eq!(posts.concat().matches("<@").count(), 151);
    }
}
