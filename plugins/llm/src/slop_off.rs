//! The Slop-Off of January 2, 2027, live in the Movie House: what its players post in
//! `LLM_SLOP_SUBMISSIONS_CHANNEL_ID` is on a board, a few seconds later. Everyone throws things at
//! the games and votes for one, and the admin announces what every game must have, and the winner.
//!
//! Messages are read as they come, not with Discord's search, which only knows them later. It's only
//! for what was posted while we were down.
// ponytail: only for that day, delete it afterwards with the board of the website

use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use axum::{
    Extension, Json,
    extract::{Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Redirect, Response},
};
use globibot_core::{
    rpc::{self, MessageSearch},
    serenity::all::{AttachmentId, ChannelId, GuildId, Message, MessageId, UserId},
    storage::{self, DiscordProfile, RedisStorage, StorageValue},
};
use itertools::Itertools;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use tokio::{sync::Notify, time::Instant};

use crate::{
    LlmPlugin, images,
    museum::without_spoilers,
    optional_env,
    starboard::{search_patiently, without_links},
    unix_now,
};

pub const SLOP_OFF_KEY: &str = "latest";

/// Votes, in seconds since 1970. Same on the website
const VOTES_FROM: u64 = 1_798_928_100;
const VOTES_UNTIL: u64 = 1_798_931_700;

/// Midnight in Paris. Same on the website
pub const STARTS_AT: u64 = 1_798_844_400;
/// By then everything is over. Bets are given back when nobody was named
pub const ENDS_AT: u64 = 1_798_952_400;

/// In chips, for all the bets of someone. Same on the website
const MAX_BETS: u32 = 500;
/// After the winner is named, which can be a mistake: chips that are spent can't be taken back
const PAY_AFTER: u64 = 60;
const PAY_EVERY: Duration = Duration::from_secs(1);

/// Until then the wheel is under a drape when nobody says otherwise, and only its admins get what's on
/// it: 3 minutes before each of `RULES`. Same on the website
const WHEEL_SHOWN_AT: [u64; RULES] = [1_798_912_620, 1_798_920_720];

/// What can be thrown at a game: a flame, or a tomato. Same on the website
const THROWS: usize = 2;
const THROW_EVERY: Duration = Duration::from_millis(250);

/// What the admin announces that every game must have: the key element, and the curveball. Same on
/// the website
const RULES: usize = 2;
const MAX_RULE_CHARS: usize = 80;

const KEY_ELEMENT: usize = 0;
const CURVEBALL: usize = 1;
/// Same on the website, like the next two
const SPIN_MS: u64 = 9000;
const MAX_WHEEL_OPTIONS: usize = 16;
const MAX_OPTION_CHARS: usize = 48;
/// For everyone to have seen it stop
const ANNOUNCE_AFTER: Duration = Duration::from_millis(SPIN_MS + 1200);
const FIRST_KEY_ELEMENTS: [&str; 10] = [
    "A duck",
    "A very small door",
    "A haunted toaster",
    "Someone called Kevin",
    "A sandwich",
    "The moon",
    "An elevator",
    "A suspicious hat",
    "A phone that keeps ringing",
    "A cat who knows something",
];
const FIRST_CURVEBALLS: [&str; 10] = [
    "Everything is upside down",
    "The final boss is a duck",
    "It only has one button",
    "You were the villain all along",
    "Someone can be romanced",
    "All sounds are made with your mouth",
    "The floor is lava",
    "The narrator hates you",
    "It ends with a musical number",
    "A pigeon runs the shop",
];

const MAX_TEXT_CHARS: usize = 300;
const MAX_LINKS: usize = 3;
/// On the board. The full ones are for up close
const SMALL_SIDE: u32 = 640;
/// Discord needs a bit of time for the first picture of a video
const STILL_TRIES: usize = 4;
const STILL_EVERY: Duration = Duration::from_secs(2);
const SAVE_AFTER: Duration = Duration::from_secs(2);
const POSTS_PER_PAGE: u8 = 25;
const MAX_PAGES: u32 = 12;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Media {
    id: AttachmentId,
    is_video: bool,
    url: String,
    proxy_url: String,
    width: u32,
    height: u32,
}

/// A message with something to see, or to play
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Post {
    id: MessageId,
    at: u64,
    text: String,
    links: Vec<String>,
    media: Vec<Media>,
    /// Any other one, like a game in a zip
    has_file: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Entry {
    member: DiscordProfile,
    /// The oldest first
    posts: Vec<Post>,
    thrown: [u32; THROWS],
    /// Posted there without being a player
    is_hidden: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Winner {
    user_id: UserId,
    at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Rule {
    text: String,
    at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Spin {
    /// In the options
    index: usize,
    /// In milliseconds
    at: u64,
}

/// Of what one of `RULES` can be
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Wheel {
    options: Vec<String>,
    /// The latest one
    spin: Option<Spin>,
}

impl Default for Wheel {
    fn default() -> Self {
        Self {
            options: FIRST_CURVEBALLS.map(String::from).to_vec(),
            spin: None,
        }
    }
}

/// It starts with others on it
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(transparent)]
struct KeyWheel(Wheel);

impl Default for KeyWheel {
    fn default() -> Self {
        Self(Wheel {
            options: FIRST_KEY_ELEMENTS.map(String::from).to_vec(),
            spin: None,
        })
    }
}

/// In chips, on who wins. All of them share one pot
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Bet {
    by: UserId,
    entry: UserId,
    chips: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Bets {
    /// At most one of each for each game
    list: Vec<Bet>,
    /// What everyone got, once it's paid
    paid: Option<Vec<(UserId, u32)>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Saved {
    /// In the order they first posted
    entries: Vec<Entry>,
    /// Who voted, and for whom
    votes: Vec<(UserId, UserId)>,
    winner: Option<Winner>,
    /// `None` until they're announced
    #[serde(default)]
    rules: [Option<Rule>; RULES],
    /// Of the curveball
    #[serde(default)]
    wheel: Wheel,
    #[serde(default)]
    key_wheel: KeyWheel,
    /// Which one people see, by index in `RULES`. There's room for one in the cinema
    #[serde(default)]
    on_wheel: usize,
    /// What its admin wants. `None` for it to come off by itself, see `WHEEL_SHOWN_AT`
    #[serde(default)]
    drape: Option<bool>,
    #[serde(default)]
    bets: Bets,
}

impl StorageValue for Saved {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_slop_off";
}

#[derive(Debug)]
pub struct SlopOff {
    channel_id: Option<ChannelId>,
    /// Next to the one of the plugin
    admin_id: Option<UserId>,
    saved: Mutex<Saved>,
    threw_at: Mutex<HashMap<UserId, Instant>>,
    changed: Notify,
}

#[derive(Debug, Serialize)]
struct MediaView {
    id: AttachmentId,
    is_video: bool,
    width: u32,
    height: u32,
}

#[derive(Debug, Serialize)]
struct PostView<'a> {
    id: MessageId,
    at: u64,
    text: &'a str,
    links: &'a [String],
    media: Vec<MediaView>,
    has_file: bool,
    /// To the message
    link: String,
}

#[derive(Debug, Serialize)]
struct EntryView<'a> {
    member: &'a DiscordProfile,
    posts: Vec<PostView<'a>>,
    thrown: [u32; THROWS],
    is_hidden: bool,
    /// `None` as long as they're a secret
    votes: Option<usize>,
    /// In chips, of everyone
    bets: u32,
    own_bet: u32,
}

#[derive(Debug, Serialize)]
struct SpinView {
    index: usize,
    at: u64,
    /// Clocks differ, so how long ago that was, in milliseconds
    age: u64,
}

#[derive(Debug, Serialize)]
struct WheelView<'a> {
    /// By index in `RULES`
    kind: usize,
    is_covered: bool,
    drape: Option<bool>,
    options: &'a [String],
    spin: Option<SpinView>,
    /// What's on each of them, only for its admins
    lists: Option<[&'a [String]; RULES]>,
}

#[derive(Debug, Serialize)]
struct View<'a> {
    entries: Vec<EntryView<'a>>,
    votes: usize,
    own_vote: Option<UserId>,
    winner: Option<&'a Winner>,
    rules: &'a [Option<Rule>; RULES],
    wheel: WheelView<'a>,
    /// What our bets gave us, once they're paid
    own_won: Option<u32>,
    is_admin: bool,
}

fn now_ms() -> u64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH);
    since.map_or(0, |since| {
        u64::try_from(since.as_millis()).unwrap_or(u64::MAX)
    })
}

/// Without the brackets and the like around them
fn links_in(text: &str) -> Vec<String> {
    let starts = text.match_indices("http").map(|(at, _)| &text[at..]);
    let links = starts.filter_map(|rest| {
        let is_end = |c: char| c.is_whitespace() || "<>()[]\"|`".contains(c);
        let link = rest.split(is_end).next()?.trim_end_matches(['.', ',', '!']);
        let url = reqwest::Url::parse(link).ok()?;
        let host = url.host_str()?;
        // Reactions, and other messages
        let is_other = ["tenor.com", "giphy.com", "discord.com", "discordapp.com"]
            .iter()
            .any(|other| host == *other || host.ends_with(&format!(".{other}")));
        (["http", "https"].contains(&url.scheme()) && !is_other).then(|| url.to_string())
    });
    links.unique().take(MAX_LINKS).collect()
}

/// `None` when there's nothing to see or to play
fn read(message: &Message) -> Option<Post> {
    if message.author.bot {
        return None;
    }
    let content = without_spoilers(&message.content);
    let is_shown = |name: &str| !images::is_spoiler(name);
    let files = message
        .attachments
        .iter()
        .filter(|it| is_shown(&it.filename));
    let (media, others): (Vec<_>, Vec<_>) = files.partition_map(|file| {
        let kind = file.content_type.as_deref().unwrap_or_default();
        let is_video = kind.starts_with("video/");
        match file.dimensions() {
            Some((width, height)) if is_video || kind.starts_with("image/") => {
                itertools::Either::Left(Media {
                    id: file.id,
                    is_video,
                    url: file.url.clone(),
                    proxy_url: file.proxy_url.clone(),
                    width,
                    height,
                })
            }
            _ => itertools::Either::Right(()),
        }
    });
    let links = links_in(&content);
    let has_file = !others.is_empty();
    let is_post = !media.is_empty() || !links.is_empty() || has_file;
    is_post.then(|| Post {
        id: message.id,
        at: message.timestamp.unix_timestamp().unsigned_abs(),
        text: without_links(&content)
            .chars()
            .take(MAX_TEXT_CHARS)
            .collect(),
        links,
        media,
        has_file,
    })
}

impl Wheel {
    fn is_spinning(&self, now_ms: u64) -> bool {
        let spin = self.spin.as_ref();
        spin.is_some_and(|spin| now_ms.saturating_sub(spin.at) < SPIN_MS)
    }

    fn add(&mut self, text: &str, now_ms: u64) -> bool {
        let text = text.split_whitespace().join(" ");
        let is_fine = (1..=MAX_OPTION_CHARS).contains(&text.chars().count())
            && self.options.len() < MAX_WHEEL_OPTIONS
            && !self.options.contains(&text);
        if !is_fine || self.is_spinning(now_ms) {
            return false;
        }
        self.options.push(text);
        true
    }

    /// By its text: someone else may have removed another one
    fn remove(&mut self, text: &str, now_ms: u64) -> bool {
        let found = self.options.iter().position(|option| option == text);
        let Some(removed) = found.filter(|_| !self.is_spinning(now_ms)) else {
            return false;
        };
        self.options.remove(removed);
        // It stays where it stopped
        self.spin = self.spin.take().filter(|spin| spin.index != removed);
        if let Some(spin) = &mut self.spin
            && spin.index > removed
        {
            spin.index -= 1;
        }
        true
    }

    /// What it stops on, which is only announced then
    fn spin(&mut self, now_ms: u64) -> Option<String> {
        if self.options.len() < 2 || self.is_spinning(now_ms) {
            return None;
        }
        let index = rand::random_range(0..self.options.len());
        self.spin = Some(Spin { index, at: now_ms });
        Some(self.options[index].clone())
    }
}

impl Bets {
    fn sum(&self, is_counted: impl Fn(&Bet) -> bool) -> u32 {
        let bets = self.list.iter().filter(|bet| is_counted(bet));
        bets.map(|bet| bet.chips).sum()
    }

    /// Everyone who bet on the winner gets their share of the pot. When nobody did, all of them get
    /// theirs back
    fn shares(&self, winner: UserId) -> Vec<(UserId, u32)> {
        let pot = u64::from(self.sum(|_| true));
        let on_winner = u64::from(self.sum(|bet| bet.entry == winner));
        let shares = self.list.iter().filter_map(|bet| {
            if on_winner == 0 {
                return Some((bet.by, bet.chips));
            }
            let share = u64::from(bet.chips) * pot / on_winner;
            (bet.entry == winner).then(|| (bet.by, u32::try_from(share).unwrap_or(u32::MAX)))
        });
        shares.collect()
    }
}

impl Saved {
    fn wheel(&self, kind: usize) -> &Wheel {
        if kind == KEY_ELEMENT {
            &self.key_wheel.0
        } else {
            &self.wheel
        }
    }

    /// `None` for the one people see
    fn wheel_mut(&mut self, kind: Option<usize>) -> Option<&mut Wheel> {
        match kind.unwrap_or(self.on_wheel) {
            KEY_ELEMENT => Some(&mut self.key_wheel.0),
            CURVEBALL => Some(&mut self.wheel),
            _ => None,
        }
    }

    fn is_wheel_covered(&self, now_ms: u64) -> bool {
        let is_early = now_ms / 1000 < WHEEL_SHOWN_AT[self.on_wheel];
        self.drape
            .unwrap_or(is_early && self.rules[self.on_wheel].is_none())
    }

    /// Not while it spins
    fn drape(&mut self, is_on: bool, now_ms: u64) -> bool {
        let can = !self.wheel(self.on_wheel).is_spinning(now_ms);
        if can {
            self.drape = Some(is_on);
        }
        can
    }

    /// Its drape is back to coming off by itself
    fn put_on_wheel(&mut self, kind: usize, now_ms: u64) -> bool {
        let can = kind < RULES && !self.wheel(self.on_wheel).is_spinning(now_ms);
        if can && kind != self.on_wheel {
            self.on_wheel = kind;
            self.drape = None;
        }
        can
    }

    /// Everyone sees that one from then on. What it's for, and what it stops on
    fn spin(&mut self, kind: Option<usize>, now_ms: u64) -> Option<(usize, String)> {
        let kind = kind.unwrap_or(self.on_wheel);
        if self.wheel(self.on_wheel).is_spinning(now_ms) {
            return None;
        }
        let text = self.wheel_mut(Some(kind))?.spin(now_ms)?;
        self.on_wheel = kind;
        self.drape = Some(false);
        Some((kind, text))
    }

    fn can_bet(&self, by: UserId, entry: UserId, chips: u32, now: u64) -> bool {
        let is_open = now < VOTES_FROM && self.winner.is_none() && self.bets.paid.is_none();
        let already = self.bets.sum(|bet| bet.by == by);
        is_open && self.is_player(entry) && (1..=MAX_BETS - already.min(MAX_BETS)).contains(&chips)
    }

    /// Adds up with the one they have on that game already
    fn bet(&mut self, by: UserId, entry: UserId, chips: u32) {
        let mut bets = self.bets.list.iter_mut();
        match bets.find(|bet| bet.by == by && bet.entry == entry) {
            Some(bet) => bet.chips += chips,
            None => self.bets.list.push(Bet { by, entry, chips }),
        }
    }

    /// The chips to give now: to who won, or back
    fn settle(&mut self, now: u64) -> Vec<(UserId, u32)> {
        if self.bets.paid.is_some() || self.bets.list.is_empty() {
            return Vec::new();
        }
        if let Some(winner) = &self.winner {
            if now < winner.at + PAY_AFTER {
                return Vec::new();
            }
            let shares = self.bets.shares(winner.user_id);
            self.bets.paid = Some(shares.clone());
            return shares;
        }
        // On games that aren't there anymore, or all of them at the end
        let (kept, back): (Vec<_>, Vec<_>) = std::mem::take(&mut self.bets.list)
            .into_iter()
            .partition(|bet| now < ENDS_AT && self.is_player(bet.entry));
        self.bets.list = kept;
        back.into_iter().map(|bet| (bet.by, bet.chips)).collect()
    }

    fn entry(&mut self, user_id: UserId) -> Option<&mut Entry> {
        self.entries
            .iter_mut()
            .find(|entry| entry.member.user_id == user_id)
    }

    /// Whether they can be voted for
    fn is_player(&self, user_id: UserId) -> bool {
        self.entries.iter().any(|entry| {
            entry.member.user_id == user_id && !entry.is_hidden && !entry.posts.is_empty()
        })
    }

    fn add(&mut self, member: DiscordProfile, post: Post) {
        let Some(entry) = self.entry(member.user_id) else {
            self.entries.push(Entry {
                member,
                posts: vec![post],
                thrown: [0; THROWS],
                is_hidden: false,
            });
            return;
        };
        entry.member = member;
        entry.posts.retain(|other| other.id != post.id);
        entry.posts.push(post);
        entry.posts.sort_by_key(|post| post.id);
    }

    fn remove(&mut self, id: MessageId) -> bool {
        self.entries.iter_mut().any(|entry| {
            let before = entry.posts.len();
            entry.posts.retain(|post| post.id != id);
            entry.posts.len() != before
        })
    }

    /// Again for another one, until the end
    fn vote(&mut self, by: UserId, entry: UserId, now: u64) -> bool {
        let is_open = (VOTES_FROM..VOTES_UNTIL).contains(&now) && self.winner.is_none();
        if !is_open || by == entry || !self.is_player(entry) {
            return false;
        }
        self.votes.retain(|(who, _)| *who != by);
        self.votes.push((by, entry));
        true
    }

    /// `None` when it was a mistake
    fn crown(&mut self, entry: Option<UserId>, now: u64) -> bool {
        if now < VOTES_FROM || entry.is_some_and(|entry| !self.is_player(entry)) {
            return false;
        }
        self.winner = entry.map(|user_id| Winner { user_id, at: now });
        true
    }

    /// At any time, again to change it. `None` when it was a mistake
    fn announce(&mut self, kind: usize, text: Option<&str>, now: u64) -> bool {
        let Some(rule) = self.rules.get_mut(kind) else {
            return false;
        };
        let text = text.map(|text| text.split_whitespace().join(" "));
        let is_fine = |text: &String| (1..=MAX_RULE_CHARS).contains(&text.chars().count());
        if !text.as_ref().is_none_or(is_fine) {
            return false;
        }
        *rule = text.map(|text| Rule { text, at: now });
        true
    }

    fn media(&self, id: AttachmentId) -> Option<&Media> {
        let posts = self.entries.iter().flat_map(|entry| &entry.posts);
        posts.flat_map(|post| &post.media).find(|it| it.id == id)
    }

    fn view(
        &self,
        user_id: UserId,
        is_admin: bool,
        message_link: MessageLink,
        now_ms: u64,
    ) -> View<'_> {
        let now = now_ms / 1000;
        let is_covered = self.is_wheel_covered(now_ms);
        let on_wheel = self.wheel(self.on_wheel);
        let is_told = self.winner.is_some() || (is_admin && now >= VOTES_UNTIL);
        let entries = self
            .entries
            .iter()
            .filter(|entry| !entry.posts.is_empty() && (is_admin || !entry.is_hidden));
        let entries = entries.map(|entry| {
            let id = entry.member.user_id;
            let posts = entry.posts.iter().map(|post| PostView {
                id: post.id,
                at: post.at,
                text: &post.text,
                links: &post.links,
                media: (post.media.iter())
                    .map(|media| MediaView {
                        id: media.id,
                        is_video: media.is_video,
                        width: media.width,
                        height: media.height,
                    })
                    .collect(),
                has_file: post.has_file,
                link: message_link.to(post.id),
            });
            EntryView {
                member: &entry.member,
                posts: posts.collect(),
                thrown: entry.thrown,
                is_hidden: entry.is_hidden,
                votes: is_told.then(|| self.votes.iter().filter(|(_, it)| *it == id).count()),
                bets: self.bets.sum(|bet| bet.entry == id),
                own_bet: self.bets.sum(|bet| bet.entry == id && bet.by == user_id),
            }
        });
        let own_vote = self.votes.iter().find(|(who, _)| *who == user_id);
        View {
            entries: entries.collect(),
            votes: self.votes.len(),
            own_vote: own_vote.map(|(_, entry)| *entry),
            winner: self.winner.as_ref(),
            rules: &self.rules,
            wheel: WheelView {
                kind: self.on_wheel,
                is_covered,
                drape: self.drape,
                options: if is_covered && !is_admin {
                    &[]
                } else {
                    &on_wheel.options
                },
                spin: on_wheel.spin.as_ref().map(|spin| SpinView {
                    index: spin.index,
                    at: spin.at,
                    age: now_ms.saturating_sub(spin.at),
                }),
                lists: is_admin
                    .then(|| std::array::from_fn(|kind| self.wheel(kind).options.as_slice())),
            },
            own_won: self.bets.paid.as_ref().map(|paid| {
                let own = paid.iter().filter(|(by, _)| *by == user_id);
                own.map(|(_, chips)| chips).sum()
            }),
            is_admin,
        }
    }
}

#[derive(Debug, Clone, Copy)]
struct MessageLink(GuildId, ChannelId);

impl MessageLink {
    fn to(self, id: MessageId) -> String {
        id.link(self.1, Some(self.0))
    }
}

impl SlopOff {
    pub fn from_env(saved: Saved) -> anyhow::Result<Self> {
        Ok(Self {
            channel_id: optional_env("LLM_SLOP_SUBMISSIONS_CHANNEL_ID")?,
            admin_id: optional_env("LLM_SLOP_ADMIN_USER_ID")?,
            saved: Mutex::new(saved),
            threw_at: Mutex::default(),
            changed: Notify::new(),
        })
    }

    pub fn is_in(&self, channel_id: ChannelId) -> bool {
        self.channel_id == Some(channel_id)
    }
}

impl LlmPlugin {
    fn slop_off_changed(&self) {
        self.slop_off.changed.notify_one();
        self.museum.slop_off_changed();
    }

    /// Something was posted or changed there
    pub async fn read_submission(&self, rpc: &rpc::ProtocolClient, message: &Message) {
        let Some(mut post) = read(message) else {
            // Nothing is left of it
            if self.slop_off.saved.lock().remove(message.id) {
                self.slop_off_changed();
            }
            return;
        };
        if post.text.contains("<@") || post.text.contains("<#") {
            let text = std::mem::take(&mut post.text);
            let context = rpc::context::current();
            if let Ok(Ok(text)) = rpc.content_safe(context, text, Some(self.guild_id)).await {
                post.text = text;
            }
        }
        let known = self.stream_profile(message.author.id);
        let member = if known.avatar_url.is_some() {
            known
        } else {
            // Joined since the plugin started
            DiscordProfile {
                user_id: message.author.id,
                username: message.author.display_name().to_string(),
                avatar_url: Some(message.author.face()),
            }
        };
        self.slop_off.saved.lock().add(member, post);
        self.slop_off_changed();
    }

    pub fn forget_submission(&self, id: MessageId) {
        if self.slop_off.saved.lock().remove(id) {
            self.slop_off_changed();
        }
    }

    pub fn is_slop_admin(&self, user_id: UserId) -> bool {
        user_id == self.admin_id || Some(user_id) == self.slop_off.admin_id
    }

    /// What was posted while nobody was listening
    async fn catch_up(
        &self,
        rpc: &rpc::ProtocolClient,
        channel_id: ChannelId,
    ) -> anyhow::Result<()> {
        for page in 0..MAX_PAGES {
            let search = MessageSearch {
                channel_ids: vec![channel_id],
                limit: POSTS_PER_PAGE,
                offset: page * u32::from(POSTS_PER_PAGE),
                ..Default::default()
            };
            let found = search_patiently(rpc, self.guild_id, self.bot_id, search).await?;
            for message in &found.messages {
                self.read_submission(rpc, message).await;
            }
            if found.messages.len() < usize::from(POSTS_PER_PAGE) {
                break;
            }
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
        Ok(())
    }
}

/// Saves what changes. Never returns
pub async fn run(plugin: Arc<LlmPlugin>, rpc: rpc::ProtocolClient, mut storage: RedisStorage) {
    let catch_up = async {
        if let Some(channel_id) = plugin.slop_off.channel_id
            && let Err(err) = plugin.catch_up(&rpc, channel_id).await
        {
            tracing::warn!("Failed to look for submissions of the Slop-Off: {err:?}");
        }
    };
    let pay = async {
        let mut was_covered = true;
        loop {
            tokio::time::sleep(PAY_EVERY).await;
            // Pages ask again for what's on the wheel
            let is_covered = plugin.slop_off.saved.lock().is_wheel_covered(now_ms());
            if is_covered != was_covered {
                was_covered = is_covered;
                plugin.slop_off_changed();
            }
            let chips = plugin.slop_off.saved.lock().settle(unix_now());
            if !chips.is_empty() {
                plugin.museum.give_chips(&chips);
                plugin.slop_off_changed();
            }
        }
    };
    let save = async {
        loop {
            plugin.slop_off.changed.notified().await;
            tokio::time::sleep(SAVE_AFTER).await;
            let saved = plugin.slop_off.saved.lock().clone();
            if let Err(err) = storage.set(SLOP_OFF_KEY, &saved).await {
                tracing::error!("Failed to save the Slop-Off: {err:?}");
            }
        }
    };
    tokio::join!(catch_up, pay, save);
}

pub async fn web_show(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
) -> Response {
    let Some(channel_id) = plugin.slop_off.channel_id else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let saved = plugin.slop_off.saved.lock();
    let is_admin = plugin.is_slop_admin(profile.user_id);
    let link = MessageLink(plugin.guild_id, channel_id);
    Json(saved.view(profile.user_id, is_admin, link, now_ms())).into_response()
}

#[derive(Debug, Deserialize)]
pub struct MediaQuery {
    id: AttachmentId,
    #[serde(default)]
    small: bool,
}

/// A picture, or the first one of a video
pub async fn web_image(
    State(plugin): State<Arc<LlmPlugin>>,
    Query(MediaQuery { id, small }): Query<MediaQuery>,
) -> Response {
    let side = if small {
        SMALL_SIDE
    } else {
        images::MAX_IMAGE_SIDE
    };
    let Some((url, is_video)) = plugin.slop_off.saved.lock().media(id).and_then(|media| {
        let url = images::proxied_url(&media.proxy_url, media.width, media.height, side)?;
        Some((url, media.is_video))
    }) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let tries = if is_video { STILL_TRIES } else { 1 };
    for left in (0..tries).rev() {
        match images::download(plugin.llm_client.http(), &url).await {
            Ok((mime, bytes)) => {
                let headers = [
                    (header::CONTENT_TYPE, mime.as_str()),
                    (header::CACHE_CONTROL, "private, max-age=86400"),
                    (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
                ];
                return (headers, bytes).into_response();
            }
            Err(_) if left > 0 => tokio::time::sleep(STILL_EVERY).await,
            Err(err) => tracing::warn!("Failed to download a picture of the Slop-Off: {err:#}"),
        }
    }
    StatusCode::BAD_GATEWAY.into_response()
}

/// From Discord itself: they're large
pub async fn web_video(
    State(plugin): State<Arc<LlmPlugin>>,
    Query(MediaQuery { id, .. }): Query<MediaQuery>,
) -> Response {
    match plugin.slop_off.saved.lock().media(id) {
        Some(media) if media.is_video => Redirect::temporary(&media.url).into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

/// `do_it` says whether it could
fn change(plugin: &LlmPlugin, do_it: impl FnOnce(&mut Saved) -> bool) -> StatusCode {
    if !do_it(&mut plugin.slop_off.saved.lock()) {
        return StatusCode::CONFLICT;
    }
    plugin.slop_off_changed();
    StatusCode::OK
}

#[derive(Debug, Deserialize)]
pub struct Vote {
    entry: UserId,
}

pub async fn web_vote(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(Vote { entry }): Json<Vote>,
) -> StatusCode {
    change(&plugin, |saved| {
        saved.vote(profile.user_id, entry, unix_now())
    })
}

#[derive(Debug, Deserialize)]
pub struct AddBet {
    entry: UserId,
    chips: u32,
}

/// Not for who names the winner
pub async fn web_bet(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(AddBet { entry, chips }): Json<AddBet>,
) -> StatusCode {
    let by = profile.user_id;
    if plugin.is_slop_admin(by) {
        return StatusCode::FORBIDDEN;
    }
    change(&plugin, |saved| {
        let is_bet = saved.can_bet(by, entry, chips, unix_now())
            && plugin.museum.take_chips(&profile, chips);
        if is_bet {
            saved.bet(by, entry, chips);
        }
        is_bet
    })
}

#[derive(Debug, Deserialize)]
pub struct Throw {
    entry: UserId,
    /// By index in what can be thrown
    kind: usize,
}

pub async fn web_throw(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(Throw { entry, kind }): Json<Throw>,
) -> StatusCode {
    let (user_id, now) = (profile.user_id, Instant::now());
    let last = plugin.slop_off.threw_at.lock().insert(user_id, now);
    if last.is_some_and(|last| now - last < THROW_EVERY) {
        return StatusCode::TOO_MANY_REQUESTS;
    }
    let mut saved = plugin.slop_off.saved.lock();
    let thrown = saved.entry(entry).and_then(|it| it.thrown.get_mut(kind));
    let Some(thrown) = thrown else {
        return StatusCode::NOT_FOUND;
    };
    *thrown += 1;
    let thrown = *thrown;
    drop(saved);
    // Pages count by themselves, not to ask for everything each time
    plugin.slop_off.changed.notify_one();
    plugin.museum.slop_thrown(user_id, entry, kind, thrown);
    StatusCode::OK
}

#[derive(Debug, Deserialize)]
pub struct Crown {
    entry: Option<UserId>,
}

pub async fn web_crown(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(Crown { entry }): Json<Crown>,
) -> StatusCode {
    if !plugin.is_slop_admin(profile.user_id) {
        return StatusCode::FORBIDDEN;
    }
    change(&plugin, |saved| saved.crown(entry, unix_now()))
}

#[derive(Debug, Deserialize)]
pub struct Announce {
    /// By index in `RULES`
    kind: usize,
    text: Option<String>,
}

pub async fn web_announce(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(Announce { kind, text }): Json<Announce>,
) -> StatusCode {
    if !plugin.is_slop_admin(profile.user_id) {
        return StatusCode::FORBIDDEN;
    }
    change(&plugin, |saved| {
        saved.announce(kind, text.as_deref(), unix_now())
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
enum WheelChange {
    Add(String),
    Remove(String),
    /// Whether it's on
    Drape(bool),
    /// For everyone to see that one, by index in `RULES`
    Show(usize),
}

#[derive(Debug, Deserialize)]
pub struct ChangeWheel {
    /// Whose list it is, by index in `RULES`. The one people see without it, like from older pages
    kind: Option<usize>,
    #[serde(flatten)]
    what: WheelChange,
}

pub async fn web_wheel(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(ChangeWheel { kind, what }): Json<ChangeWheel>,
) -> StatusCode {
    if !plugin.is_slop_admin(profile.user_id) {
        return StatusCode::FORBIDDEN;
    }
    change(&plugin, |saved| match what {
        WheelChange::Add(text) => saved
            .wheel_mut(kind)
            .is_some_and(|wheel| wheel.add(&text, now_ms())),
        WheelChange::Remove(text) => saved
            .wheel_mut(kind)
            .is_some_and(|wheel| wheel.remove(&text, now_ms())),
        WheelChange::Drape(is_on) => saved.drape(is_on, now_ms()),
        WheelChange::Show(kind) => saved.put_on_wheel(kind, now_ms()),
    })
}

#[derive(Debug, Deserialize)]
pub struct SpinWheel {
    /// What for, by index in `RULES`. Same as in `ChangeWheel`
    kind: Option<usize>,
}

// ponytail: nothing is announced when we stop during a spin, the admin spins again
pub async fn web_spin(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(SpinWheel { kind }): Json<SpinWheel>,
) -> StatusCode {
    if !plugin.is_slop_admin(profile.user_id) {
        return StatusCode::FORBIDDEN;
    }
    let at = now_ms();
    let Some((kind, text)) = plugin.slop_off.saved.lock().spin(kind, at) else {
        return StatusCode::CONFLICT;
    };
    plugin.slop_off_changed();
    tokio::spawn(async move {
        tokio::time::sleep(ANNOUNCE_AFTER).await;
        change(&plugin, |saved| {
            // Unless it's already spinning again
            let spin = saved.wheel(kind).spin.as_ref();
            spin.is_none_or(|spin| spin.at == at) && saved.announce(kind, Some(&text), unix_now())
        });
    });
    StatusCode::OK
}

#[derive(Debug, Deserialize)]
pub struct Hide {
    entry: UserId,
    is_hidden: bool,
}

pub async fn web_hide(
    State(plugin): State<Arc<LlmPlugin>>,
    Extension(profile): Extension<DiscordProfile>,
    Json(Hide { entry, is_hidden }): Json<Hide>,
) -> StatusCode {
    if !plugin.is_slop_admin(profile.user_id) {
        return StatusCode::FORBIDDEN;
    }
    change(&plugin, |saved| {
        let found = saved.entry(entry);
        found.map(|it| it.is_hidden = is_hidden).is_some()
    })
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    fn message(id: u64, content: &str, files: Value) -> Message {
        serde_json::from_value(json!({
            "id": id.to_string(), "channel_id": "2", "content": content, "embeds": [],
            "attachments": files,
            "author": { "id": "3", "username": "zoe", "discriminator": "0", "avatar": null },
            "timestamp": "2027-01-02T20:00:00Z", "edited_timestamp": null, "tts": false,
            "mention_everyone": false, "mentions": [], "mention_roles": [], "pinned": false,
            "type": 0
        }))
        .unwrap()
    }

    fn file(id: u64, name: &str, kind: &str) -> Value {
        let is_media = !kind.starts_with("application");
        json!({
            "id": id.to_string(), "filename": name, "size": 1, "content_type": kind,
            "url": format!("https://cdn.discordapp.com/{name}"),
            "proxy_url": format!("https://media.discordapp.net/{name}"),
            "width": is_media.then_some(800), "height": is_media.then_some(600)
        })
    }

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Player {id}"),
            avatar_url: None,
        }
    }

    fn with_players(ids: &[u64]) -> Saved {
        let mut saved = Saved::default();
        for id in ids {
            let post = read(&message(*id, "https://example.com/game", json!([]))).unwrap();
            saved.add(member(*id), post);
        }
        saved
    }

    fn view(saved: &Saved, by: u64, is_admin: bool, now: u64) -> Value {
        let link = MessageLink(GuildId::new(1), ChannelId::new(2));
        serde_json::to_value(saved.view(UserId::new(by), is_admin, link, now * 1000)).unwrap()
    }

    #[test]
    fn reads_what_can_be_seen_or_played() {
        assert!(read(&message(1, "good luck everyone", json!([]))).is_none());
        assert!(read(&message(1, "lol https://tenor.com/view/x", json!([]))).is_none());
        let files = json!([
            file(5, "a.png", "image/png"),
            file(6, "b.mp4", "video/mp4"),
            file(7, "SPOILER_c.png", "image/png"),
            file(8, "game.zip", "application/zip"),
        ]);
        let text = "Done! [play](https://zoe.itch.io/game) or <http://1.2.3.4:80/x>. ||secret||";
        let post = read(&message(9, text, files)).unwrap();
        assert_eq!(post.links, ["https://zoe.itch.io/game", "http://1.2.3.4/x"]);
        let kinds: Vec<_> = post
            .media
            .iter()
            .map(|it| (it.id.get(), it.is_video))
            .collect();
        assert_eq!(kinds, [(5, false), (6, true)]);
        assert!(post.has_file && !post.text.contains("secret"));
        assert_eq!(post.at, 1_798_920_000);
    }

    #[test]
    fn posts_are_changed_and_removed() {
        let mut saved = with_players(&[3]);
        let post = |id, name: &str| read(&message(id, "", json!([file(id, name, "image/png")])));
        saved.add(member(3), post(12, "b.png").unwrap());
        saved.add(member(3), post(11, "a.png").unwrap());
        saved.add(member(3), post(12, "c.png").unwrap());
        let posts = &saved.entries[0].posts;
        assert_eq!(
            posts.iter().map(|it| it.id.get()).collect_vec(),
            [3, 11, 12]
        );
        assert!(posts[2].media[0].url.ends_with("c.png"));
        assert!(saved.remove(MessageId::new(12)) && !saved.remove(MessageId::new(12)));
        assert!(saved.media(AttachmentId::new(12)).is_none());
        // Saved in between
        let json = serde_json::to_string(&saved).unwrap();
        let saved: Saved = serde_json::from_str(&json).unwrap();
        assert!(saved.media(AttachmentId::new(11)).is_some());
        assert_eq!(
            view(&saved, 1, false, 0)["entries"][0]["posts"][1]["media"][0]["id"],
            "11"
        );
    }

    #[test]
    fn rules_are_announced_and_taken_back() {
        // What was saved before there were any
        let old = json!({ "entries": [], "votes": [], "winner": null });
        let mut saved: Saved = serde_json::from_value(old).unwrap();
        assert_eq!(view(&saved, 1, false, 0)["rules"], json!([null, null]));
        assert!(!saved.announce(0, Some(" \n"), 5) && !saved.announce(RULES, Some("x"), 5));
        assert!(!saved.announce(0, Some(&"é".repeat(MAX_RULE_CHARS + 1)), 5));
        assert!(saved.announce(0, Some(&"é".repeat(MAX_RULE_CHARS)), 5));
        assert!(saved.announce(0, Some(" a\n talking  banana "), 6));
        let told = json!([{ "text": "a talking banana", "at": 6 }, null]);
        assert_eq!(view(&saved, 1, false, 0)["rules"], told);
        assert!(saved.announce(0, None, 7) && saved.rules[0].is_none());
    }

    #[test]
    fn the_wheel_is_a_secret_until_the_drape_is_off() {
        let mut saved = Saved::default();
        let count = |saved: &Saved, is_admin, now| {
            let wheel = &view(saved, 7, is_admin, now)["wheel"];
            (
                wheel["is_covered"].as_bool().unwrap(),
                wheel["options"].as_array().unwrap().len(),
            )
        };
        for (kind, shown_at) in WHEEL_SHOWN_AT.into_iter().enumerate() {
            let before = shown_at - 100;
            assert!(saved.put_on_wheel(kind, before * 1000));
            assert_eq!(count(&saved, false, before), (true, 0));
            assert_eq!(count(&saved, true, before), (true, 10));
            assert_eq!(count(&saved, false, shown_at), (false, 10));
            // Whenever its admin wants, also after that
            assert!(saved.drape(false, before * 1000));
            assert_eq!(count(&saved, false, before), (false, 10));
            assert!(saved.drape(true, before * 1000));
            assert_eq!(count(&saved, false, shown_at), (true, 0));
            // It has to be seen when it spins
            let at = shown_at * 1000;
            assert_eq!(saved.spin(Some(kind), at).unwrap().0, kind);
            assert_eq!(count(&saved, false, shown_at), (false, 10));
            assert!(!saved.drape(true, at + 1) && !saved.put_on_wheel(CURVEBALL - kind, at + 1));
            assert!(saved.spin(Some(CURVEBALL - kind), at + 1).is_none());
            assert!(saved.drape(true, at + SPIN_MS));
        }
        assert!(!saved.put_on_wheel(RULES, 0) && saved.spin(Some(RULES), 0).is_none());
    }

    #[test]
    fn the_key_element_has_its_own_list() {
        // What was saved before it had one
        let old = json!({
            "entries": [], "votes": [], "winner": null,
            "wheel": { "options": ["Lava", "Ducks"], "spin": null }
        });
        let mut saved: Saved = serde_json::from_value(old).unwrap();
        let wheel = |saved: &Saved, is_admin| view(saved, 7, is_admin, 0)["wheel"].clone();
        assert_eq!(wheel(&saved, true)["kind"], KEY_ELEMENT);
        assert_eq!(
            wheel(&saved, true)["lists"],
            json!([FIRST_KEY_ELEMENTS, ["Lava", "Ducks"]])
        );
        assert!(wheel(&saved, false)["lists"].is_null());
        let asked = |body| serde_json::from_value::<ChangeWheel>(body).unwrap();
        // Older pages only know the one they see
        let ChangeWheel { kind, what } = asked(json!({ "add": "A hat" }));
        assert!(matches!(what, WheelChange::Add(_)));
        assert!(saved.wheel_mut(kind).unwrap().add("A hat", 0));
        assert_eq!(saved.key_wheel.0.options.len(), 11);
        let ChangeWheel { kind, what } = asked(json!({ "kind": 1, "remove": "Lava" }));
        assert!(matches!(what, WheelChange::Remove(_)));
        assert!(saved.wheel_mut(kind).unwrap().remove("Lava", 0));
        assert_eq!(saved.wheel.options, ["Ducks"]);
        let what = asked(json!({ "drape": true })).what;
        assert!(matches!(what, WheelChange::Drape(true)));
        // Spinning puts it on
        assert!(saved.wheel.add("Geese", 0));
        let (kind, text) = saved.spin(Some(CURVEBALL), 5).unwrap();
        assert!(kind == CURVEBALL && ["Ducks", "Geese"].contains(&text.as_str()));
        assert_eq!(wheel(&saved, false)["kind"], CURVEBALL);
    }

    #[test]
    fn the_wheel_picks_one_of_its_options() {
        // What was saved before there was one
        let old = json!({ "entries": [], "votes": [], "winner": null });
        let mut wheel = serde_json::from_value::<Saved>(old).unwrap().wheel;
        assert_eq!(wheel.options.len(), 10);
        assert!(
            (FIRST_CURVEBALLS.iter())
                .chain(&FIRST_KEY_ELEMENTS)
                .all(|it| it.chars().count() <= MAX_OPTION_CHARS)
        );
        assert!(!wheel.add(" ", 0) && !wheel.add("The floor  is lava", 0));
        assert!(!wheel.add(&"x".repeat(MAX_OPTION_CHARS + 1), 0));
        assert!(wheel.add(" It is\n haunted ", 0) && wheel.options[10] == "It is haunted");
        while wheel.options.len() < MAX_WHEEL_OPTIONS {
            let text = wheel.options.len().to_string();
            assert!(wheel.add(&text, 0));
        }
        assert!(!wheel.add("One too many", 0));

        let picked = wheel.spin(1000).unwrap();
        assert_eq!(wheel.options[wheel.spin.as_ref().unwrap().index], picked);
        let still = 1000 + SPIN_MS - 1;
        assert!(wheel.spin(still).is_none() && !wheel.remove(&picked, still));
        // It still points at the same one
        let after = still + 1;
        for text in wheel.options.clone() {
            if text != picked && wheel.options.len() > 1 {
                assert!(wheel.remove(&text, after));
                assert_eq!(wheel.options[wheel.spin.as_ref().unwrap().index], picked);
            }
        }
        assert!(wheel.spin(after).is_none(), "there's only one left");
        assert!(wheel.remove(&picked, after) && wheel.spin.is_none());
    }

    #[test]
    fn who_bets_on_the_winner_shares_the_pot() {
        let id = UserId::new;
        let mut saved = with_players(&[1, 2, 3]);
        let before = VOTES_FROM - 1;
        assert!(saved.can_bet(id(7), id(1), MAX_BETS, before));
        assert!(!saved.can_bet(id(7), id(1), MAX_BETS + 1, before));
        assert!(!saved.can_bet(id(7), id(1), 0, before) && !saved.can_bet(id(7), id(9), 5, before));
        assert!(!saved.can_bet(id(7), id(1), 5, VOTES_FROM));
        for (by, entry, chips) in [(7, 1, 10), (7, 1, 20), (7, 2, 100), (8, 1, 60), (9, 3, 10)] {
            saved.bet(id(by), id(entry), chips);
        }
        // All of theirs together
        assert!(!saved.can_bet(id(7), id(3), MAX_BETS - 129, before));
        assert!(saved.can_bet(id(7), id(3), MAX_BETS - 130, before));
        let shown = view(&saved, 7, false, before);
        let entry = &shown["entries"][0];
        assert_eq!(
            (&entry["bets"], &entry["own_bet"]),
            (&json!(90), &json!(30))
        );

        // The post of the third one was removed
        assert!(saved.remove(MessageId::new(3)));
        assert_eq!(saved.settle(before), [(id(9), 10)]);
        assert!(saved.settle(before).is_empty());

        // Not at once, and not when it was a mistake
        assert!(saved.crown(Some(id(2)), VOTES_UNTIL));
        assert!(saved.settle(VOTES_UNTIL + PAY_AFTER - 1).is_empty());
        assert!(saved.crown(None, VOTES_UNTIL) && saved.crown(Some(id(1)), VOTES_UNTIL));
        assert!(!saved.can_bet(id(7), id(1), 1, before));
        let paid = saved.settle(VOTES_UNTIL + PAY_AFTER);
        assert_eq!(paid, [(id(7), 63), (id(8), 126)], "of the 190 in the pot");
        assert!(saved.settle(ENDS_AT).is_empty(), "only once");
        assert_eq!(view(&saved, 7, false, ENDS_AT)["own_won"], 63);
        assert_eq!(view(&saved, 9, false, ENDS_AT)["own_won"], 0);
    }

    #[test]
    fn bets_are_given_back_without_a_winner() {
        let id = UserId::new;
        let mut saved = with_players(&[1, 2]);
        saved.bet(id(7), id(1), 10);
        assert_eq!(saved.bets.shares(id(2)), [(id(7), 10)], "nobody had it");
        assert!(saved.settle(ENDS_AT - 1).is_empty());
        assert_eq!(saved.settle(ENDS_AT), [(id(7), 10)]);
        assert!(saved.bets.list.is_empty());
    }

    #[test]
    fn votes_are_secret_until_the_winner_is_named() {
        let mut saved = with_players(&[1, 2, 3]);
        let id = UserId::new;
        let open = VOTES_FROM;
        assert!(!saved.vote(id(9), id(1), open - 1) && !saved.vote(id(9), id(1), VOTES_UNTIL));
        assert!(!saved.vote(id(1), id(1), open) && !saved.vote(id(9), id(8), open));
        assert!(saved.vote(id(9), id(1), open) && saved.vote(id(9), id(2), open));
        assert!(saved.vote(id(1), id(2), open));
        let shown = view(&saved, 9, false, open);
        assert_eq!(
            (&shown["votes"], &shown["own_vote"]),
            (&json!(2), &json!("2"))
        );
        assert!(view(&saved, 9, false, VOTES_UNTIL)["entries"][1]["votes"].is_null());
        assert!(view(&saved, 9, true, open)["entries"][1]["votes"].is_null());
        assert_eq!(view(&saved, 9, true, VOTES_UNTIL)["entries"][1]["votes"], 2);

        saved.entry(id(3)).unwrap().is_hidden = true;
        assert_eq!(
            view(&saved, 9, false, open)["entries"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        assert!(!saved.vote(id(9), id(3), open) && !saved.crown(Some(id(3)), VOTES_UNTIL));
        assert!(!saved.crown(Some(id(2)), VOTES_FROM - 1));
        assert!(saved.crown(Some(id(2)), VOTES_UNTIL - 5));
        assert!(!saved.vote(id(9), id(1), VOTES_UNTIL - 4));
        assert_eq!(
            view(&saved, 8, false, VOTES_UNTIL)["entries"][1]["votes"],
            2
        );
        assert_eq!(
            view(&saved, 8, false, VOTES_UNTIL)["winner"]["user_id"],
            "2"
        );
        // It was a mistake
        assert!(saved.crown(None, VOTES_UNTIL) && saved.winner.is_none());
    }
}
