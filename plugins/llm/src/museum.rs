//! Who is in the lore museum of the website, so that visitors see each other. Everyone on the lore
//! book page is connected, for the count on its banner: they become visitors by sending a pose.
//!
//! Whoever posted lately in the Discord channel of the lounge sits on its couches.
//!
//! Poses are passed around as they are: the browsers know the museum's layout, not the plugin.

use std::{
    collections::{BTreeMap, VecDeque},
    num::NonZeroU64,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use axum::{
    Extension,
    body::Bytes,
    extract::{
        State,
        ws::{Message, Utf8Bytes, WebSocket, WebSocketUpgrade},
    },
    response::Response,
};
use globibot_core::{
    serenity::all::{EmojiId, MessageId, UserId},
    storage::DiscordProfile,
};
use itertools::Itertools;
use parking_lot::Mutex;
use tokio::{
    sync::{
        Notify,
        broadcast::{self, error::RecvError},
    },
    time::MissedTickBehavior,
};

use crate::{
    arcade::{Arcade, HighScores},
    bedrooms::{Bedroom, Bedrooms, MAX_BEDROOMS},
    billiards::{self, Billiards},
    bowling,
    boxing::{self, Boxing},
    butler::{Host, Listener, Situation},
    cable::{Cable, Lineup},
    casino::{self, Casino},
    chat_log::{self, ChatLog},
    chat_pictures::ChatPictures,
    chores::{self, Chore, Chores},
    claw::{self, Claw, Plushie},
    clips::{self, Clips},
    darts::{self, Darts},
    discord_events::DiscordEvent,
    foosball::{self, Foosball},
    grand_prix::{self, BestLaps, ItemKind, Race},
    house_trivia::{self, Trivia},
    ideas::{self, Idea, Ideas},
    instruments::{Instruments, Note},
    karaoke::{self, Karaoke},
    laser_tag::{self, LaserTag},
    movie_nights::{Film, Link, MovieNights, Night, Plan},
    orders::{self, Orders},
    outfits::{Outfit, Outfits},
    paintings::{self, Paintings},
    parkour::{self, Climbs},
    pets::{self, Pets},
    photos::{self, Photos},
    purse::{self, Done, Purses},
    radio::{self, Radio, Radios, Station, Stations},
    resolutions::{Resolution, Resolutions},
    secrets::{self, Secrets},
    shooting::{self, Shooting},
    slop_prompt, unix_now,
    whiteboard::{self, Whiteboard},
};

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
/// A bit more than on the website: people move meanwhile
const TOUCH_DISTANCE: f32 = 4.0;
const TOUCH_EVERY: Duration = Duration::from_millis(700);
/// The chime of a doorbell is as long
const RING_EVERY: Duration = Duration::from_secs(2);
/// Nobody finds two secrets that fast
const FIND_EVERY: Duration = Duration::from_secs(1);
/// In meters, for whoever stands still
const STILL_DISTANCE: f32 = 0.1;
const MAX_CHAT_CHARS: usize = 200;
/// Faster than anyone types
const MIN_BETWEEN_CHATS: Duration = Duration::from_millis(300);
/// How long someone stays on the couch after their last message on Discord
const LOUNGE_FOR: Duration = Duration::from_secs(30 * 60);
/// In meters. Same distance on the website, where voices fade out until there
const HEARING_DISTANCE: f32 = 14.0;
/// Same for whoever sings on the stage
const STAGE_HEARING_DISTANCE: f32 = 24.0;
/// The website sends 50 a second, of about 70 bytes
const MAX_VOICE_PACKETS_PER_SECOND: u32 = 50;
const MAX_VOICE_PACKET_BYTES: usize = 400;
/// Older ones are skipped for whoever is late: nobody wants to hear them anymore
const MAX_LATE_VOICE_PACKETS: usize = 64;
/// After the first change to a bedroom, or the first message, which is often followed by others
const SAVE_AFTER: Duration = Duration::from_secs(2);
const PILE_UP_EVERY: Duration = Duration::from_secs(20);
/// Less than the `kill_timeout` of our Nomad job, which also has to be enough to save everything
pub const RESTART_WARNING: Duration = Duration::from_secs(10);
/// People draw for a while, and all of it is saved each time
const SAVE_WHITEBOARD_AFTER: Duration = Duration::from_secs(10);
/// Twitch's limit
const MAX_CHANNEL_CHARS: usize = 25;

/// In the chat. Not someone of Discord: nobody has such a small id
fn sal() -> DiscordProfile {
    DiscordProfile {
        user_id: UserId::new(1987),
        username: "Sal".to_string(),
        avatar_url: None,
    }
}

#[derive(Debug)]
pub struct Museum {
    people: Mutex<People>,
    next_id: AtomicU64,
    /// Sent to while `people` is locked, for changes to arrive in order
    messages: broadcast::Sender<Utf8Bytes>,
    voices: broadcast::Sender<Voice>,
    bedrooms_changed: Notify,
    outfits_changed: Notify,
    darts_records_changed: Notify,
    arcade_changed: Notify,
    claw_changed: Notify,
    chores_changed: Notify,
    radios_changed: Notify,
    foosball_started: Notify,
    boxing_started: Notify,
    laser_started: Notify,
    laser_records_changed: Notify,
    shooting_changed: Notify,
    shooting_records_changed: Notify,
    casino_changed: Notify,
    purses_changed: Notify,
    trivia_started: Notify,
    /// By `Host`
    host_heard: [Notify; Host::ALL.len()],
    /// It started, or something ended early
    race_changed: Notify,
    /// Another one is on, or how long it is. Also for the music
    clips_changed: Notify,
    /// What's on cable
    pub lineup: Lineup,
    pub pictures: ChatPictures,
    best_laps_changed: Notify,
    climbs_changed: Notify,
    whiteboard_changed: Notify,
    paintings_changed: Notify,
    ideas_changed: Notify,
    resolutions_changed: Notify,
    movie_nights_changed: Notify,
    /// Who answers the ideas
    admin_id: UserId,
    chat_log_changed: Notify,
    secrets_changed: Notify,
}

/// 20 ms of someone talking. Only passed on, never kept
#[derive(Debug, Clone)]
struct Voice {
    /// The connections of who is close enough
    listeners: Arc<[u64]>,
    /// Who talks, as 4 bytes (little-endian), then an Opus packet
    packet: Bytes,
}

/// The custom emojis of Discord by name, for the website to show `:name:` as a picture
pub type Emojis = BTreeMap<String, Emoji>;

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Emoji {
    pub id: EmojiId,
    pub is_animated: bool,
    /// In how many messages of ours. `None` when it's from our server, or doesn't matter
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub uses: Option<u32>,
}

/// What's on at each jukebox of the house until someone changes it. One per floor, in the order of
/// `OPEN_FLOORS` on the website: upstairs, the house, the museum, the Arena, the mall
const FIRST_STATIONS: [&str; 5] = ["FIP Jazz", "FIP Groove", "FIP", "Nightride FM", "Chillhop"];
/// The only floor for pages from before there was a jukebox on each: they get what's on there in
/// messages of their own
const HOUSE_FLOOR: usize = 1;

/// Everyone on its floor hears it
#[derive(Debug, Default)]
struct Jukebox {
    music: Clips,
    /// While there's no music
    radio: Radio,
}

#[derive(Debug, serde::Serialize)]
struct JukeboxView<'a> {
    music: clips::View<'a>,
    station: Option<&'a radio::Playing>,
}

impl Jukebox {
    fn view(&self, now: Instant) -> JukeboxView<'_> {
        JukeboxView {
            music: self.music.view(now),
            station: self.radio.playing(),
        }
    }
}

/// Who hears the jukebox of that floor
fn people_on(visitors: &BTreeMap<u64, Visitor>, floor: usize) -> Vec<UserId> {
    let there = visitors.values().filter(|visitor| visitor.floor == floor);
    there
        .map(|visitor| visitor.member.user_id)
        .unique()
        .collect()
}

#[derive(Debug)]
struct People {
    /// Of our server and of others, see [`PostedEmojis`](crate::emojis::PostedEmojis)
    emojis: Emojis,
    /// Has its own character there, which the website moves around
    bot: DiscordProfile,
    /// By connection: someone can visit in two tabs
    visitors: BTreeMap<u64, Visitor>,
    // ponytail: not saved, the couches are empty after a restart until people post again
    lounge: Vec<Lounger>,
    /// The TVs: the one of the cinema, the one of the studio, then room for more, and from
    /// [`FIRST_BEDROOM_SCREEN`] on the ones of the bedrooms
    screens: Vec<Screen>,
    /// Who streams live on the first screen, instead of all that's on there
    stream: Option<DiscordProfile>,
    /// By floor
    jukeboxes: Vec<Jukebox>,
    /// What their radios can play
    stations: Stations,
    bedrooms: Bedrooms,
    outfits: Outfits,
    photos: Photos,
    darts: Darts,
    arcade: Arcade,
    billiards: Billiards,
    /// By lane
    bowling: [bowling::Lane; bowling::LANES],
    foosball: Foosball,
    boxing: Boxing,
    laser_tag: LaserTag,
    shooting: Shooting,
    casino: Casino,
    claw: Claw,
    chores: Chores,
    karaoke: Karaoke,
    trivia: Option<Trivia>,
    /// Someone started one, its questions are on their way
    is_trivia_wanted: bool,
    race: Option<Race>,
    best_laps: BestLaps,
    climbs: Climbs,
    orders: Orders,
    pets: Pets,
    /// The post the cookbook of the kitchen lies open at, see [`food`](crate::food)
    // ponytail: not saved, it's at its cover after a restart
    cookbook: Option<MessageId>,
    /// The lights of the lounge, by index in the website's list. The usual ones once nobody is there
    mood: u8,
    /// How far the timetable of the train is ahead of the clock, in milliseconds. It moves when
    /// someone calls it
    // ponytail: not saved, it's back on the clock after a restart
    train_shift: u64,
    instruments: Instruments,
    /// By `Host`
    listeners: [Listener; Host::ALL.len()],
    whiteboard: Whiteboard,
    paintings: Paintings,
    ideas: Ideas,
    resolutions: Resolutions,
    movie_nights: MovieNights,
    /// Of Discord. `None` until they were read once
    events: Option<Vec<DiscordEvent>>,
    chat_log: ChatLog,
    secrets: Secrets,
}

/// How many the website has
const MOODS: u8 = 6;
/// To the mall and back, see `train.ts`
const TRAIN_CYCLE_MS: u64 = 80_000;

/// One of the TVs, with couches of its own
// ponytail: not saved, someone has to turn it on again after a restart
#[derive(Debug, Default)]
struct Screen {
    tv: Option<Tv>,
    /// Instead of the channel
    clips: Clips,
    /// While there's nothing of the above
    cable: Option<Cable>,
}

#[derive(Debug, serde::Serialize)]
struct ScreenView<'a> {
    tv: Option<&'a Tv>,
    clips: clips::View<'a>,
    /// Always there, also null: older versions have none
    cable: Option<&'a Cable>,
}

/// Seats are numbered from the first of their TV: 0 in the cinema, 100 in the studio. Same on the
/// website
const SEATS_PER_SCREEN: usize = 100;

/// Of the first bedroom. Same on the website
const FIRST_BEDROOM_SCREEN: usize = 10;
const SCREENS: usize = FIRST_BEDROOM_SCREEN + MAX_BEDROOMS as usize;

/// Bedrooms: only their owner says what's on there. `None` when nobody has the room
fn is_host(bedrooms: &Bedrooms, screen: usize, user_id: UserId) -> Option<bool> {
    let Some(number) = screen.checked_sub(FIRST_BEDROOM_SCREEN) else {
        return Some(true);
    };
    let bedroom = bedrooms.get(number.try_into().ok()?)?;
    Some(bedroom.member.user_id == user_id)
}

/// The channel a TV shows to everyone
#[derive(Debug, serde::Serialize)]
struct Tv {
    /// On twitch.tv
    channel: String,
    member: DiscordProfile,
}

/// Who sits in front of a TV
fn audience(visitors: &BTreeMap<u64, Visitor>, screen: usize) -> Vec<UserId> {
    let seated = visitors
        .values()
        .filter(|visitor| visitor.pose.screen() == Some(screen));
    seated
        .map(|visitor| visitor.member.user_id)
        .unique()
        .collect()
}

/// `None` if Twitch can't have it
pub fn channel_name(text: &str) -> Option<String> {
    let is_valid = (1..=MAX_CHANNEL_CHARS).contains(&text.len())
        && text.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    is_valid.then(|| text.to_ascii_lowercase())
}

/// Someone who posted on Discord lately
#[derive(Debug, serde::Serialize)]
struct Lounger {
    member: DiscordProfile,
    /// Kept as long as they stay. The website knows where it is, and how many there are
    seat: usize,
    #[serde(rename = "seconds_left", serialize_with = "seconds_until")]
    until: Instant,
}

fn seconds_until<S: serde::Serializer>(until: &Instant, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.serialize_u64(until.saturating_duration_since(Instant::now()).as_secs())
}

impl People {
    /// Someone posted: they sit down, or stay for longer
    fn lounge(&mut self, member: DiscordProfile, now: Instant) -> &Lounger {
        self.lounge.retain(|lounger| lounger.until > now);
        let current = self
            .lounge
            .iter()
            .position(|lounger| lounger.member.user_id == member.user_id);
        let seat = match current {
            Some(index) => self.lounge.swap_remove(index).seat,
            None => (0..)
                .find(|seat| {
                    let mut visitors = self.visitors.values();
                    self.lounge.iter().all(|lounger| lounger.seat != *seat)
                        && visitors.all(|visitor| visitor.pose.seat != Some(*seat))
                })
                .expect("there are more numbers than loungers"),
        };
        self.lounge.push(Lounger {
            member,
            seat,
            until: now + LOUNGE_FOR,
        });
        self.lounge.last().expect("just pushed")
    }
}

#[derive(Debug, Clone, serde::Serialize)]
struct Visitor {
    id: u64,
    member: DiscordProfile,
    pose: Pose,
    /// When they last did something to someone, see [`Touch`]
    #[serde(skip)]
    touched_at: Option<Instant>,
    /// When they last rang at a door
    #[serde(skip)]
    rang_at: Option<Instant>,
    /// When they last said they found a secret
    #[serde(skip)]
    found_at: Option<Instant>,
    /// Where they stand, and since when
    #[serde(skip)]
    still: (f32, f32, Instant),
    /// Whose jukebox they hear, their page says so
    #[serde(skip)]
    floor: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
enum Rest {
    Lying,
    TuckedIn,
}

/// What people do to someone close
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
enum Touch {
    Slap,
    /// Someone lying in a bed
    TuckIn,
    HighFive,
    Hug,
    Kiss,
    Pat,
    Poke,
}

impl Touch {
    /// For the website to only send the ones this version knows about
    const ALL: [Self; 7] = [
        Self::Slap,
        Self::TuckIn,
        Self::HighFive,
        Self::Hug,
        Self::Kiss,
        Self::Pat,
        Self::Poke,
    ];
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
    /// Bits, by index in the website's list
    #[serde(default)]
    accessories: u32,
    /// What they ride, by index in the website's list
    #[serde(default)]
    vehicle: Option<u8>,
    /// What they point at, relative to `place` too
    #[serde(default)]
    point: Option<[f32; 3]>,
    /// On the couches, numbered like the ones of [`Lounger`]s
    #[serde(default)]
    seat: Option<usize>,
    /// The button they pressed in the elevator, by index in the website's list of floors
    #[serde(default)]
    going_to: Option<u8>,
    /// In a bed
    #[serde(default)]
    rest: Option<Rest>,
    /// A dance, sitting on the floor..., by index in the website's list
    #[serde(default)]
    act: Option<u8>,
}

impl Pose {
    /// The TV they sit in front of
    fn screen(&self) -> Option<usize> {
        Some(self.seat? / SEATS_PER_SCREEN)
    }

    fn is_within(&self, distance: f32, other: &Self) -> bool {
        // Positions in different rooms can't be compared
        self.place == other.place && (self.x - other.x).hypot(self.z - other.z) < distance
    }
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
    /// `target` is another visitor
    Touch {
        target: u64,
        touch: Touch,
    },
    /// To everyone in the museum. Not kept: whoever comes later doesn't see it
    Say {
        text: String,
        /// Who it's for among the ones who answer: the website knows where they are
        #[serde(default)]
        host: Option<Host>,
        /// Of older ones, which only know the butler
        #[serde(default)]
        is_near_butler: bool,
    },
    /// Changes the channel of a TV for everyone, empty to turn it off. `screen` is which TV, in all of
    /// these: older pages only know the first one
    Tune {
        #[serde(default)]
        screen: usize,
        channel: String,
    },
    /// Same with the channels of `cable`, instead of what's on. Null turns it off
    TuneCable {
        screen: usize,
        channel: Option<String>,
    },
    /// To the queue of the TV
    AddClip {
        #[serde(default)]
        screen: usize,
        site: clips::Site,
        video: String,
        title: String,
    },
    /// Or takes the vote back
    VoteClip {
        #[serde(default)]
        screen: usize,
        clip: u32,
    },
    RemoveClip {
        #[serde(default)]
        screen: usize,
        clip: u32,
    },
    SkipClip {
        #[serde(default)]
        screen: usize,
        clip: u32,
    },
    /// What their player says
    ClipLength {
        #[serde(default)]
        screen: usize,
        clip: u32,
        seconds: f64,
    },
    /// Instead of the channel
    PlayClips {
        #[serde(default)]
        screen: usize,
    },
    /// Back to the channel
    StopClips {
        #[serde(default)]
        screen: usize,
    },
    /// Which jukebox they hear now. All that's about music is for that one
    HearFloor {
        floor: usize,
    },
    /// To the queue of the jukebox, which works like the one of the TV
    AddMusic {
        video: String,
        title: String,
    },
    VoteMusic {
        clip: u32,
    },
    RemoveMusic {
        clip: u32,
    },
    SkipMusic {
        clip: u32,
    },
    MusicLength {
        clip: u32,
        seconds: f64,
    },
    /// The jukebox plays that one when nobody's songs do. `None` turns it off
    TuneRadio {
        station: Option<String>,
    },
    /// Takes a free room upstairs, instead of the one they have
    ClaimBedroom {
        number: u16,
    },
    GiveUpBedroom,
    /// Replaces everything in their room
    DecorateBedroom {
        name: String,
        choices: Vec<u8>,
        /// Older versions of the website don't have them
        #[serde(default)]
        pictures: Vec<Option<MessageId>>,
    },
    /// At the door of a claimed room
    RingDoorbell {
        number: u16,
    },
    /// Leaves a note, a present or both in a claimed room. See [`Note`](crate::bedrooms::Note)
    WriteNote {
        number: u16,
        text: String,
        present: Option<u8>,
    },
    RemoveNote {
        number: u16,
        note: u32,
    },
    /// In their own room: they've seen everything in it
    ReadGuestbook,
    /// Replaces everything they have on, but not their accessories
    Dress {
        outfit: Outfit,
    },
    /// Starts the timer of a camera, by index in the website's list
    TakePhoto {
        tripod: u8,
    },
    JoinDarts,
    /// From the middle of the board, whose doubles end at 1
    ThrowDart {
        x: f32,
        y: f32,
    },
    /// Someone else's turn, who isn't playing it
    SkipDartsTurn,
    NewDartsGame,
    LeaveDarts,
    /// Up the parkour, see [`parkour`]
    FinishClimb {
        course: u8,
        ms: u32,
        /// Without going back to a ledge: all that the first pages said about it
        is_clean: bool,
        resets: Option<u32>,
    },
    /// At the end of a game, by index in the website's list
    ArcadeScore {
        game: u8,
        score: u32,
    },
    JoinBilliards,
    /// Where the cue ball goes, in any length, and a power from 0 to 1
    ShootBilliards {
        direction: [f64; 2],
        power: f64,
    },
    SkipBilliardsTurn,
    NewBilliardsGame,
    LeaveBilliards,
    JoinBowling {
        lane: usize,
    },
    /// On the lane they play on. See [`bowling::Aim`]
    ThrowBowling {
        from: f64,
        to: f64,
        power: f64,
        spin: f64,
    },
    SkipBowlingTurn,
    NewBowlingGame,
    LeaveBowling,
    JoinFoosball,
    /// Where their rods are, from -1 to 1
    PlayFoosball {
        at: f32,
        kicks: bool,
    },
    NewFoosballGame,
    LeaveFoosball,
    /// See [`boxing`]
    JoinBoxing,
    /// While nobody else comes
    FightBot,
    BoxingStance {
        stance: boxing::Stance,
    },
    ThrowPunch {
        is_heavy: bool,
    },
    /// Once for each time they press
    GetUp,
    LeaveBoxing,
    /// See [`shooting`]
    JoinShooting,
    StartShooting,
    /// See [`Shooting::shoot`]
    Shoot {
        at_ms: u32,
        target: Option<usize>,
        at: [f32; 2],
    },
    LeaveShooting,
    /// See [`laser_tag`](crate::laser_tag)
    JoinLaserTag,
    StartLaserTag,
    /// See [`LaserTag::shoot`]
    ShootLaser {
        to: [f32; 3],
        target: Option<u64>,
        /// The one of the other team
        #[serde(default)]
        hits_base: bool,
    },
    LeaveLaserTag,
    Casino {
        action: casino::Action,
    },
    /// In meters from the middle of the machine. See [`Claw::drop`] for the rest
    DropClaw {
        x: f32,
        z: f32,
        prize: Option<Plushie>,
        accuracy: f64,
    },
    /// The id of a video on YouTube
    QueueKaraoke {
        video: String,
    },
    /// Where the player of the singer is, in seconds
    PlayKaraoke {
        at: f64,
        is_playing: bool,
    },
    SkipKaraoke,
    LeaveKaraoke,
    StartTrivia,
    /// The first one picks the vehicle, by index in the website's list
    JoinRace {
        vehicle: u8,
    },
    /// Without waiting for more people
    StartRace,
    /// How many they went through since the start
    PassGate {
        gates: u16,
    },
    FinishLap {
        ms: u32,
        /// See [`grand_prix`]
        path: Vec<i16>,
    },
    /// From where they are, in centimeters from the middle of the circuit
    ThrowItem {
        kind: ItemKind,
        x: i16,
        z: i16,
    },
    /// They drove over a banana, or a shell got them
    HitItem {
        item: u32,
    },
    /// The shell they threw got a banana
    StopShell {
        shell: u32,
        banana: u32,
    },
    LeaveRace,
    /// One of the house, by index in the website's list
    Pet {
        pet: u8,
    },
    /// Leaves the cookbook open at the page of a post, for everyone to see
    OpenCookbook {
        post: MessageId,
    },
    /// The lights of the lounge, for everyone
    SetMood {
        mood: u8,
    },
    /// One at a time: another one replaces it
    StartChore {
        chore: Chore,
    },
    StopChore,
    /// The one they started
    FinishChore,
    /// They get up from the bed of this bedroom, before they say so in their pose
    LeaveBed {
        number: u16,
    },
    /// Calls the train. The website knows by how much it can be earlier, from `from`, which has to
    /// be how it still is: two people can call it at once
    ShiftTrain {
        from: u64,
        to: u64,
    },
    /// Of the bossman's shop, by index in the website's menu
    OrderFood {
        dish: u8,
        sauce: u8,
        /// Another visitor, for them
        #[serde(default)]
        to: Option<u64>,
    },
    /// He's in front of them with it
    TakeOrder,
    CancelOrder {
        #[serde(default)]
        number: Option<u32>,
    },
    /// Nobody came for it
    BinOrder {
        number: u32,
    },
    /// They want to see it from now on. Only they get it
    ShowWhiteboard,
    SuggestIdea {
        text: String,
    },
    /// Their own
    RemoveIdea {
        idea: u32,
    },
    VoteIdea {
        idea: u32,
        is_wanted: bool,
    },
    /// Instead of the one they had
    WriteResolution {
        text: String,
    },
    /// Their own, or anyone's for the admin
    RemoveResolution {
        user_id: UserId,
    },
    /// See [`movie_nights`]
    PlanMovieNight {
        plan: Plan,
    },
    ChangeMovieNight {
        night: u32,
        plan: Plan,
    },
    CancelMovieNight {
        night: u32,
    },
    /// Taken, or given back
    HoldTicket {
        night: u32,
        is_held: bool,
    },
    /// By the admin
    AnswerIdea {
        idea: u32,
        status: ideas::Status,
        note: String,
    },
    /// They want what was said before they came. Only they get it
    ShowChatLog,
    /// Their own purse. Only they get it
    ShowWallet,
    /// See [`purse`]
    Mall {
        action: purse::Action,
    },
    Draw {
        line: whiteboard::Line,
    },
    /// Their last stroke
    UndoDrawing,
    /// What everyone drew, or only `by`
    WipeWhiteboard {
        by: Option<UserId>,
    },
    BringBackDrawing,
    /// One of the easel. Only they get it, see [`paintings`]
    ShowPainting {
        painting: u32,
    },
    AddPainting,
    RemovePainting {
        painting: u32,
    },
    /// The one they're at, `None` when they put the pen down
    OpenPainting {
        painting: Option<u32>,
    },
    Paint {
        painting: u32,
        line: whiteboard::Line,
    },
    /// Their last stroke
    UndoPainting {
        painting: u32,
    },
    WipePainting {
        painting: u32,
    },
    BringBackPainting {
        painting: u32,
    },
    /// Of the music room, by index in the website's list
    TakeInstrument {
        instrument: u8,
    },
    PutDownInstrument,
    /// What they played since the last time
    PlayNotes {
        notes: Vec<Note>,
    },
    /// By number, see [`secrets`]
    FindSecret {
        secret: u8,
    },
    Leave,
}

#[derive(Debug, serde::Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
#[expect(
    clippy::large_enum_variant,
    reason = "turned into JSON right away, never kept"
)]
enum ToVisitor<'a> {
    /// First, and again after being late. Replaces everything before it
    Everyone {
        your_id: u64,
        bot: &'a DiscordProfile,
        emojis: &'a Emojis,
        visitors: Vec<&'a Visitor>,
        lounge: Vec<&'a Lounger>,
        screens: Vec<ScreenView<'a>>,
        stream: Option<&'a DiscordProfile>,
        /// This version has `/stream/share`
        can_share_screen: bool,
        /// The first screen, for the pages that only know this one. Same for `clips`
        tv: Option<&'a Tv>,
        /// The claimed ones, by number
        bedrooms: &'a BTreeMap<u16, Bedroom>,
        /// Also of who isn't there: people of Discord sit on the couches
        outfits: &'a Outfits,
        photos: photos::View<'a>,
        darts: darts::View<'a>,
        arcade: HighScores<'a>,
        billiards: billiards::View<'a>,
        bowling: Vec<bowling::View<'a>>,
        foosball: foosball::View<'a>,
        boxing: boxing::View<'a>,
        /// Named differently than in the first version, whose pages have another hall: they don't show
        /// this one
        laser_battle: laser_tag::View<'a>,
        claw: claw::View<'a>,
        chores: chores::View<'a>,
        clips: clips::View<'a>,
        jukeboxes: Vec<JukeboxView<'a>>,
        /// For older pages, what's on in the house. The stations are for all
        music: clips::View<'a>,
        radio: radio::View<'a>,
        karaoke: karaoke::View<'a>,
        trivia: Option<house_trivia::View<'a>>,
        /// For the pages opened before `touches` was sent
        has_touches: bool,
        touches: [Touch; 7],
        race: Option<grand_prix::View<'a>>,
        best_laps: BTreeMap<u8, grand_prix::VehicleLaps<'a>>,
        climbs: parkour::View<'a>,
        shooting: shooting::View<'a>,
        casino: casino::View<'a>,
        mall: purse::View<'a>,
        orders: orders::View<'a>,
        /// The ones who listen, in this version
        hosts: [Host; Host::ALL.len()],
        /// For older pages
        has_butler: bool,
        /// Same for the whiteboard. It's only sent to who asks for it: it's big
        has_whiteboard: bool,
        paintings: paintings::View<'a>,
        ideas: Vec<&'a Idea>,
        resolutions: &'a [Resolution],
        movie_nights: Vec<&'a Night>,
        /// Same for what was said before
        has_chat_log: bool,
        /// Same for the secrets, which come from `/secrets`
        has_secrets: bool,
        /// Movie nights can have one
        has_film_links: bool,
        /// The ones who follow someone
        pets: Vec<pets::Follow>,
        cookbook: Option<MessageId>,
        /// See [`discord_events`](crate::discord_events)
        events: Option<&'a [DiscordEvent]>,
        mood: u8,
        train_shift: u64,
        instruments: &'a Instruments,
    },
    InstrumentsChanged {
        instruments: &'a Instruments,
    },
    // ponytail: to everyone, the website leaves out who is too far. Like voices if that's too much
    NotesPlayed {
        id: u64,
        notes: &'a [Note],
    },
    CookbookOpened {
        post: MessageId,
    },
    MoodChanged {
        mood: u8,
    },
    TrainShifted {
        shift: u64,
    },
    /// Someone did, whichever it is
    SecretFound {
        id: u64,
    },
    /// Only to who made it
    AppealDenied {
        number: u32,
    },
    Whiteboard {
        whiteboard: whiteboard::View<'a>,
    },
    ChatLog {
        lines: &'a VecDeque<chat_log::Line>,
    },
    Drawn {
        #[serde(flatten)]
        drawn: whiteboard::Drawn,
    },
    /// These strokes are gone
    Erased {
        ids: Vec<u64>,
    },
    /// A lot changed: who wants to see it has to ask again
    WhiteboardChanged,
    PaintingsChanged {
        paintings: paintings::View<'a>,
    },
    /// All of one, only to who asks for it
    Painting {
        painting: u32,
        whiteboard: whiteboard::View<'a>,
    },
    Painted {
        painting: u32,
        #[serde(flatten)]
        drawn: whiteboard::Drawn,
    },
    PaintErased {
        painting: u32,
        ids: Vec<u64>,
    },
    /// Who shows it has to ask again
    PaintingChanged {
        painting: u32,
    },
    IdeaChanged {
        id: u32,
        /// `None` when it's gone
        idea: Option<&'a Idea>,
    },
    ResolutionChanged {
        user_id: UserId,
        /// `None` when it's gone
        resolution: Option<&'a Resolution>,
    },
    MovieNightsChanged {
        movie_nights: Vec<&'a Night>,
    },
    /// Only to the admin, once connected
    CanAnswerIdeas,
    /// Only to whose they are, when they connect
    OwnLaps {
        laps: BTreeMap<u8, grand_prix::OwnLap<'a>>,
    },
    Petted {
        pet: u8,
        id: u64,
    },
    OrdersChanged {
        orders: orders::View<'a>,
    },
    /// `None` once it's over
    RaceChanged {
        race: Option<grand_prix::View<'a>>,
    },
    BestLapsChanged {
        best_laps: BTreeMap<u8, grand_prix::VehicleLaps<'a>>,
    },
    /// `None` once it's over
    TriviaChanged {
        trivia: Option<house_trivia::View<'a>>,
    },
    ClipsChanged {
        screen: usize,
        clips: clips::View<'a>,
    },
    JukeboxChanged {
        floor: usize,
        #[serde(flatten)]
        jukebox: JukeboxView<'a>,
    },
    /// Of the house, for the pages from before the other floors had one. Same for the radio
    MusicChanged {
        music: clips::View<'a>,
    },
    RadioChanged {
        radio: radio::View<'a>,
    },
    /// `None` once it's over
    StreamChanged {
        stream: Option<&'a DiscordProfile>,
    },
    KaraokeChanged {
        karaoke: karaoke::View<'a>,
    },
    DartsChanged {
        darts: darts::View<'a>,
    },
    /// `billiards` is for after the shot, if there's one
    BilliardsChanged {
        shot: Option<billiards::Shot>,
        billiards: billiards::View<'a>,
    },
    /// `game` is for after the throw, if there's one
    BowlingChanged {
        lane: usize,
        throw: Option<bowling::Throw>,
        game: bowling::View<'a>,
    },
    FoosballChanged {
        foosball: foosball::View<'a>,
    },
    ClawDropped {
        /// Who plays
        id: u64,
        x: f32,
        z: f32,
        prize: Option<&'a Plushie>,
        is_won: bool,
        claw: claw::View<'a>,
    },
    ChoresChanged {
        chores: chores::View<'a>,
    },
    ChoreDone {
        /// By a visitor
        id: u64,
        chore: Chore,
        chips: u32,
        chores: chores::View<'a>,
    },
    /// Many times a second
    /// Several times per second during a fight
    BoxingChanged {
        boxing: boxing::View<'a>,
    },
    LaserBattleChanged {
        laser_battle: laser_tag::View<'a>,
    },
    LaserBattleShots {
        shots: Vec<laser_tag::Shot>,
    },
    LaserBattleBots {
        bots: Vec<laser_tag::BotView>,
        /// What to shoot at each base
        lights: [[f32; 3]; 2],
    },
    BoxingMoves {
        events: Vec<boxing::Event>,
    },
    ShootingChanged {
        shooting: shooting::View<'a>,
    },
    CasinoChanged {
        casino: casino::View<'a>,
        /// What made it change, when that's a slot machine
        spin: Option<casino::Spin>,
    },
    /// Only to who asked for it
    Wallet {
        wallet: purse::Wallet<'a>,
    },
    /// For their pages to ask for it again: what's in there is nobody else's business
    WalletChanged {
        user_id: UserId,
    },
    /// By a visitor
    Bought {
        id: u64,
        item: &'a str,
    },
    CapsuleDrawn {
        id: u64,
        user_id: UserId,
        capsule: u8,
        is_new: bool,
        /// How many they have of each now
        capsules: Option<&'a BTreeMap<u8, u32>>,
    },
    WantedChanged {
        wanted: Option<purse::Wanted<'a>>,
    },
    RangeShot {
        shot: shooting::Shot,
    },
    FoosballMoved {
        moment: foosball::Moment,
    },
    ClimbsChanged {
        climbs: parkour::View<'a>,
    },
    ArcadeChanged {
        arcade: HighScores<'a>,
    },
    BedroomChanged {
        number: u16,
        /// `None` when it's free now
        bedroom: Option<&'a Bedroom>,
    },
    /// By a visitor. The website knows who hears it
    DoorbellRang {
        number: u16,
        id: u64,
    },
    OutfitChanged {
        user_id: UserId,
        outfit: &'a Outfit,
    },
    PhotosChanged {
        photos: photos::View<'a>,
    },
    Tuned {
        screen: usize,
        tv: Option<&'a Tv>,
    },
    CableTuned {
        screen: usize,
        cable: Option<&'a Cable>,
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
    Touched {
        id: u64,
        target: u64,
        touch: Touch,
    },
    // `said_at` is the one of the line in the chat log
    ButlerSaid {
        said_at: u64,
        text: &'a str,
    },
    Said {
        said_at: u64,
        id: u64,
        text: &'a str,
        /// The ones in the text that are from other servers
        emojis: &'a Emojis,
    },
    Left {
        id: u64,
    },
    EventsChanged {
        events: &'a [DiscordEvent],
    },
    EmojisChanged {
        emojis: &'a Emojis,
    },
    /// Posted on Discord, in the lounge's channel
    DiscordSaid {
        said_at: u64,
        message_id: MessageId,
        lounger: &'a Lounger,
        text: &'a str,
        /// The ones in the text, which can be from other servers
        emojis: &'a Emojis,
        /// How many
        pictures: usize,
        /// The name of who it answers
        reply_to: Option<&'a str>,
    },
    /// He's only in the house
    SalSaid {
        said_at: u64,
        member: &'a DiscordProfile,
        text: &'a str,
    },
    /// The bot did, in the same channel. Or in the house, as the bossman, without a `message_id`
    BotSaid {
        said_at: u64,
        message_id: Option<MessageId>,
        member: &'a DiscordProfile,
        text: &'a str,
        emojis: &'a Emojis,
        pictures: usize,
        reply_to: Option<&'a str>,
    },
    DiscordDeleted {
        message_id: MessageId,
    },
    /// The lore book is worth loading again
    LoreChanged,
    /// Pages ask for it again, see [`slop_off`](crate::slop_off)
    SlopOffChanged,
    /// Asked at its terminal, then again with the answer
    SlopPrompted {
        line: &'a slop_prompt::Line,
    },
    /// At a game, both by user. `count` is how many it got
    SlopThrown {
        by: UserId,
        entry: UserId,
        kind: usize,
        count: u32,
    },
}

impl ToVisitor<'_> {
    fn to_json(&self) -> Utf8Bytes {
        serde_json::to_string(self)
            .expect("museum messages are valid JSON")
            .into()
    }
}

/// Of someone who plays laser tag, seen from the middle of its hall
fn place_in_hall(visitors: &BTreeMap<u64, Visitor>, id: u64) -> Option<laser_tag::Place> {
    let pose = &visitors.get(&id)?.pose;
    let z = pose.z - laser_tag::HALL_Z;
    // Not on their way in, nor elsewhere
    (pose.place.is_none() && z.abs() < 100.0).then_some(laser_tag::Place {
        x: pose.x,
        y: pose.y,
        z,
        is_crouching: pose.is_crouching,
    })
}

impl Museum {
    pub fn new(
        bot: DiscordProfile,
        bedrooms: Bedrooms,
        outfits: Outfits,
        darts: darts::Records,
        arcade: Arcade,
        claw: claw::Players,
        chores: chores::Saved,
        best_laps: BestLaps,
        climbs: Climbs,
        whiteboard: Whiteboard,
        paintings: Paintings,
        shooting_records: shooting::Records,
        laser_records: laser_tag::Records,
        purses: Purses,
        chat_log: ChatLog,
        secrets: Secrets,
        ideas: Ideas,
        resolutions: Resolutions,
        movie_nights: MovieNights,
        Radios(radios): Radios,
        admin_id: UserId,
    ) -> Self {
        let stations = Stations::default();
        let mut radios = radios.into_iter();
        let jukeboxes = FIRST_STATIONS.map(|first| Jukebox {
            music: Clips::default(),
            radio: stations.restore(radios.next(), first, &bot),
        });
        let mut screens: Vec<_> = std::iter::repeat_with(Screen::default)
            .take(SCREENS)
            .collect();
        screens[0].cable = Some(Cable::default_of(&bot));
        Self {
            lineup: Lineup::default(),
            pictures: ChatPictures::default(),
            people: Mutex::new(People {
                emojis: Emojis::new(),
                bot,
                visitors: BTreeMap::new(),
                lounge: Vec::new(),
                screens,
                stream: None,
                jukeboxes: jukeboxes.into(),
                stations,
                bedrooms,
                outfits,
                photos: Photos::default(),
                darts: Darts::new(darts),
                arcade,
                billiards: Billiards::default(),
                bowling: Default::default(),
                foosball: Foosball::default(),
                boxing: Boxing::default(),
                laser_tag: LaserTag::new(laser_records),
                shooting: Shooting::new(shooting_records),
                casino: Casino::new(purses),
                claw: Claw::new(claw),
                chores: Chores::new(chores),
                karaoke: Karaoke::default(),
                trivia: None,
                is_trivia_wanted: false,
                race: None,
                best_laps,
                climbs,
                orders: Orders::new(Instant::now()),
                pets: Pets::default(),
                cookbook: None,
                mood: 0,
                train_shift: 0,
                instruments: Instruments::default(),
                listeners: Host::ALL.map(Listener::new),
                whiteboard,
                paintings,
                chat_log,
                secrets,
                ideas,
                resolutions,
                movie_nights,
                events: None,
            }),
            next_id: AtomicU64::new(1),
            messages: broadcast::Sender::new(MAX_LATE_MESSAGES),
            voices: broadcast::Sender::new(MAX_LATE_VOICE_PACKETS),
            bedrooms_changed: Notify::new(),
            outfits_changed: Notify::new(),
            darts_records_changed: Notify::new(),
            arcade_changed: Notify::new(),
            claw_changed: Notify::new(),
            chores_changed: Notify::new(),
            radios_changed: Notify::new(),
            foosball_started: Notify::new(),
            boxing_started: Notify::new(),
            laser_started: Notify::new(),
            laser_records_changed: Notify::new(),
            shooting_changed: Notify::new(),
            shooting_records_changed: Notify::new(),
            casino_changed: Notify::new(),
            purses_changed: Notify::new(),
            trivia_started: Notify::new(),
            host_heard: Default::default(),
            race_changed: Notify::new(),
            clips_changed: Notify::new(),
            best_laps_changed: Notify::new(),
            climbs_changed: Notify::new(),
            whiteboard_changed: Notify::new(),
            paintings_changed: Notify::new(),
            ideas_changed: Notify::new(),
            resolutions_changed: Notify::new(),
            movie_nights_changed: Notify::new(),
            admin_id,
            chat_log_changed: Notify::new(),
            secrets_changed: Notify::new(),
        }
    }

    /// To save them: waits until there are changes
    pub async fn changed_darts_records(&self) -> darts::Records {
        self.darts_records_changed.notified().await;
        self.people.lock().darts.records.clone()
    }

    /// To save them: waits until there are changes, and gives them a bit of time to be complete
    pub async fn changed_bedrooms(&self) -> Bedrooms {
        self.bedrooms_changed.notified().await;
        tokio::time::sleep(SAVE_AFTER).await;
        self.people.lock().bedrooms.clone()
    }

    /// Same for what people wear
    pub async fn changed_outfits(&self) -> Outfits {
        self.outfits_changed.notified().await;
        tokio::time::sleep(SAVE_AFTER).await;
        self.people.lock().outfits.clone()
    }

    /// Whether a picture of theirs is expected now
    pub fn take_photo(&self, user_id: UserId) -> bool {
        let now = Instant::now();
        let photos = &mut self.people.lock().photos;
        let is_expected = photos.take(user_id, now);
        if is_expected {
            self.send(ToVisitor::PhotosChanged {
                photos: photos.view(now),
            });
        }
        is_expected
    }

    /// Who these visitors are, by connection
    pub fn members(&self, ids: &[u64]) -> Vec<DiscordProfile> {
        let people = self.people.lock();
        ids.iter()
            .filter_map(|id| people.visitors.get(id))
            .map(|visitor| visitor.member.clone())
            .collect()
    }

    /// Same for the high scores
    pub async fn changed_arcade(&self) -> Arcade {
        self.arcade_changed.notified().await;
        self.people.lock().arcade.clone()
    }

    /// Same for the plushies and the tries
    pub async fn changed_claw(&self) -> claw::Players {
        self.claw_changed.notified().await;
        self.people.lock().claw.players.clone()
    }

    /// To save them: waits until there are changes
    pub async fn changed_best_laps(&self) -> BestLaps {
        self.best_laps_changed.notified().await;
        self.people.lock().best_laps.clone()
    }

    /// Same for the times on the parkour
    pub async fn changed_climbs(&self) -> Climbs {
        self.climbs_changed.notified().await;
        self.people.lock().climbs.clone()
    }

    /// Same for the shooting range
    pub async fn changed_shooting_records(&self) -> shooting::Records {
        self.shooting_records_changed.notified().await;
        self.people.lock().shooting.records.clone()
    }

    /// Same for the laser tag
    pub async fn changed_laser_records(&self) -> laser_tag::Records {
        self.laser_records_changed.notified().await;
        self.people.lock().laser_tag.records.clone()
    }

    /// Same for the chips, and what people do with them
    pub async fn changed_purses(&self) -> Purses {
        self.purses_changed.notified().await;
        self.people.lock().casino.purses.clone()
    }

    /// Same for the board of ideas
    pub async fn changed_ideas(&self) -> Ideas {
        self.ideas_changed.notified().await;
        self.people.lock().ideas.clone()
    }

    /// Same for the board of resolutions
    pub async fn changed_resolutions(&self) -> Resolutions {
        self.resolutions_changed.notified().await;
        self.people.lock().resolutions.clone()
    }

    /// Same for the movie nights
    pub async fn changed_movie_nights(&self) -> MovieNights {
        self.movie_nights_changed.notified().await;
        self.people.lock().movie_nights.clone()
    }

    /// What there is to say on Discord by now. Also starts the films that have a link
    pub fn take_movie_posts(&self, now: u64) -> Vec<String> {
        let mut people = self.people.lock();
        let (posts, has_changed) = people.movie_nights.take_posts(now);
        if has_changed {
            self.movie_nights_changed.notify_one();
        }
        for film in people.movie_nights.take_films() {
            self.play_film(&mut people, film);
        }
        posts
    }

    /// In the cinema, instead of what's on. The stream of a member still goes first
    fn play_film(&self, people: &mut People, film: Film) {
        const CINEMA: usize = 0;
        let has_audience =
            people.stream.is_none() && !audience(&people.visitors, CINEMA).is_empty();
        let Screen { tv, clips, .. } = &mut people.screens[CINEMA];
        match film.link {
            Link::Twitch { channel } => {
                *tv = channel_name(&channel).map(|channel| Tv {
                    channel,
                    member: film.host,
                });
                self.send(ToVisitor::Tuned {
                    screen: CINEMA,
                    tv: tv.as_ref(),
                });
                clips.stop();
            }
            Link::Youtube { video } => clips.show_film(&film.host, &video, &film.title),
        }
        let now = Instant::now();
        clips.update(has_audience, now);
        self.clips_changed.notify_one();
        self.send(ToVisitor::ClipsChanged {
            screen: CINEMA,
            clips: clips.view(now),
        });
    }

    /// Same for the drawing
    pub async fn changed_whiteboard(&self) -> Whiteboard {
        self.whiteboard_changed.notified().await;
        tokio::time::sleep(SAVE_WHITEBOARD_AFTER).await;
        self.people.lock().whiteboard.clone()
    }

    /// Same for the ones of the easel
    pub async fn changed_paintings(&self) -> Paintings {
        self.paintings_changed.notified().await;
        tokio::time::sleep(SAVE_WHITEBOARD_AFTER).await;
        self.people.lock().paintings.clone()
    }

    /// Same for what was said
    pub async fn changed_chat_log(&self) -> ChatLog {
        self.chat_log_changed.notified().await;
        tokio::time::sleep(SAVE_AFTER).await;
        self.people.lock().chat_log.clone()
    }

    /// Everything that isn't saved right after it changes
    pub fn saved_later(&self) -> (Bedrooms, Outfits, Whiteboard, Paintings, ChatLog) {
        let people = self.people.lock();
        (
            people.bedrooms.clone(),
            people.outfits.clone(),
            people.whiteboard.clone(),
            people.paintings.clone(),
            people.chat_log.clone(),
        )
    }

    /// The butler tells who is there, if anyone, [`RESTART_WARNING`] before
    pub fn say_restarting(&self) -> bool {
        let is_anyone_there = !self.people.lock().visitors.is_empty();
        if is_anyone_there {
            self.say_as(Host::Butler, chat_log::RESTARTING);
        }
        is_anyone_there
    }

    /// Only when he said we'd be. Nobody is connected yet: they read it in the chat
    pub fn say_back(&self) {
        let is_expected = self.people.lock().chat_log.is_restarting();
        if is_expected {
            self.say_as(Host::Butler, chat_log::BACK);
        }
    }

    /// Same for who found what
    pub async fn changed_secrets(&self) -> Secrets {
        self.secrets_changed.notified().await;
        self.secrets()
    }

    pub fn secrets(&self) -> Secrets {
        self.people.lock().secrets.clone()
    }

    /// Someone says they found a secret. Returns what only they are told, if anything
    fn find_secret(&self, id: u64, member: &DiscordProfile, secret: u8) -> Option<Utf8Bytes> {
        /// They get a number each time
        const APPEALS: u8 = 10;
        let mut people = self.people.lock();
        let People {
            visitors,
            secrets,
            casino,
            ..
        } = &mut *people;
        let visitor = visitors.get_mut(&id)?;
        let now = Instant::now();
        if visitor
            .found_at
            .is_some_and(|at| now.duration_since(at) < FIND_EVERY)
        {
            return None;
        }
        visitor.found_at = Some(now);
        let still_for = now.duration_since(visitor.still.2);
        if let Some(rewards) = secrets.find(member.user_id, secret, still_for, secrets::now()) {
            let purses = &mut casino.purses;
            purses.open(member, claw::today());
            purses.give(member.user_id, secrets::CHIPS);
            for key in rewards {
                purses.reward(member.user_id, key);
            }
            self.purses_changed.notify_one();
            self.secrets_changed.notify_one();
            self.tell_purses(purses);
            self.send(ToVisitor::SecretFound { id });
        }
        (secret == APPEALS).then(|| {
            self.secrets_changed.notify_one();
            let number = secrets.appeal();
            ToVisitor::AppealDenied { number }.to_json()
        })
    }

    /// Moves races on when their time is up
    pub async fn run_races(&self) {
        loop {
            let until = self.people.lock().race.as_ref().map(Race::until);
            let changed = self.race_changed.notified();
            match until {
                Some(until) => {
                    _ = tokio::time::timeout_at(until.into(), changed).await;
                }
                None => changed.await,
            }
            let now = Instant::now();
            let mut people = self.people.lock();
            if people.race.as_ref().is_none_or(|race| now < race.until()) {
                continue;
            }
            people.race.take_if(|race| !race.next(now));
            self.send(ToVisitor::RaceChanged {
                race: people.race.as_ref().map(|race| race.view(now)),
            });
        }
    }

    /// Same for the rounds at the shooting range
    pub async fn run_shooting(&self) {
        loop {
            let until = self.people.lock().shooting.until();
            let changed = self.shooting_changed.notified();
            match until {
                Some(until) => {
                    _ = tokio::time::timeout_at(until.into(), changed).await;
                }
                None => changed.await,
            }
            let now = Instant::now();
            let shooting = &mut self.people.lock().shooting;
            if shooting.until().is_none_or(|until| now < until) {
                continue;
            }
            if shooting.next(now) {
                self.shooting_records_changed.notify_one();
            }
            self.send(ToVisitor::ShootingChanged {
                shooting: shooting.view(now),
            });
        }
    }

    /// Same for the tables of the casino
    pub async fn run_casino(&self) {
        loop {
            let until = self.people.lock().casino.until();
            let changed = self.casino_changed.notified();
            match until {
                Some(until) => {
                    _ = tokio::time::timeout_at(until.into(), changed).await;
                }
                None => changed.await,
            }
            let now = Instant::now();
            let casino = &mut self.people.lock().casino;
            if casino.until().is_none_or(|until| now < until) {
                continue;
            }
            casino.next(now);
            self.purses_changed.notify_one();
            self.tell_purses(&mut casino.purses);
            self.send(ToVisitor::CasinoChanged {
                casino: casino.view(now),
                spin: None,
            });
        }
    }

    /// Goes on to the next clip, or the next music, when one ends
    pub async fn run_clips(&self) {
        loop {
            let until = {
                let people = self.people.lock();
                let screens = people.screens.iter().map(|screen| &screen.clips);
                let all = screens.chain(people.jukeboxes.iter().map(|jukebox| &jukebox.music));
                all.filter_map(Clips::until).min()
            };
            let changed = self.clips_changed.notified();
            match until {
                Some(until) => {
                    _ = tokio::time::timeout_at(until.into(), changed).await;
                }
                None => changed.await,
            }
            let now = Instant::now();
            let people = &mut *self.people.lock();
            for (screen, Screen { clips, .. }) in people.screens.iter_mut().enumerate() {
                // Clips wait for the end of the stream
                let is_free = screen != 0 || people.stream.is_none();
                let has_audience = is_free && !audience(&people.visitors, screen).is_empty();
                if clips.update(has_audience, now) {
                    self.send(ToVisitor::ClipsChanged {
                        screen,
                        clips: clips.view(now),
                    });
                }
            }
            for (floor, jukebox) in people.jukeboxes.iter_mut().enumerate() {
                let has_audience = !people_on(&people.visitors, floor).is_empty();
                if jukebox.music.update(has_audience, now) {
                    self.send_jukebox(floor, jukebox, now);
                }
            }
        }
    }

    fn send_jukebox(&self, floor: usize, jukebox: &Jukebox, now: Instant) {
        self.send(ToVisitor::JukeboxChanged {
            floor,
            jukebox: jukebox.view(now),
        });
        if floor == HOUSE_FLOOR {
            self.send(ToVisitor::MusicChanged {
                music: jukebox.music.view(now),
            });
        }
    }

    /// By someone's search: they can be played now
    pub fn found_stations(&self, stations: &[Station]) {
        self.people.lock().stations.found(stations);
    }

    pub fn streamer(&self) -> Option<DiscordProfile> {
        self.people.lock().stream.clone()
    }

    pub fn set_stream(&self, stream: Option<DiscordProfile>) {
        let mut people = self.people.lock();
        people.stream = stream;
        self.send(ToVisitor::StreamChanged {
            stream: people.stream.as_ref(),
        });
        self.clips_changed.notify_one();
    }

    /// Someone wrote something close to `host`
    pub async fn host_heard(&self, host: Host) {
        self.host_heard[host as usize].notified().await;
    }

    /// What he has to say something about, `None` when that's nothing new
    pub fn ask_host(&self, host: Host) -> Option<Situation> {
        let people = &mut *self.people.lock();
        let transcript =
            people.listeners[host as usize].transcript(Instant::now(), claw::today())?;
        let screens = ["the TV of the cinema", "the TV of the studio"];
        let on_screens =
            people
                .screens
                .iter()
                .zip(screens)
                .filter_map(|(screen, name)| match screen.clips.title() {
                    Some(title) => Some(format!("A clip is on {name}: {title}")),
                    None => {
                        if let Some(tv) = &screen.tv {
                            return Some(format!("{} is on {name} (Twitch)", tv.channel));
                        }
                        let channel = screen.cable.as_ref()?.channel();
                        Some(format!("Cable is on {name}, the channel {channel}"))
                    }
                });
        let race = people.race.as_ref().filter(|race| race.is_racing());
        let asleep = people
            .visitors
            .values()
            .filter(|visitor| visitor.pose.rest.is_some())
            .map(|visitor| format!("{} is in bed", visitor.member.username));
        let news = [
            people
                .stream
                .as_ref()
                .map(|member| format!("{} streams live on the TV of the cinema", member.username)),
            {
                let Jukebox { music, radio } = &people.jukeboxes[HOUSE_FLOOR];
                let title = music.title().or_else(|| radio.name());
                title.map(|title| format!("The jukebox of the ground floor plays: {title}"))
            },
            people
                .karaoke
                .singer_name()
                .map(|name| format!("{name} is on the karaoke stage")),
            race.map(|_| "A go-kart race is on, in the arena".to_string()),
            people
                .bowling
                .iter()
                .any(bowling::Lane::is_playing)
                .then(|| "People are bowling, in the arena".to_string()),
            people
                .boxing
                .names()
                .map(|[a, b]| format!("{a} and {b} are boxing, in the arena")),
            people
                .shooting
                .is_shooting()
                .then(|| "People are at the shooting range, in the arena".to_string()),
            people
                .laser_tag
                .is_playing()
                .then(|| "A round of laser tag is on, in the arena".to_string()),
            people
                .casino
                .is_open()
                .then(|| "People gamble at the casino, in the arena".to_string()),
            people
                .trivia
                .is_some()
                .then(|| "The lore trivia is being played".to_string()),
            Some(people.orders.customers().join(", "))
                .filter(|names| !names.is_empty())
                .map(|names| {
                    format!("People waiting for food or champagne, the first one first: {names}")
                }),
        ];
        Some(Situation {
            host,
            nickname: (host == Host::Bossman).then(|| people.bot.username.clone()),
            transcript,
            people: people.visitors.values().map(|v| v.member.clone()).collect(),
            news: on_screens
                .chain(news.into_iter().flatten())
                .chain(asleep)
                .collect(),
        })
    }

    pub fn say_as(&self, host: Host, text: &str) {
        let people = &mut *self.people.lock();
        people.listeners[host as usize].say(text, Instant::now());
        let member = match host {
            Host::Butler => None,
            Host::Bossman => Some(people.bot.clone()),
            Host::Sal => Some(sal()),
        };
        let emojis = &Emojis::new();
        let said_at = people.chat_log.add(member, text, emojis, None, 0, None);
        self.chat_log_changed.notify_one();
        let sal = sal();
        self.send(match host {
            Host::Butler => ToVisitor::ButlerSaid { said_at, text },
            Host::Bossman => ToVisitor::BotSaid {
                said_at,
                message_id: None,
                member: &people.bot,
                text,
                emojis,
                pictures: 0,
                reply_to: None,
            },
            Host::Sal => ToVisitor::SalSaid {
                said_at,
                member: &sal,
                text,
            },
        });
    }

    pub async fn trivia_wanted(&self) {
        self.trivia_started.notified().await;
    }

    /// Until it's over. Right away without questions
    pub async fn play_trivia(&self, questions: Vec<house_trivia::Question>) {
        {
            let mut people = self.people.lock();
            people.is_trivia_wanted = false;
            people.trivia = Trivia::new(questions, Instant::now());
        }
        loop {
            let until = {
                let people = self.people.lock();
                let trivia = people.trivia.as_ref();
                self.send(ToVisitor::TriviaChanged {
                    trivia: trivia.map(|trivia| trivia.view(Instant::now())),
                });
                match trivia {
                    Some(trivia) => trivia.until(),
                    None => return,
                }
            };
            tokio::time::sleep_until(until.into()).await;
            let mut people = self.people.lock();
            let People {
                visitors, trivia, ..
            } = &mut *people;
            let on_floor = visitors
                .values()
                .filter(|visitor| visitor.pose.place.is_none())
                .filter_map(|visitor| {
                    let lane = house_trivia::lane_at(visitor.pose.x, visitor.pose.z)?;
                    Some((visitor.id, (visitor.member.clone(), lane)))
                })
                .collect();
            trivia.take_if(|trivia| !trivia.next(&on_floor, Instant::now()));
        }
    }

    /// Moves the ball while someone plays. Never returns
    pub async fn run_foosball(&self) {
        loop {
            // Someone may already have left again
            self.foosball_started.notified().await;
            let step = Duration::from_secs(1) / foosball::STEPS_PER_SECOND;
            let mut interval = tokio::time::interval(step);
            interval.set_missed_tick_behavior(MissedTickBehavior::Skip);
            for i in 0_u32.. {
                interval.tick().await;
                let mut people = self.people.lock();
                let foosball = &mut people.foosball;
                if !foosball.is_running() {
                    break;
                }
                let has_scored = foosball.step();
                if has_scored {
                    self.send(ToVisitor::FoosballChanged {
                        foosball: foosball.view(),
                    });
                }
                if i.is_multiple_of(foosball::SENT_EVERY) {
                    self.send(ToVisitor::FoosballMoved {
                        moment: foosball.moment(),
                    });
                }
            }
        }
    }

    /// Goes on for as long as a fight is on. Never returns
    pub async fn run_boxing(&self) {
        loop {
            self.boxing_started.notified().await;
            let step = Duration::from_secs(1) / boxing::STEPS_PER_SECOND;
            let mut interval = tokio::time::interval(step);
            interval.set_missed_tick_behavior(MissedTickBehavior::Skip);
            for i in 0_u32.. {
                interval.tick().await;
                let People {
                    boxing, visitors, ..
                } = &mut *self.people.lock();
                if !boxing.is_running() {
                    break;
                }
                let events = boxing.step(|id| {
                    let pose = &visitors.get(&id)?.pose;
                    pose.place.is_none().then_some([pose.x, pose.z])
                });
                if !events.is_empty() {
                    self.send(ToVisitor::BoxingMoves { events });
                }
                if i.is_multiple_of(boxing::SENT_EVERY) || !boxing.is_running() {
                    self.send(ToVisitor::BoxingChanged {
                        boxing: boxing.view(),
                    });
                }
            }
        }
    }

    /// Goes on for as long as someone is in the hall of the laser tag. Never returns
    pub async fn run_laser_tag(&self) {
        loop {
            self.laser_started.notified().await;
            let step = Duration::from_secs(1) / laser_tag::STEPS_PER_SECOND;
            let mut interval = tokio::time::interval(step);
            interval.set_missed_tick_behavior(MissedTickBehavior::Skip);
            for i in 0_u32.. {
                interval.tick().await;
                let People {
                    laser_tag,
                    visitors,
                    ..
                } = &mut *self.people.lock();
                if !laser_tag.is_running() {
                    break;
                }
                let step = laser_tag.step(|id| place_in_hall(visitors, id));
                if step.has_new_records {
                    self.laser_records_changed.notify_one();
                }
                if !step.shots.is_empty() {
                    self.send(ToVisitor::LaserBattleShots { shots: step.shots });
                }
                if step.has_changed {
                    self.send(ToVisitor::LaserBattleChanged {
                        laser_battle: laser_tag.view(),
                    });
                }
                if laser_tag.is_playing() && i.is_multiple_of(laser_tag::SENT_EVERY) {
                    self.send(ToVisitor::LaserBattleBots {
                        bots: laser_tag.bots(),
                        lights: laser_tag.lights(),
                    });
                }
            }
        }
    }

    fn play_laser_tag(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let People {
            laser_tag,
            visitors,
            ..
        } = people;
        let has_changed = match message {
            FromVisitor::JoinLaserTag => visitors.contains_key(&id) && laser_tag.join(id, member),
            FromVisitor::StartLaserTag => laser_tag.start(id),
            FromVisitor::ShootLaser {
                to,
                target,
                hits_base,
            } => {
                let at = place_in_hall(visitors, id);
                let shot = laser_tag.shoot(id, at, *to, *target, *hits_base);
                let has_changed = shot.as_ref().is_some_and(|shot| shot.has_changed);
                if let Some(shot) = shot {
                    self.send(ToVisitor::LaserBattleShots { shots: vec![shot] });
                }
                has_changed
            }
            FromVisitor::LeaveLaserTag | FromVisitor::Leave => laser_tag.leave(id),
            _ => false,
        };
        if has_changed {
            self.laser_started.notify_one();
            self.send(ToVisitor::LaserBattleChanged {
                laser_battle: laser_tag.view(),
            });
        }
    }

    fn fight(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let is_visitor = people.visitors.contains_key(&id);
        let People { boxing, bot, .. } = people;
        let has_changed = match message {
            FromVisitor::JoinBoxing => is_visitor && boxing.join(id, member),
            FromVisitor::FightBot => boxing.fight_bot(id, bot),
            FromVisitor::BoxingStance { stance } => {
                boxing.stand(id, *stance);
                false
            }
            FromVisitor::ThrowPunch { is_heavy } => {
                if let Some(event) = boxing.punch(id, *is_heavy) {
                    self.send(ToVisitor::BoxingMoves {
                        events: vec![event],
                    });
                }
                false
            }
            FromVisitor::GetUp => {
                boxing.get_up(id);
                false
            }
            FromVisitor::LeaveBoxing | FromVisitor::Leave => boxing.leave(id),
            _ => false,
        };
        if has_changed {
            self.boxing_started.notify_one();
            self.send(ToVisitor::BoxingChanged {
                boxing: boxing.view(),
            });
        }
    }

    /// What happens at the tables with balls
    fn play_at_tables(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let is_visitor = people.visitors.contains_key(&id);
        let People {
            billiards,
            bowling,
            foosball,
            ..
        } = people;
        let now = Instant::now();

        let mut shot = None;
        let has_changed = match message {
            FromVisitor::JoinBilliards => is_visitor && billiards.join(id, member, now),
            FromVisitor::ShootBilliards { direction, power } => {
                shot = billiards.shoot(id, *direction, *power, now);
                shot.is_some()
            }
            FromVisitor::SkipBilliardsTurn => billiards.skip(id, now),
            FromVisitor::NewBilliardsGame => billiards.new_game(id, now),
            FromVisitor::LeaveBilliards | FromVisitor::Leave => billiards.leave(id, now),
            _ => false,
        };
        if has_changed {
            self.send(ToVisitor::BilliardsChanged {
                shot,
                billiards: billiards.view(),
            });
        }

        let own_lane = bowling.iter().position(|lane| lane.has(id));
        let lane = match message {
            // One at a time
            FromVisitor::JoinBowling { lane } if own_lane.is_none() => Some(*lane),
            _ => own_lane,
        };
        if let Some((index, lane)) = lane.and_then(|i| Some((i, bowling.get_mut(i)?))) {
            let mut throw = None;
            let has_changed = match message {
                FromVisitor::JoinBowling { .. } => is_visitor && lane.join(id, member, now),
                FromVisitor::ThrowBowling {
                    from,
                    to,
                    power,
                    spin,
                } => {
                    let aim = bowling::Aim {
                        from: *from,
                        to: *to,
                        power: *power,
                        spin: *spin,
                    };
                    throw = lane.throw(id, aim, now);
                    throw.is_some()
                }
                FromVisitor::SkipBowlingTurn => lane.skip(id, now),
                FromVisitor::NewBowlingGame => lane.new_game(id, now),
                FromVisitor::LeaveBowling | FromVisitor::Leave => lane.leave(id, now),
                _ => false,
            };
            if has_changed {
                self.send(ToVisitor::BowlingChanged {
                    lane: index,
                    throw,
                    game: lane.view(),
                });
            }
        }

        let has_changed = match message {
            FromVisitor::JoinFoosball => is_visitor && foosball.join(id, member),
            FromVisitor::PlayFoosball { at, kicks } => {
                foosball.play(id, *at, *kicks);
                false
            }
            FromVisitor::NewFoosballGame => foosball.new_game(id),
            FromVisitor::LeaveFoosball | FromVisitor::Leave => foosball.leave(id),
            _ => false,
        };
        if has_changed {
            self.foosball_started.notify_one();
            self.send(ToVisitor::FoosballChanged {
                foosball: foosball.view(),
            });
        }
    }

    fn shoot(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let is_visitor = people.visitors.contains_key(&id);
        let shooting = &mut people.shooting;
        let now = Instant::now();
        let has_changed = match message {
            FromVisitor::JoinShooting => is_visitor && shooting.join(id, member, now),
            FromVisitor::StartShooting => shooting.start(id, now),
            FromVisitor::Shoot { at_ms, target, at } => {
                if let Some(shot) = shooting.shoot(id, (*at_ms, *target), *at, now) {
                    self.send(ToVisitor::RangeShot { shot });
                }
                false
            }
            FromVisitor::LeaveShooting | FromVisitor::Leave => shooting.leave(id),
            _ => false,
        };
        if has_changed {
            self.shooting_changed.notify_one();
            self.send(ToVisitor::ShootingChanged {
                shooting: shooting.view(now),
            });
        }
    }

    fn gamble(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let action = match message {
            FromVisitor::Casino { action } if people.visitors.contains_key(&id) => *action,
            FromVisitor::Leave => casino::Action::Leave,
            _ => return,
        };
        let casino = &mut people.casino;
        let now = Instant::now();
        if let Some(spin) = casino.act(id, member, action, claw::today(), now) {
            self.casino_changed.notify_one();
            self.purses_changed.notify_one();
            self.send(ToVisitor::CasinoChanged {
                casino: casino.view(now),
                spin,
            });
            self.tell_purses(&mut casino.purses);
        }
    }

    fn shop(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let FromVisitor::Mall { action } = message else {
            return;
        };
        let purses = &mut people.casino.purses;
        if !people.visitors.contains_key(&id) {
            return;
        }
        let Some(done) = purses.act(member, action.clone(), claw::today()) else {
            return;
        };
        self.purses_changed.notify_one();
        match done {
            Done::Bought(item) => self.send(ToVisitor::Bought { id, item }),
            Done::Drawn { capsule, is_new } => self.send(ToVisitor::CapsuleDrawn {
                id,
                user_id: member.user_id,
                capsule,
                is_new,
                capsules: purses.capsules(member.user_id),
            }),
            Done::Quietly => {}
        }
        self.tell_purses(purses);
    }

    /// For what's played outside of the casino. Whether they had enough
    pub fn take_chips(&self, member: &DiscordProfile, chips: u32) -> bool {
        let purses = &mut self.people.lock().casino.purses;
        purses.open(member, claw::today());
        let is_taken = purses.take(member.user_id, chips);
        self.purses_changed.notify_one();
        self.tell_purses(purses);
        is_taken
    }

    pub fn give_chips(&self, to: &[(UserId, u32)]) {
        let purses = &mut self.people.lock().casino.purses;
        for (user_id, chips) in to {
            purses.give(*user_id, *chips);
        }
        self.purses_changed.notify_one();
        self.tell_purses(purses);
    }

    fn tell_purses(&self, purses: &mut Purses) {
        let (user_ids, has_poster_changed) = purses.changes();
        for user_id in user_ids {
            self.send(ToVisitor::WalletChanged { user_id });
        }
        if has_poster_changed {
            self.send(ToVisitor::WantedChanged {
                wanted: purses.wanted(),
            });
        }
    }

    fn drive(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let People {
            visitors,
            race,
            best_laps,
            ..
        } = people;
        let now = Instant::now();
        if let FromVisitor::JoinRace { vehicle } = message
            && visitors.contains_key(&id)
            && race.as_ref().is_none_or(Race::is_over)
        {
            *race = Race::new(*vehicle, now);
        }
        let Some(race) = race else {
            return;
        };
        let has_changed = match message {
            FromVisitor::JoinRace { .. } => {
                visitors.contains_key(&id) && race.join(id, member, now)
            }
            FromVisitor::StartRace => race.start(id, now),
            FromVisitor::PassGate { gates } => race.pass_gate(id, *gates, now),
            FromVisitor::FinishLap { ms, path } => {
                let is_best = race.finish_lap(id, (*ms, path), best_laps, now);
                if is_best == Some(true) {
                    self.best_laps_changed.notify_one();
                    self.send(ToVisitor::BestLapsChanged {
                        best_laps: best_laps.view(),
                    });
                }
                is_best.is_some()
            }
            FromVisitor::ThrowItem { kind, x, z } => race.throw(id, *kind, (*x, *z), now),
            FromVisitor::HitItem { item } => race.hit(id, *item, now),
            FromVisitor::StopShell { shell, banana } => race.stop_shell(id, *shell, *banana),
            FromVisitor::LeaveRace | FromVisitor::Leave => race.leave(id, now),
            _ => false,
        };
        if has_changed {
            self.race_changed.notify_one();
            self.send(ToVisitor::RaceChanged {
                race: Some(race.view(now)),
            });
        }
    }

    fn serve(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let People {
            visitors,
            orders,
            secrets,
            chores,
            ..
        } = people;
        let now = Instant::now();
        let has_changed = match message {
            FromVisitor::OrderFood { dish, sauce, to } => {
                let to = to.unwrap_or(id);
                // Both have to be there
                let customer = visitors
                    .get(&to)
                    .filter(|_| visitors.contains_key(&id))
                    .map(|visitor| &visitor.member);
                let is_ordered = customer.is_some_and(|customer| {
                    orders.order((id, member), (to, customer), (*dish, *sauce), now)
                });
                if is_ordered && to == id {
                    secrets.ordered(member.user_id, *dish);
                }
                is_ordered
            }
            FromVisitor::TakeOrder => {
                let is_taken = orders.take(id, now).is_some();
                if is_taken && chores.add_plate() {
                    self.tell_chores(chores);
                }
                is_taken
            }
            FromVisitor::BinOrder { number } => orders.bin(*number, now).is_some(),
            FromVisitor::CancelOrder { number } => orders.cancel(id, *number, now),
            FromVisitor::Leave => orders.leave(id, now),
            _ => false,
        };
        if has_changed {
            self.send(ToVisitor::OrdersChanged {
                orders: orders.view(now),
            });
        }
    }

    fn tell_chores(&self, chores: &Chores) {
        self.chores_changed.notify_one();
        self.send(ToVisitor::ChoresChanged {
            chores: chores.view(),
        });
    }

    fn do_chores(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let People {
            visitors,
            chores,
            bedrooms,
            casino,
            ..
        } = people;
        let now = Instant::now();
        let visitor = visitors.get(&id);
        let has_changed = match message {
            FromVisitor::StartChore { chore } => visitor.is_some() && chores.start(id, *chore, now),
            FromVisitor::StopChore | FromVisitor::Leave => chores.stop(id),
            FromVisitor::LeaveBed { number } => {
                visitor.is_some_and(|visitor| visitor.pose.rest.is_some())
                    && bedrooms.get(*number).is_some()
                    && chores.mess_up(*number)
            }
            FromVisitor::FinishChore if visitor.is_some() => {
                let is_own = |number| {
                    let room = bedrooms.get(number);
                    room.is_some_and(|room| room.member.user_id == member.user_id)
                };
                let Some((chore, chips)) = chores.finish(id, member, is_own, now) else {
                    // They may have been too fast, or too late
                    return self.tell_chores(chores);
                };
                let made = match chore {
                    Chore::Bed { number } => (bedrooms.get(number))
                        .filter(|room| room.member.user_id != member.user_id)
                        .map(|_| number),
                    _ => None,
                };
                for number in made.map_or_else(Vec::new, |number| {
                    bedrooms.note_made_bed(member, number, unix_now())
                }) {
                    self.bedrooms_changed.notify_one();
                    self.send(ToVisitor::BedroomChanged {
                        number,
                        bedroom: bedrooms.get(number),
                    });
                }
                let purses = &mut casino.purses;
                purses.open(member, claw::today());
                purses.give(member.user_id, chips);
                self.purses_changed.notify_one();
                self.tell_purses(purses);
                self.chores_changed.notify_one();
                self.send(ToVisitor::ChoreDone {
                    id,
                    chore,
                    chips,
                    chores: chores.view(),
                });
                false
            }
            _ => false,
        };
        if has_changed {
            self.tell_chores(chores);
        }
    }

    /// They pile up by the clock
    pub async fn run_chores(&self) {
        loop {
            {
                let mut people = self.people.lock();
                let People {
                    chores, bedrooms, ..
                } = &mut *people;
                let rooms = bedrooms.all().keys().copied();
                if chores.pile_up(rooms, (unix_now(), Instant::now())) {
                    self.tell_chores(chores);
                }
            }
            tokio::time::sleep(PILE_UP_EVERY).await;
        }
    }

    /// To save them: waits until there are changes
    pub async fn changed_chores(&self) -> chores::Saved {
        self.chores_changed.notified().await;
        self.people.lock().chores.saved.clone()
    }

    /// Same for what the radios of the jukeboxes play
    pub async fn changed_radios(&self) -> Radios {
        self.radios_changed.notified().await;
        let people = self.people.lock();
        Radios((people.jukeboxes.iter().map(|jukebox| jukebox.radio.clone())).collect())
    }

    fn sing(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let People {
            visitors,
            karaoke,
            trivia,
            is_trivia_wanted,
            ..
        } = people;
        let now = Instant::now();
        let is_visitor = visitors.contains_key(&id);
        // One show at a time
        let is_trivia_on = trivia.is_some() || *is_trivia_wanted;
        if matches!(message, FromVisitor::StartTrivia)
            && is_visitor
            && !is_trivia_on
            && karaoke.is_idle()
        {
            *is_trivia_wanted = true;
            self.trivia_started.notify_one();
        }
        let has_changed = match message {
            FromVisitor::QueueKaraoke { video } => {
                is_visitor && !is_trivia_on && karaoke.queue(id, member, video, now)
            }
            FromVisitor::PlayKaraoke { at, is_playing } => karaoke.play(id, *at, *is_playing, now),
            FromVisitor::SkipKaraoke => is_visitor && karaoke.skip(now),
            FromVisitor::LeaveKaraoke | FromVisitor::Leave => karaoke.leave(id, now),
            FromVisitor::Emote { emote } => {
                let singer = karaoke.singer().and_then(|singer| visitors.get(&singer));
                let is_audience = visitors.get(&id).zip(singer).is_some_and(|(own, singer)| {
                    own.pose.is_within(STAGE_HEARING_DISTANCE, &singer.pose)
                });
                is_audience && karaoke.applaud(id, *emote, now)
            }
            _ => false,
        };
        if has_changed {
            self.send(ToVisitor::KaraokeChanged {
                karaoke: karaoke.view(now),
            });
        }
    }

    fn show_clips(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let People {
            visitors,
            screens,
            bedrooms,
            ..
        } = people;
        if !visitors.contains_key(&id) {
            return;
        }
        let screen = match message {
            FromVisitor::AddClip { screen, .. }
            | FromVisitor::VoteClip { screen, .. }
            | FromVisitor::RemoveClip { screen, .. }
            | FromVisitor::SkipClip { screen, .. }
            | FromVisitor::ClipLength { screen, .. }
            | FromVisitor::PlayClips { screen }
            | FromVisitor::StopClips { screen }
            | FromVisitor::Tune { screen, .. }
            | FromVisitor::TuneCable { screen, .. } => Some(*screen),
            FromVisitor::Move { pose } => pose.screen(),
            _ => None,
        };
        let Some((screen, Screen { tv, clips, cable })) =
            screen.and_then(|screen| Some((screen, screens.get_mut(screen)?)))
        else {
            return;
        };
        let now = Instant::now();
        let user_id = member.user_id;
        let Some(is_host) = is_host(bedrooms, screen, user_id) else {
            return;
        };
        let has_changed = match message {
            FromVisitor::Tune { .. }
            | FromVisitor::TuneCable { .. }
            | FromVisitor::PlayClips { .. }
            | FromVisitor::StopClips { .. }
                if !is_host =>
            {
                return;
            }
            FromVisitor::AddClip {
                site, video, title, ..
            } => clips.add(member, (*site, video), title, tv.is_none() && is_host),
            FromVisitor::VoteClip { clip, .. } => clips.vote(user_id, *clip),
            FromVisitor::RemoveClip { clip, .. } => clips.remove(user_id, *clip),
            FromVisitor::SkipClip { clip, .. } => {
                clips.skip(user_id, *clip, &audience(visitors, screen))
            }
            FromVisitor::ClipLength { clip, seconds, .. } => {
                // Nobody else has to know
                if clips.set_length(*clip, *seconds) {
                    self.clips_changed.notify_one();
                }
                false
            }
            FromVisitor::PlayClips { .. } => clips.start(),
            FromVisitor::StopClips { .. } => clips.stop(),
            // Another channel, or the TV is off
            FromVisitor::Tune { channel, .. } => {
                let channel_name = channel_name(channel);
                if channel_name.is_none() && !channel.is_empty() {
                    return;
                }
                *tv = channel_name.map(|channel| Tv {
                    channel,
                    member: member.clone(),
                });
                self.send(ToVisitor::Tuned {
                    screen,
                    tv: tv.as_ref(),
                });
                clips.stop()
            }
            FromVisitor::TuneCable { channel, .. } => {
                let picked = channel
                    .as_ref()
                    .map(|channel| Cable::picked(channel, member));
                // Not one of ours
                if matches!(picked, Some(None)) {
                    return;
                }
                *cable = picked.flatten();
                self.send(ToVisitor::CableTuned {
                    screen,
                    cable: cable.as_ref(),
                });
                // Turning it off doesn't touch the rest
                if cable.is_some() {
                    if tv.take().is_some() {
                        self.send(ToVisitor::Tuned { screen, tv: None });
                    }
                    clips.stop()
                } else {
                    false
                }
            }
            FromVisitor::Move { .. } => false,
            _ => return,
        };
        // They sit there then, but their pose isn't kept yet
        let sits_down = matches!(message, FromVisitor::Move { .. });
        let has_audience = sits_down || !audience(visitors, screen).is_empty();
        if clips.update(has_audience, now) || has_changed {
            self.clips_changed.notify_one();
            self.send(ToVisitor::ClipsChanged {
                screen,
                clips: clips.view(now),
            });
        }
    }

    fn play_music(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let People {
            visitors,
            jukeboxes,
            stations,
            ..
        } = people;
        let Some(visitor) = visitors.get_mut(&id) else {
            return;
        };
        if let FromVisitor::HearFloor { floor } = message {
            visitor.floor = (*floor).min(jukeboxes.len() - 1);
        }
        let floor = visitor.floor;
        let jukebox = &mut jukeboxes[floor];
        let Jukebox { music, radio } = jukebox;
        let user_id = member.user_id;
        let has_changed = match message {
            FromVisitor::AddMusic { video, title } => {
                music.add(member, (clips::Site::Youtube, video), title, true)
            }
            FromVisitor::VoteMusic { clip } => music.vote(user_id, *clip),
            FromVisitor::RemoveMusic { clip } => music.remove(user_id, *clip),
            FromVisitor::SkipMusic { clip } => {
                music.skip(user_id, *clip, &people_on(visitors, floor))
            }
            FromVisitor::MusicLength { clip, seconds } => {
                // Nobody else has to know
                if music.set_length(*clip, *seconds) {
                    self.clips_changed.notify_one();
                }
                false
            }
            FromVisitor::TuneRadio { station } => {
                let has_changed = radio.tune(stations, member, station.as_deref());
                if has_changed {
                    self.radios_changed.notify_one();
                }
                if has_changed && floor == HOUSE_FLOOR {
                    self.send(ToVisitor::RadioChanged {
                        radio: stations.view(radio),
                    });
                }
                has_changed
            }
            // What was left in the queue goes on when someone comes, also of older pages
            FromVisitor::HearFloor { .. } | FromVisitor::Move { .. } => false,
            _ => return,
        };
        let now = Instant::now();
        if music.update(true, now) || has_changed {
            self.clips_changed.notify_one();
            self.send_jukebox(floor, jukebox, now);
        }
    }

    fn draw(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let People {
            visitors,
            whiteboard,
            ..
        } = people;
        if !visitors.contains_key(&id) {
            return;
        }
        match message {
            FromVisitor::Draw { line } => {
                let Some((drawn, gone)) = whiteboard.draw(id, member, line) else {
                    return;
                };
                self.send(ToVisitor::Drawn { drawn });
                if !gone.is_empty() {
                    self.send(ToVisitor::Erased { ids: gone });
                }
            }
            FromVisitor::UndoDrawing => {
                let Some(stroke) = whiteboard.undo(member.user_id) else {
                    return;
                };
                self.send(ToVisitor::Erased { ids: vec![stroke] });
            }
            FromVisitor::WipeWhiteboard { .. } | FromVisitor::BringBackDrawing => {
                let has_changed = match message {
                    FromVisitor::WipeWhiteboard { by } => whiteboard.wipe(*by),
                    _ => whiteboard.bring_back(),
                };
                if !has_changed {
                    return;
                }
                self.send(ToVisitor::WhiteboardChanged);
            }
            _ => return,
        }
        self.whiteboard_changed.notify_one();
    }

    fn paint(&self, id: u64, member: &DiscordProfile, message: &FromVisitor, people: &mut People) {
        let People {
            visitors,
            paintings,
            ..
        } = people;
        if !visitors.contains_key(&id) {
            return;
        }
        let user_id = member.user_id;
        // Of the list
        let has_changed = match message {
            FromVisitor::AddPainting => paintings.add(member),
            FromVisitor::RemovePainting { painting } => paintings.remove(*painting, user_id),
            FromVisitor::OpenPainting { painting } => paintings.open(id, user_id, *painting),
            FromVisitor::Leave => paintings.open(id, user_id, None),
            &FromVisitor::Paint { painting, ref line } => {
                let Some((drawn, gone, is_first)) = paintings.draw(id, member, painting, line)
                else {
                    return;
                };
                self.send(ToVisitor::Painted { painting, drawn });
                if !gone.is_empty() {
                    self.send(ToVisitor::PaintErased {
                        painting,
                        ids: gone,
                    });
                }
                is_first
            }
            &FromVisitor::UndoPainting { painting } => {
                let Some((stroke, is_empty)) = paintings.undo(user_id, painting) else {
                    return;
                };
                let ids = vec![stroke];
                self.send(ToVisitor::PaintErased { painting, ids });
                is_empty
            }
            &(FromVisitor::WipePainting { painting }
            | FromVisitor::BringBackPainting { painting }) => {
                let has_changed = match message {
                    FromVisitor::WipePainting { .. } => paintings.wipe(user_id, painting),
                    _ => paintings.bring_back(user_id, painting),
                };
                if has_changed {
                    self.send(ToVisitor::PaintingChanged { painting });
                }
                has_changed
            }
            _ => return,
        };
        if has_changed {
            self.send(ToVisitor::PaintingsChanged {
                paintings: paintings.view(),
            });
        }
        self.paintings_changed.notify_one();
    }

    fn plan_movies(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let nights = &mut people.movie_nights;
        let (user_id, now) = (member.user_id, unix_now());
        let is_admin = user_id == self.admin_id;
        // Only once they're in the house
        if !people.visitors.contains_key(&id) {
            return;
        }
        let has_changed = match message {
            FromVisitor::PlanMovieNight { plan } => nights.plan(member, plan, now),
            FromVisitor::ChangeMovieNight { night, plan } => {
                nights.change(user_id, is_admin, *night, plan, now)
            }
            FromVisitor::CancelMovieNight { night } => {
                nights.cancel(user_id, is_admin, *night, now)
            }
            FromVisitor::HoldTicket { night, is_held } => {
                nights.hold_ticket(member, *night, *is_held)
            }
            _ => return,
        };
        if has_changed {
            self.movie_nights_changed.notify_one();
            self.send(ToVisitor::MovieNightsChanged {
                movie_nights: nights.all(now),
            });
        }
    }

    fn hear_idea(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let People {
            visitors, ideas, ..
        } = people;
        let (user_id, now) = (member.user_id, ideas::now());
        let is_admin = user_id == self.admin_id;
        let changed = match message {
            FromVisitor::SuggestIdea { text } if visitors.contains_key(&id) => {
                ideas.suggest(member, text, now)
            }
            FromVisitor::VoteIdea { idea, is_wanted } => ideas.vote(user_id, *idea, *is_wanted),
            FromVisitor::AnswerIdea { idea, status, note } if is_admin => {
                ideas.answer(*idea, *status, note, now)
            }
            FromVisitor::RemoveIdea { idea } => {
                if ideas.remove(user_id, is_admin, *idea) {
                    self.ideas_changed.notify_one();
                    self.send(ToVisitor::IdeaChanged {
                        id: *idea,
                        idea: None,
                    });
                }
                return;
            }
            _ => return,
        };
        if let Some(idea) = changed {
            self.ideas_changed.notify_one();
            self.send(ToVisitor::IdeaChanged {
                id: idea.id,
                idea: Some(idea),
            });
        }
    }

    fn hear_resolution(
        &self,
        id: u64,
        member: &DiscordProfile,
        message: &FromVisitor,
        people: &mut People,
    ) {
        let resolutions = &mut people.resolutions;
        let (user_id, resolution) = match message {
            FromVisitor::WriteResolution { text } if people.visitors.contains_key(&id) => {
                let Some(resolution) = resolutions.write(member, text) else {
                    return;
                };
                (member.user_id, Some(resolution))
            }
            FromVisitor::RemoveResolution { user_id: of }
                if (*of == member.user_id || member.user_id == self.admin_id)
                    && resolutions.remove(*of) =>
            {
                (*of, None)
            }
            _ => return,
        };
        self.resolutions_changed.notify_one();
        self.send(ToVisitor::ResolutionChanged {
            user_id,
            resolution,
        });
    }

    fn whiteboard(&self) -> Utf8Bytes {
        let people = self.people.lock();
        let whiteboard = people.whiteboard.view();
        ToVisitor::Whiteboard { whiteboard }.to_json()
    }

    fn painting(&self, painting: u32) -> Option<Utf8Bytes> {
        let people = self.people.lock();
        let whiteboard = people.paintings.board(painting)?;
        let all = ToVisitor::Painting {
            painting,
            whiteboard,
        };
        Some(all.to_json())
    }

    pub fn slop_off_changed(&self) {
        self.send(ToVisitor::SlopOffChanged);
    }

    pub fn slop_prompted(&self, line: &slop_prompt::Line) {
        self.send(ToVisitor::SlopPrompted { line });
    }

    pub fn slop_thrown(&self, by: UserId, entry: UserId, kind: usize, count: u32) {
        self.send(ToVisitor::SlopThrown {
            by,
            entry,
            kind,
            count,
        });
    }

    pub fn lore_changed(&self) {
        self.send(ToVisitor::LoreChanged);
    }

    /// Pages get them when they connect, then when they change
    pub fn set_events(&self, events: Vec<DiscordEvent>) {
        let mut people = self.people.lock();
        if people.events.as_ref() != Some(&events) {
            self.send(ToVisitor::EventsChanged { events: &events });
            people.events = Some(events);
        }
    }

    pub fn set_emojis(&self, emojis: Emojis) {
        let mut people = self.people.lock();
        if people.emojis != emojis {
            self.send(ToVisitor::EmojisChanged { emojis: &emojis });
            people.emojis = emojis;
        }
    }

    /// `text` is what [`discord_text`] makes of the message, `emojis` what [`discord_emojis`] does
    pub fn discord_said(
        &self,
        message_id: MessageId,
        member: DiscordProfile,
        text: &str,
        emojis: &Emojis,
        pictures: usize,
        reply_to: Option<&str>,
    ) {
        let mut people = self.people.lock();
        let said_at = people.chat_log.add(
            Some(member.clone()),
            text,
            emojis,
            Some(message_id),
            pictures,
            reply_to,
        );
        self.chat_log_changed.notify_one();
        self.send(ToVisitor::DiscordSaid {
            said_at,
            message_id,
            lounger: people.lounge(member, Instant::now()),
            text,
            emojis,
            pictures,
            reply_to,
        });
    }

    /// `bot` is how it looks now: its name and avatar change with its personality
    pub fn bot_said(
        &self,
        message_id: MessageId,
        bot: DiscordProfile,
        text: &str,
        emojis: &Emojis,
        pictures: usize,
        reply_to: Option<&str>,
    ) {
        let mut people = self.people.lock();
        let said_at = people.chat_log.add(
            Some(bot.clone()),
            text,
            emojis,
            Some(message_id),
            pictures,
            reply_to,
        );
        self.chat_log_changed.notify_one();
        people.bot = bot;
        self.send(ToVisitor::BotSaid {
            said_at,
            message_id: Some(message_id),
            member: &people.bot,
            text,
            emojis,
            pictures,
            reply_to,
        });
    }

    pub fn discord_deleted(&self, message_id: MessageId) {
        let mut people = self.people.lock();
        if people.chat_log.delete(message_id) {
            self.chat_log_changed.notify_one();
        }
        self.send(ToVisitor::DiscordDeleted { message_id });
    }

    fn wallet(&self, user_id: UserId) -> Utf8Bytes {
        let people = self.people.lock();
        let wallet = people.casino.purses.wallet(user_id);
        ToVisitor::Wallet { wallet }.to_json()
    }

    fn own_laps(&self, user_id: UserId) -> Utf8Bytes {
        let people = self.people.lock();
        let laps = people.best_laps.of(user_id);
        ToVisitor::OwnLaps { laps }.to_json()
    }

    /// Its name now, which changes with its personality
    pub fn bot_name(&self) -> String {
        self.people.lock().bot.username.clone()
    }

    /// Whether it's in the chat, with some
    pub fn has_pictures(&self, message_id: MessageId) -> bool {
        self.people.lock().chat_log.has_pictures(message_id)
    }

    fn chat_log(&self) -> Utf8Bytes {
        let mut people = self.people.lock();
        let lines = people.chat_log.lines();
        ToVisitor::ChatLog { lines }.to_json()
    }

    fn send(&self, message: ToVisitor) {
        // Fails when nobody is connected
        self.messages.send(message.to_json()).ok();
    }

    /// What `id` has to know, and everything that happens after it
    fn join(&self, id: u64) -> (Utf8Bytes, broadcast::Receiver<Utf8Bytes>) {
        let people = self.people.lock();
        let now = Instant::now();
        let everyone = ToVisitor::Everyone {
            your_id: id,
            bot: &people.bot,
            emojis: &people.emojis,
            visitors: people.visitors.values().collect(),
            lounge: people.lounge.iter().filter(|l| l.until > now).collect(),
            screens: people
                .screens
                .iter()
                .map(|Screen { tv, clips, cable }| ScreenView {
                    tv: tv.as_ref(),
                    clips: clips.view(now),
                    cable: cable.as_ref(),
                })
                .collect(),
            stream: people.stream.as_ref(),
            can_share_screen: true,
            tv: people.screens[0].tv.as_ref(),
            bedrooms: people.bedrooms.all(),
            outfits: &people.outfits,
            photos: people.photos.view(now),
            darts: people.darts.view(),
            arcade: people.arcade.high_scores(),
            billiards: people.billiards.view(),
            bowling: people.bowling.iter().map(bowling::Lane::view).collect(),
            foosball: people.foosball.view(),
            boxing: people.boxing.view(),
            laser_battle: people.laser_tag.view(),
            claw: people.claw.view(),
            chores: people.chores.view(),
            clips: people.screens[0].clips.view(now),
            jukeboxes: (people.jukeboxes.iter())
                .map(|jukebox| jukebox.view(now))
                .collect(),
            music: people.jukeboxes[HOUSE_FLOOR].music.view(now),
            radio: (people.stations).view(&people.jukeboxes[HOUSE_FLOOR].radio),
            karaoke: people.karaoke.view(now),
            trivia: people.trivia.as_ref().map(|trivia| trivia.view(now)),
            has_touches: true,
            touches: Touch::ALL,
            race: people.race.as_ref().map(|race| race.view(now)),
            shooting: people.shooting.view(now),
            casino: people.casino.view(now),
            mall: people.casino.purses.view(),
            best_laps: people.best_laps.view(),
            climbs: people.climbs.view(),
            orders: people.orders.view(now),
            hosts: Host::ALL,
            has_butler: true,
            has_whiteboard: true,
            paintings: people.paintings.view(),
            ideas: people.ideas.all(ideas::now()),
            resolutions: people.resolutions.all(),
            movie_nights: people.movie_nights.all(unix_now()),
            has_chat_log: true,
            has_secrets: true,
            has_film_links: true,
            pets: people.pets.view(now),
            cookbook: people.cookbook,
            events: people.events.as_deref(),
            mood: people.mood,
            train_shift: people.train_shift,
            instruments: &people.instruments,
        };
        (everyone.to_json(), self.messages.subscribe())
    }

    fn receive(&self, id: u64, member: &DiscordProfile, mut message: FromVisitor) {
        let mut people = self.people.lock();
        if let FromVisitor::Move { pose } = &mut message {
            let purses = &people.casino.purses;
            pose.accessories = purses.allowed_accessories(member.user_id, pose.accessories);
        }
        self.play_at_tables(id, member, &message, &mut people);
        self.sing(id, member, &message, &mut people);
        self.show_clips(id, member, &message, &mut people);
        self.play_music(id, member, &message, &mut people);
        self.fight(id, member, &message, &mut people);
        self.shoot(id, member, &message, &mut people);
        self.play_laser_tag(id, member, &message, &mut people);
        self.gamble(id, member, &message, &mut people);
        self.shop(id, member, &message, &mut people);
        self.drive(id, member, &message, &mut people);
        self.serve(id, member, &message, &mut people);
        self.do_chores(id, member, &message, &mut people);
        self.draw(id, member, &message, &mut people);
        self.paint(id, member, &message, &mut people);
        self.hear_idea(id, member, &message, &mut people);
        self.hear_resolution(id, member, &message, &mut people);
        self.plan_movies(id, member, &message, &mut people);
        let People {
            visitors,
            screens,
            bedrooms,
            outfits,
            photos,
            darts,
            arcade,
            climbs,
            claw,
            pets,
            cookbook,
            mood: shown_mood,
            train_shift,
            instruments,
            listeners,
            chat_log,
            casino,
            secrets,
            emojis,
            ..
        } = &mut *people;
        let changed_bedrooms = match message {
            FromVisitor::ClaimBedroom { number } if visitors.contains_key(&id) => {
                bedrooms.claim(member, number)
            }
            FromVisitor::GiveUpBedroom => bedrooms.give_up(member.user_id),
            FromVisitor::DecorateBedroom {
                ref name,
                ref choices,
                ref pictures,
            } if casino.purses.can_decorate(member.user_id, choices) => {
                bedrooms.decorate(member.user_id, name, choices.clone(), pictures.clone())
            }
            FromVisitor::WriteNote {
                number,
                ref text,
                present,
            } if visitors.contains_key(&id) => {
                let since_1970 = SystemTime::now().duration_since(UNIX_EPOCH);
                let at = since_1970.unwrap_or_default().as_secs();
                bedrooms.write_note(member, number, text, present, at)
            }
            FromVisitor::RemoveNote { number, note } => {
                bedrooms.remove_note(member.user_id, number, note)
            }
            FromVisitor::ReadGuestbook => bedrooms.read_guestbook(member.user_id),
            // They enter
            FromVisitor::Move { .. } if !visitors.contains_key(&id) => {
                bedrooms.update_member(member)
            }
            _ => Vec::new(),
        };
        for number in &changed_bedrooms {
            self.send(ToVisitor::BedroomChanged {
                number: *number,
                bedroom: bedrooms.get(*number),
            });
            // Whoever comes next starts with their own TV
            let screen = FIRST_BEDROOM_SCREEN + usize::from(*number);
            if bedrooms.get(*number).is_none() {
                screens[screen] = Screen::default();
                self.send(ToVisitor::Tuned { screen, tv: None });
                self.send(ToVisitor::CableTuned {
                    screen,
                    cable: None,
                });
                self.send(ToVisitor::ClipsChanged {
                    screen,
                    clips: screens[screen].clips.view(Instant::now()),
                });
            }
        }
        if !changed_bedrooms.is_empty() {
            self.bedrooms_changed.notify_one();
        }

        if let FromVisitor::Dress { outfit } = &message
            && visitors.contains_key(&id)
            && casino.purses.can_wear(member.user_id, outfit)
            && outfits.wear(member.user_id, outfit)
        {
            self.send(ToVisitor::OutfitChanged {
                user_id: member.user_id,
                outfit,
            });
            self.outfits_changed.notify_one();
        }

        let now = Instant::now();
        let have_photos_changed = match message {
            FromVisitor::TakePhoto { tripod } => {
                visitors.contains_key(&id) && photos.start(id, member, tripod, now)
            }
            FromVisitor::Leave => photos.leave(id),
            _ => false,
        };
        if have_photos_changed {
            self.send(ToVisitor::PhotosChanged {
                photos: photos.view(now),
            });
        }

        let have_darts_changed = match message {
            FromVisitor::JoinDarts => visitors.contains_key(&id) && darts.join(id, member, now),
            FromVisitor::ThrowDart { x, y } => darts.throw(id, x, y, now),
            FromVisitor::SkipDartsTurn => darts.skip(id, now),
            FromVisitor::NewDartsGame => darts.new_game(id, now),
            FromVisitor::LeaveDarts | FromVisitor::Leave => darts.leave(id, now),
            _ => false,
        };
        if have_darts_changed {
            let view = darts.view();
            if view.has_winner() {
                self.darts_records_changed.notify_one();
            }
            self.send(ToVisitor::DartsChanged { darts: view });
        }

        match message {
            FromVisitor::Move { pose } => match visitors.get_mut(&id) {
                Some(visitor) => {
                    let (x, z, _) = visitor.still;
                    if (pose.x - x).hypot(pose.z - z) > STILL_DISTANCE {
                        visitor.still = (pose.x, pose.z, now);
                    }
                    visitor.pose = pose;
                    self.send(ToVisitor::Moved {
                        id,
                        pose: &visitor.pose,
                    });
                }
                None => {
                    if secrets.enter(member, secrets::now()) {
                        self.secrets_changed.notify_one();
                    }
                    let member = member.clone();
                    let visitor = Visitor {
                        id,
                        member,
                        still: (pose.x, pose.z, now),
                        floor: HOUSE_FLOOR,
                        pose,
                        touched_at: None,
                        rang_at: None,
                        found_at: None,
                    };
                    self.send(ToVisitor::Entered { visitor: &visitor });
                    visitors.insert(id, visitor);
                }
            },
            FromVisitor::Emote { emote } => {
                if visitors.contains_key(&id) {
                    self.send(ToVisitor::Emoted { id, emote });
                }
            }
            FromVisitor::Touch { target, touch } => {
                let target_pose = visitors.get(&target).map(|visitor| visitor.pose.clone());
                let Some((visitor, target_pose)) = visitors.get_mut(&id).zip(target_pose) else {
                    return;
                };
                let is_ready = visitor
                    .touched_at
                    .is_none_or(|at| now.duration_since(at) >= TOUCH_EVERY);
                let can_be_touched = touch != Touch::TuckIn || target_pose.rest.is_some();
                let is_close = visitor.pose.is_within(TOUCH_DISTANCE, &target_pose);
                if id != target && is_ready && can_be_touched && is_close {
                    visitor.touched_at = Some(now);
                    self.send(ToVisitor::Touched { id, target, touch });
                }
            }
            FromVisitor::RingDoorbell { number } => {
                let Some(visitor) = visitors.get_mut(&id) else {
                    return;
                };
                let is_ready = visitor
                    .rang_at
                    .is_none_or(|at| now.duration_since(at) >= RING_EVERY);
                if is_ready && bedrooms.get(number).is_some() {
                    visitor.rang_at = Some(now);
                    self.send(ToVisitor::DoorbellRang { number, id });
                }
            }
            FromVisitor::Say {
                text,
                host,
                is_near_butler,
            } => {
                // One line, whatever was sent
                let text = text.split_whitespace().join(" ");
                let is_sendable = !text.is_empty() && text.chars().count() <= MAX_CHAT_CHARS;
                if is_sendable && visitors.contains_key(&id) {
                    // Pages have the ones of our server, but maybe not all of the others
                    let emojis = others_in(&text, emojis);
                    let said_at = chat_log.add(Some(member.clone()), &text, &emojis, None, 0, None);
                    self.chat_log_changed.notify_one();
                    self.send(ToVisitor::Said {
                        said_at,
                        id,
                        text: &text,
                        emojis: &emojis,
                    });
                    if let Some(host) = host.or(is_near_butler.then_some(Host::Butler)) {
                        listeners[host as usize].hear(&member.username, &text, Instant::now());
                        self.host_heard[host as usize].notify_one();
                    }
                }
            }
            FromVisitor::FinishClimb {
                course,
                ms,
                is_clean,
                resets,
            } => {
                let resets = resets.unwrap_or(if is_clean { 0 } else { 1 });
                if visitors.contains_key(&id) && climbs.add(member, course, ms, resets) {
                    self.climbs_changed.notify_one();
                    self.send(ToVisitor::ClimbsChanged {
                        climbs: climbs.view(),
                    });
                }
            }
            FromVisitor::ArcadeScore { game, score } => {
                if visitors.contains_key(&id) && arcade.add(member, game, score) {
                    self.arcade_changed.notify_one();
                    self.send(ToVisitor::ArcadeChanged {
                        arcade: arcade.high_scores(),
                    });
                }
            }
            FromVisitor::DropClaw {
                x,
                z,
                prize,
                accuracy,
            } => {
                let is_valid = visitors.contains_key(&id) && x.is_finite() && z.is_finite();
                let is_won = is_valid
                    .then(|| {
                        claw.drop(member.user_id, prize.as_ref(), accuracy, claw::today(), now)
                    })
                    .flatten();
                if let Some(is_won) = is_won {
                    self.claw_changed.notify_one();
                    self.send(ToVisitor::ClawDropped {
                        id,
                        x: x.clamp(-1.0, 1.0),
                        z: z.clamp(-1.0, 1.0),
                        prize: prize.as_ref(),
                        is_won,
                        claw: claw.view(),
                    });
                }
            }
            FromVisitor::StartChore { .. }
            | FromVisitor::StopChore
            | FromVisitor::FinishChore
            | FromVisitor::LeaveBed { .. }
            | FromVisitor::ClaimBedroom { .. }
            | FromVisitor::GiveUpBedroom
            | FromVisitor::DecorateBedroom { .. }
            | FromVisitor::WriteNote { .. }
            | FromVisitor::RemoveNote { .. }
            | FromVisitor::ReadGuestbook
            | FromVisitor::Dress { .. }
            | FromVisitor::TakePhoto { .. }
            | FromVisitor::JoinDarts
            | FromVisitor::ThrowDart { .. }
            | FromVisitor::SkipDartsTurn
            | FromVisitor::NewDartsGame
            | FromVisitor::LeaveDarts
            | FromVisitor::JoinBilliards
            | FromVisitor::ShootBilliards { .. }
            | FromVisitor::SkipBilliardsTurn
            | FromVisitor::NewBilliardsGame
            | FromVisitor::LeaveBilliards
            | FromVisitor::JoinBowling { .. }
            | FromVisitor::ThrowBowling { .. }
            | FromVisitor::SkipBowlingTurn
            | FromVisitor::NewBowlingGame
            | FromVisitor::LeaveBowling
            | FromVisitor::JoinFoosball
            | FromVisitor::PlayFoosball { .. }
            | FromVisitor::NewFoosballGame
            | FromVisitor::LeaveFoosball
            | FromVisitor::JoinBoxing
            | FromVisitor::FightBot
            | FromVisitor::BoxingStance { .. }
            | FromVisitor::ThrowPunch { .. }
            | FromVisitor::GetUp
            | FromVisitor::LeaveBoxing
            | FromVisitor::JoinShooting
            | FromVisitor::StartShooting
            | FromVisitor::Shoot { .. }
            | FromVisitor::LeaveShooting
            | FromVisitor::JoinLaserTag
            | FromVisitor::StartLaserTag
            | FromVisitor::ShootLaser { .. }
            | FromVisitor::LeaveLaserTag
            | FromVisitor::Casino { .. }
            | FromVisitor::QueueKaraoke { .. }
            | FromVisitor::PlayKaraoke { .. }
            | FromVisitor::SkipKaraoke
            | FromVisitor::LeaveKaraoke
            | FromVisitor::AddClip { .. }
            | FromVisitor::VoteClip { .. }
            | FromVisitor::RemoveClip { .. }
            | FromVisitor::SkipClip { .. }
            | FromVisitor::ClipLength { .. }
            | FromVisitor::PlayClips { .. }
            | FromVisitor::Tune { .. }
            | FromVisitor::TuneCable { .. }
            | FromVisitor::StopClips { .. }
            | FromVisitor::HearFloor { .. }
            | FromVisitor::AddMusic { .. }
            | FromVisitor::VoteMusic { .. }
            | FromVisitor::RemoveMusic { .. }
            | FromVisitor::SkipMusic { .. }
            | FromVisitor::MusicLength { .. }
            | FromVisitor::TuneRadio { .. }
            | FromVisitor::StartTrivia
            | FromVisitor::JoinRace { .. }
            | FromVisitor::StartRace
            | FromVisitor::PassGate { .. }
            | FromVisitor::FinishLap { .. }
            | FromVisitor::ThrowItem { .. }
            | FromVisitor::HitItem { .. }
            | FromVisitor::StopShell { .. }
            | FromVisitor::LeaveRace
            | FromVisitor::OrderFood { .. }
            | FromVisitor::TakeOrder
            | FromVisitor::CancelOrder { .. }
            | FromVisitor::BinOrder { .. }
            | FromVisitor::ShowWhiteboard
            | FromVisitor::PlanMovieNight { .. }
            | FromVisitor::ChangeMovieNight { .. }
            | FromVisitor::CancelMovieNight { .. }
            | FromVisitor::HoldTicket { .. }
            | FromVisitor::SuggestIdea { .. }
            | FromVisitor::RemoveIdea { .. }
            | FromVisitor::VoteIdea { .. }
            | FromVisitor::AnswerIdea { .. }
            | FromVisitor::WriteResolution { .. }
            | FromVisitor::RemoveResolution { .. }
            | FromVisitor::ShowChatLog
            | FromVisitor::ShowWallet
            | FromVisitor::FindSecret { .. }
            | FromVisitor::Mall { .. }
            | FromVisitor::Draw { .. }
            | FromVisitor::UndoDrawing
            | FromVisitor::WipeWhiteboard { .. }
            | FromVisitor::BringBackDrawing
            | FromVisitor::ShowPainting { .. }
            | FromVisitor::AddPainting
            | FromVisitor::RemovePainting { .. }
            | FromVisitor::OpenPainting { .. }
            | FromVisitor::Paint { .. }
            | FromVisitor::UndoPainting { .. }
            | FromVisitor::WipePainting { .. }
            | FromVisitor::BringBackPainting { .. } => {}
            FromVisitor::Pet { pet } => {
                if visitors.contains_key(&id) && pets.pet(pet, id, Instant::now()) {
                    self.send(ToVisitor::Petted { pet, id });
                }
            }
            FromVisitor::OpenCookbook { post } => {
                if visitors.contains_key(&id) && *cookbook != Some(post) {
                    *cookbook = Some(post);
                    self.send(ToVisitor::CookbookOpened { post });
                }
            }
            FromVisitor::SetMood { mood } => {
                if visitors.contains_key(&id) && mood < MOODS && *shown_mood != mood {
                    *shown_mood = mood;
                    self.send(ToVisitor::MoodChanged { mood });
                }
            }
            FromVisitor::ShiftTrain { from, to } => {
                let is_possible = to > from && to - from <= TRAIN_CYCLE_MS;
                if visitors.contains_key(&id) && *train_shift == from && is_possible {
                    *train_shift = to;
                    self.send(ToVisitor::TrainShifted { shift: to });
                }
            }
            FromVisitor::TakeInstrument { instrument } => {
                if visitors.contains_key(&id) && instruments.take(id, instrument) {
                    self.send(ToVisitor::InstrumentsChanged { instruments });
                }
            }
            FromVisitor::PutDownInstrument => {
                if instruments.put_down(id) {
                    self.send(ToVisitor::InstrumentsChanged { instruments });
                }
            }
            FromVisitor::PlayNotes { notes } => {
                if instruments.can_play(id, &notes) {
                    self.send(ToVisitor::NotesPlayed { id, notes: &notes });
                }
            }
            FromVisitor::Leave => {
                if instruments.put_down(id) {
                    self.send(ToVisitor::InstrumentsChanged { instruments });
                }
                if visitors.remove(&id).is_some() {
                    self.send(ToVisitor::Left { id });
                }
                if visitors.is_empty() && *shown_mood != 0 {
                    *shown_mood = 0;
                    self.send(ToVisitor::MoodChanged { mood: 0 });
                }
            }
        }
    }

    /// `opus` comes from the microphone of `id`
    fn talk(&self, id: u64, opus: &[u8]) {
        if opus.is_empty() || opus.len() > MAX_VOICE_PACKET_BYTES {
            return;
        }
        let listeners: Arc<[u64]> = {
            let people = self.people.lock();
            let Some(speaker) = people.visitors.get(&id) else {
                return;
            };
            let distance = if people.karaoke.singer() == Some(id) {
                STAGE_HEARING_DISTANCE
            } else {
                HEARING_DISTANCE
            };
            let others = people.visitors.values().filter(|other| other.id != id);
            others
                .filter(|other| other.pose.is_within(distance, &speaker.pose))
                .map(|other| other.id)
                .collect()
        };
        if listeners.is_empty() {
            return;
        }
        // The website reads it as a number of 32 bits, far more than there are connections
        let packet = [&(id as u32).to_le_bytes(), opus].concat().into();
        self.voices.send(Voice { listeners, packet }).ok();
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
        let mut voices = self.voices.subscribe();
        send(socket, Message::Text(everyone)).await?;
        send(socket, Message::Text(self.own_laps(member.user_id))).await?;
        if member.user_id == self.admin_id {
            send(socket, Message::Text(ToVisitor::CanAnswerIdeas.to_json())).await?;
        }

        let mut ping = tokio::time::interval(PING_EVERY);
        let mut last_seen = Instant::now();
        let mut second = Instant::now();
        let mut messages_this_second = 0;
        let mut voice_packets_this_second = 0;
        let mut last_chat: Option<Instant> = None;
        loop {
            tokio::select! {
                received = socket.recv() => {
                    last_seen = Instant::now();
                    if second.elapsed() >= Duration::from_secs(1) {
                        second = Instant::now();
                        messages_this_second = 0;
                        voice_packets_this_second = 0;
                    }
                    // Too much of this is only dropped
                    if let Some(Ok(Message::Binary(opus))) = &received {
                        voice_packets_this_second += 1;
                        if voice_packets_this_second <= 2 * MAX_VOICE_PACKETS_PER_SECOND {
                            self.talk(id, opus);
                        }
                        continue;
                    }
                    let Some(received) = received else { return Ok(()) };
                    messages_this_second += 1;
                    // Twice as many: a slow network delivers the last second's all at once
                    anyhow::ensure!(
                        messages_this_second <= 2 * MAX_MESSAGES_PER_SECOND,
                        "too many messages"
                    );
                    match received? {
                        Message::Text(text) => {
                            let message = serde_json::from_str(&text)?;
                            if matches!(message, FromVisitor::Say { .. } | FromVisitor::Tune { .. }) {
                                if last_chat.is_some_and(|at| at.elapsed() < MIN_BETWEEN_CHATS) {
                                    continue;
                                }
                                last_chat = Some(Instant::now());
                            }
                            // What was drawn before can still be on its way: the website skips what
                            // it has
                            if matches!(message, FromVisitor::ShowWhiteboard) {
                                send(socket, Message::Text(self.whiteboard())).await?;
                            }
                            // Same
                            if let FromVisitor::ShowPainting { painting } = message
                                && let Some(painting) = self.painting(painting)
                            {
                                send(socket, Message::Text(painting)).await?;
                            }
                            // Same
                            if matches!(message, FromVisitor::ShowChatLog) {
                                send(socket, Message::Text(self.chat_log())).await?;
                            }
                            if matches!(message, FromVisitor::ShowWallet) {
                                send(socket, Message::Text(self.wallet(member.user_id))).await?;
                            }
                            if let FromVisitor::FindSecret { secret } = message
                                && let Some(answer) = self.find_secret(id, member, secret)
                            {
                                send(socket, Message::Text(answer)).await?;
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
                voice = voices.recv() => match voice {
                    Ok(Voice { listeners, packet }) => {
                        if listeners.contains(&id) {
                            send(socket, Message::Binary(packet)).await?;
                        }
                    }
                    Err(RecvError::Lagged(_)) => {}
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

/// A Discord message as shown in the museum: on one line, without its spoilers, and not too long.
/// `None` when nothing is left of it.
pub fn discord_text(content: &str) -> Option<String> {
    let text = without_spoilers(content).split_whitespace().join(" ");
    if text.chars().count() <= MAX_CHAT_CHARS {
        return (!text.is_empty()).then_some(text);
    }
    let start: String = text.chars().take(MAX_CHAT_CHARS - 1).collect();
    Some(format!("{start}…"))
}

/// All of a Discord message but its spoilers, with its custom emojis by name
pub fn without_spoilers(content: &str) -> String {
    let parts = content.split("||").collect_vec();
    // The last `||` closes nothing otherwise
    let is_paired = parts.len() % 2 == 1;
    let without_spoilers = parts
        .iter()
        .enumerate()
        .map(|(i, part)| {
            if i % 2 == 0 {
                (*part).to_string()
            } else if !is_paired && i == parts.len() - 1 {
                format!("||{part}")
            } else {
                "[spoiler]".to_string()
            }
        })
        .join("");

    name_custom_emojis(&without_spoilers).0
}

/// The ones of `known` that are from other servers and in `text`, as `:name:`
fn others_in(text: &str, known: &Emojis) -> Emojis {
    text.split(':')
        .filter_map(|name| known.get_key_value(name))
        .filter(|(name, emoji)| emoji.uses.is_some() && text.contains(&format!(":{name}:")))
        .map(|(name, emoji)| (name.clone(), emoji.clone()))
        .collect()
}

/// The custom emojis of a Discord message
pub fn discord_emojis(content: &str) -> Emojis {
    name_custom_emojis(content).1
}

/// `<:name:123>` and `<a:name:123>` become `:name:`. Also gives which ones they are
fn name_custom_emojis(text: &str) -> (String, Emojis) {
    let mut emojis = Emojis::new();
    let mut named = String::new();
    let mut rest = text;
    while let Some(start) = rest.find('<') {
        named.push_str(&rest[..start]);
        rest = &rest[start..];
        let emoji = rest.find('>').and_then(|end| {
            let (kind, name_and_id) = rest[1..end].split_once(':')?;
            let (name, id) = name_and_id.split_once(':')?;
            let id = id.parse::<NonZeroU64>().ok()?;
            matches!(kind, "" | "a").then_some((name, id, kind == "a", end))
        });
        match emoji {
            Some((name, id, is_animated, end)) => {
                named.push_str(&format!(":{name}:"));
                let id = EmojiId::from(id);
                emojis.insert(
                    name.to_string(),
                    Emoji {
                        id,
                        is_animated,
                        uses: None,
                    },
                );
                rest = &rest[end + 1..];
            }
            None => {
                named.push('<');
                rest = &rest[1..];
            }
        }
    }
    (named + rest, emojis)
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

    fn bot() -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(8),
            username: "Globibot".to_string(),
            avatar_url: None,
        }
    }

    fn museum() -> Museum {
        Museum::new(
            bot(),
            Bedrooms::default(),
            Outfits::default(),
            darts::Records::default(),
            Arcade::default(),
            claw::Players::default(),
            chores::Saved::default(),
            BestLaps::default(),
            Climbs::default(),
            Whiteboard::default(),
            Paintings::default(),
            shooting::Records::default(),
            laser_tag::Records::default(),
            Purses::default(),
            ChatLog::default(),
            Secrets::default(),
            Ideas::default(),
            Resolutions::default(),
            MovieNights::default(),
            Radios::default(),
            UserId::new(1),
        )
    }

    fn message(json: Value) -> FromVisitor {
        serde_json::from_value(json).unwrap()
    }

    fn pose(x: f32) -> Value {
        json!({ "place": "42", "x": x, "y": 0.5, "z": -2.5, "yaw": 0.0, "pitch": 0.0, "door": null, "is_writing": false, "is_crouching": true, "accessories": 5, "vehicle": 2, "point": [1.0, 0.5, -3.5], "seat": null, "going_to": 1, "rest": null, "act": 3 })
    }

    fn parse(json: &Utf8Bytes) -> Value {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn loungers_keep_their_seat_until_they_stop_posting() {
        let member = |id| DiscordProfile {
            user_id: UserId::new(id),
            ..member()
        };
        let museum = museum();
        let mut people = museum.people.lock();
        let start = Instant::now();
        let minutes = |minutes: u64| start + Duration::from_secs(minutes * 60);

        assert_eq!(people.lounge(member(1), start).seat, 0);
        assert_eq!(people.lounge(member(2), start).seat, 1);
        assert_eq!(people.lounge(member(2), minutes(20)).seat, 1);
        // 1 left, 2 posted again since
        assert_eq!(people.lounge(member(3), minutes(31)).seat, 0);
        assert_eq!(people.lounge(member(4), minutes(31)).seat, 2);
        assert_eq!(people.lounge.len(), 3);
    }

    #[test]
    fn discord_messages_come_with_who_posted_and_go_when_deleted() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let emojis = discord_emojis("hi <a:dance:4>");
        museum.discord_said(MessageId::new(5), member(), "hi :dance:", &emojis, 2, None);
        let said = parse(&messages.try_recv().unwrap());
        let dance = json!({ "dance": { "id": "4", "is_animated": true } });
        assert_eq!(said["emojis"], dance);
        museum.set_emojis(emojis);
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["emojis"], dance);
        assert_eq!(parse(&museum.join(9).0)["emojis"], dance);
        assert_eq!(said["type"], "discord_said");
        assert_eq!(said["message_id"], "5");
        assert_eq!(said["lounger"]["member"]["user_id"], "7");
        assert_eq!(said["lounger"]["seat"], 0);
        assert!(said["lounger"]["seconds_left"].as_u64().unwrap() > 29 * 60);
        assert_eq!(
            parse(&museum.join(2).0)["lounge"][0]["member"]["username"],
            "Alice"
        );

        museum.discord_deleted(MessageId::new(5));
        assert_eq!(
            parse(&messages.try_recv().unwrap()),
            json!({ "type": "discord_deleted", "message_id": "5" })
        );
    }

    #[test]
    fn the_bot_talks_without_sitting_down_and_changes_face() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        assert_eq!(parse(&everyone)["bot"]["username"], "Globibot");

        let bossman = DiscordProfile {
            username: "Bossman".to_string(),
            ..bot()
        };
        museum.bot_said(MessageId::new(6), bossman, "next!", &Emojis::new(), 0, None);
        let said = parse(&messages.try_recv().unwrap());
        assert_eq!(said["type"], "bot_said");
        assert_eq!(said["message_id"], "6");
        assert_eq!(said["member"]["username"], "Bossman");
        assert_eq!(said["text"], "next!");
        let everyone = parse(&museum.join(2).0);
        assert_eq!(everyone["bot"]["username"], "Bossman");
        assert_eq!(everyone["lounge"], json!([]));
    }

    #[test]
    fn anyone_in_the_museum_changes_the_channel() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        assert_eq!(parse(&everyone)["tv"], Value::Null);
        let tune = |channel: &str| {
            museum.receive(
                2,
                &member(),
                message(json!({ "type": "tune", "channel": channel })),
            );
        };
        tune("not_in_the_museum");
        museum.receive(
            2,
            &member(),
            message(json!({ "type": "move", "pose": pose(1.0) })),
        );
        assert_eq!(parse(&messages.try_recv().unwrap())["type"], "entered");

        tune("Some_Channel1");
        let tuned = parse(&messages.try_recv().unwrap());
        assert_eq!(tuned["type"], "tuned");
        assert_eq!(tuned["tv"]["channel"], "some_channel1");
        assert_eq!(tuned["tv"]["member"]["username"], "Alice");
        for invalid in ["a b", "x&parent=evil.com", "é", &"a".repeat(26)] {
            tune(invalid);
        }
        assert!(messages.try_recv().is_err());
        assert_eq!(parse(&museum.join(3).0)["tv"]["channel"], "some_channel1");
        tune("");
        assert_eq!(parse(&messages.try_recv().unwrap())["tv"], Value::Null);
    }

    #[test]
    fn cable_is_on_until_someone_picks_something() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        let screens = &parse(&everyone)["screens"];
        assert_eq!(screens[0]["cable"]["is_default"], true);
        assert_eq!(screens[1]["cable"], Value::Null);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let mut sent = || {
            let sent: Vec<_> = std::iter::from_fn(|| messages.try_recv().ok()).collect();
            sent.iter().map(|text| parse(text)).collect::<Vec<_>>()
        };
        send(json!({ "type": "move", "pose": pose(1.0) }));
        send(json!({ "type": "tune", "channel": "someone" }));
        sent();
        send(json!({ "type": "tune_cable", "screen": 0, "channel": "not-ours" }));
        assert!(sent().is_empty());
        // Instead of the channel of Twitch
        send(json!({ "type": "tune_cable", "screen": 0, "channel": "yulelog" }));
        let [cable, tuned, ..] = &sent()[..] else {
            panic!("the TV didn't change");
        };
        assert_eq!(cable["cable"]["channel"], "yulelog");
        assert_eq!(cable["cable"]["member"]["username"], "Alice");
        assert_eq!(
            (&tuned["type"], &tuned["tv"]),
            (&json!("tuned"), &Value::Null)
        );
        // Not the bedrooms of others
        send(json!({ "type": "tune_cable", "screen": 10, "channel": "yulelog" }));
        assert!(sent().is_empty());
        send(json!({ "type": "tune_cable", "screen": 0, "channel": null }));
        assert_eq!(sent()[0]["cable"], Value::Null);
    }

    #[tokio::test]
    async fn clips_start_once_someone_sits_down() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let clip = json!({
            "type": "add_clip", "site": "youtube", "video": "abc-DEF_123", "title": "Cat"
        });
        // Not in the house
        send(clip.clone());
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(clip);
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["type"], "clips_changed");
        assert_eq!(changed["clips"]["queue"][0]["title"], "Cat");
        assert!(changed["clips"]["playing"].is_null());

        let mut seated = pose(1.0);
        seated["seat"] = json!(0);
        send(json!({ "type": "move", "pose": seated }));
        let received = [(); 2].map(|_| parse(&messages.try_recv().unwrap()));
        let changed = received
            .iter()
            .find(|message| message["type"] == "clips_changed")
            .unwrap();
        assert_eq!(changed["clips"]["playing"]["clip"]["site"], "youtube");
        let clip = &changed["clips"]["playing"]["clip"]["id"];
        send(json!({ "type": "skip_clip", "clip": clip }));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["clips"]["is_on"], false);
    }

    #[test]
    fn every_tv_has_its_own_channel_clips_and_audience() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let mut seated = pose(1.0);
        // In the cinema
        seated["seat"] = json!(3);
        send(json!({ "type": "move", "pose": seated }));
        send(json!({ "type": "tune", "channel": "first" }));
        send(json!({ "type": "tune", "screen": 1, "channel": "second" }));
        send(json!({ "type": "stop_clips", "screen": 1 }));
        send(json!({
            "type": "add_clip", "screen": 1, "site": "youtube", "video": "abc-DEF_123",
            "title": "Cat"
        }));
        send(json!({ "type": "play_clips", "screen": 1 }));
        // There's no such TV
        send(json!({ "type": "tune", "screen": 2, "channel": "third" }));
        let everyone = parse(&museum.join(3).0);
        assert_eq!(everyone["tv"]["channel"], "first");
        let screens = &everyone["screens"];
        assert_eq!(screens[0]["tv"]["channel"], "first");
        assert_eq!(screens[1]["tv"]["channel"], "second");
        assert_eq!(screens[0]["clips"]["queue"], json!([]));
        assert_eq!(screens[1]["clips"]["is_on"], true);
        assert!(screens[1]["clips"]["playing"].is_null());
        while messages.try_recv().is_ok() {}

        // To the studio
        seated["seat"] = json!(103);
        send(json!({ "type": "move", "pose": seated }));
        let received = [(); 2].map(|_| parse(&messages.try_recv().unwrap()));
        let changed = received.iter().find(|m| m["type"] == "clips_changed");
        assert_eq!(changed.unwrap()["screen"], 1);
        assert_eq!(changed.unwrap()["clips"]["playing"]["clip"]["title"], "Cat");
    }

    #[test]
    fn only_the_owner_of_a_bedroom_says_what_is_on_its_tv() {
        let museum = museum();
        let guest = DiscordProfile {
            user_id: UserId::new(77),
            ..member()
        };
        let own = |json: Value| museum.receive(2, &member(), message(json));
        let visit = |json: Value| museum.receive(3, &guest, message(json));
        let screen = || parse(&museum.join(9).0)["screens"][13].clone();
        let clip = json!({
            "type": "add_clip", "screen": 13, "site": "youtube", "video": "abc-DEF_123",
            "title": "Cat"
        });
        own(json!({ "type": "move", "pose": pose(1.0) }));
        visit(json!({ "type": "move", "pose": pose(1.0) }));
        // Nobody has it yet
        own(json!({ "type": "tune", "screen": 13, "channel": "first" }));
        assert!(screen()["tv"].is_null());

        own(json!({ "type": "claim_bedroom", "number": 3 }));
        own(json!({ "type": "tune", "screen": 13, "channel": "first" }));
        visit(json!({ "type": "tune", "screen": 13, "channel": "second" }));
        assert_eq!(screen()["tv"]["channel"], "first");
        own(json!({ "type": "tune", "screen": 13, "channel": "" }));
        // It waits for the owner, even with nothing on
        visit(clip);
        visit(json!({ "type": "play_clips", "screen": 13 }));
        assert_eq!(screen()["clips"]["queue"][0]["title"], "Cat");
        assert_eq!(screen()["clips"]["is_on"], false);
        own(json!({ "type": "play_clips", "screen": 13 }));
        assert_eq!(screen()["clips"]["is_on"], true);

        own(json!({ "type": "give_up_bedroom" }));
        assert_eq!(screen()["clips"]["queue"], json!([]));
    }

    #[tokio::test]
    async fn bedrooms_are_claimed_and_decorated_for_everyone() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let claim = json!({ "type": "claim_bedroom", "number": 4 });
        send(claim.clone());
        // Not from outside of the house
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(claim);
        let claimed = parse(&messages.try_recv().unwrap());
        assert_eq!(claimed["type"], "bedroom_changed");
        assert_eq!(claimed["bedroom"]["member"]["username"], "Alice");
        send(json!({ "type": "decorate_bedroom", "name": "Den", "choices": [0, 3] }));
        assert_eq!(
            parse(&messages.try_recv().unwrap())["bedroom"]["choices"],
            json!([0, 3])
        );
        assert_eq!(parse(&museum.join(3).0)["bedrooms"]["4"]["name"], "Den");
        // Right away: they're about to be saved
        museum.bedrooms_changed.notified().await;

        send(json!({ "type": "give_up_bedroom" }));
        assert_eq!(
            parse(&messages.try_recv().unwrap()),
            json!({ "type": "bedroom_changed", "number": 4, "bedroom": null })
        );
    }

    #[test]
    fn guests_ring_and_leave_notes() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let ring = json!({ "type": "ring_doorbell", "number": 4 });
        send(json!({ "type": "write_note", "number": 4, "text": "hi", "present": null }));
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        // Nobody lives there
        send(ring.clone());
        assert!(messages.try_recv().is_err());

        send(json!({ "type": "claim_bedroom", "number": 4 }));
        messages.try_recv().unwrap();
        send(ring.clone());
        assert_eq!(
            parse(&messages.try_recv().unwrap()),
            json!({ "type": "doorbell_rang", "number": 4, "id": 2 })
        );
        // Not all the time
        send(ring);
        assert!(messages.try_recv().is_err());

        send(json!({ "type": "write_note", "number": 4, "text": "hi", "present": 1 }));
        let bedroom = &parse(&messages.try_recv().unwrap())["bedroom"];
        assert_eq!(bedroom["guestbook"][0]["text"], "hi");
        assert_eq!(bedroom["guestbook"][0]["present"], 1);
        send(json!({ "type": "read_guestbook" }));
        let bedroom = &parse(&messages.try_recv().unwrap())["bedroom"];
        assert_eq!(bedroom["read_until"], 1);
    }

    #[tokio::test]
    async fn outfits_are_seen_by_everyone_and_kept() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let outfit = json!({ "choices": [0, 3], "emojis": ["🐈"], "picture": "12" });
        let dress = json!({ "type": "dress", "outfit": outfit });
        send(dress.clone());
        // Not from outside of the house
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(dress);
        assert_eq!(
            parse(&messages.try_recv().unwrap()),
            json!({ "type": "outfit_changed", "user_id": "7", "outfit": outfit })
        );
        assert_eq!(parse(&museum.join(3).0)["outfits"], json!({ "7": outfit }));
        museum.outfits_changed.notified().await;
    }

    #[tokio::test]
    async fn everyone_sees_the_timer_of_a_photo() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(json!({ "type": "take_photo", "tripod": 1 }));
        let started = parse(&messages.try_recv().unwrap());
        assert_eq!(started["type"], "photos_changed");
        assert_eq!(started["photos"]["timer"]["by"], 2);
        assert_eq!(started["photos"]["timer"]["tripod"], 1);
        assert!(parse(&museum.join(3).0)["photos"]["timer"].is_object());
        // Too early
        assert!(!museum.take_photo(member().user_id));
        assert_eq!(museum.members(&[2, 9]).len(), 1);
        send(json!({ "type": "leave" }));
        assert!(parse(&museum.join(3).0)["photos"]["timer"].is_null());
    }

    #[tokio::test]
    async fn darts_are_for_visitors_until_they_leave() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        assert_eq!(parse(&everyone)["darts"]["players"], json!([]));
        let send = |json: Value| museum.receive(2, &member(), message(json));
        send(json!({ "type": "join_darts" }));
        // Not from outside of the house
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(json!({ "type": "join_darts" }));
        let joined = parse(&messages.try_recv().unwrap());
        assert_eq!(joined["type"], "darts_changed");
        assert_eq!(joined["darts"]["turn"], 2);

        send(json!({ "type": "throw_dart", "x": 0.0, "y": 0.6 }));
        let thrown = parse(&messages.try_recv().unwrap());
        assert_eq!(thrown["darts"]["thrown"][0]["field"], "T20");
        assert_eq!(thrown["darts"]["players"][0]["left"], 241);
        // 301 is 4 times T20, 25, then D18
        for (x, y) in [
            (0.0, 0.6),
            (0.0, 0.6),
            (0.0, 0.6),
            (0.08, 0.0),
            (0.558, 0.769),
        ] {
            send(json!({ "type": "throw_dart", "x": x, "y": y }));
        }
        museum.changed_darts_records().await;
        assert_eq!(parse(&museum.join(3).0)["darts"]["records"][0]["best"], 6);

        send(json!({ "type": "leave" }));
        assert_eq!(parse(&museum.join(3).0)["darts"]["players"], json!([]));
    }

    #[tokio::test]
    async fn times_on_the_parkour_are_sent_and_saved() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let climb = json!({ "type": "finish_climb", "course": 1, "ms": 90_000, "is_clean": true });
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(climb.clone());
        send(climb);
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["type"], "climbs_changed");
        assert_eq!(changed["climbs"][0], json!([]));
        assert_eq!(changed["climbs"][1][0]["ms"], 90_000);
        assert_eq!(changed["climbs"][2][0]["resets"], 0);
        assert_eq!(changed["climbs"][1][0]["member"]["username"], "Alice");
        assert!(messages.try_recv().is_err());
        assert_eq!(museum.changed_climbs().await.view()[1].len(), 1);
        assert_eq!(parse(&museum.join(3).0)["climbs"], changed["climbs"]);
    }

    #[tokio::test]
    async fn only_better_scores_are_sent_and_saved() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let score = |score: u32| json!({ "type": "arcade_score", "game": 1, "score": score });
        send(score(10));
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(score(10));
        send(score(9));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["type"], "arcade_changed");
        assert_eq!(changed["arcade"]["1"][0]["score"], 10);
        assert_eq!(changed["arcade"]["1"][0]["member"]["username"], "Alice");
        assert!(messages.try_recv().is_err());
        assert_eq!(museum.changed_arcade().await.high_scores()[&1].len(), 1);
        assert_eq!(parse(&museum.join(3).0)["arcade"], changed["arcade"]);
    }

    #[tokio::test]
    async fn tables_are_played_for_everyone_to_see() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        send(json!({ "type": "join_billiards" }));
        send(json!({ "type": "join_foosball" }));
        // Not from outside of the house
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(json!({ "type": "join_billiards" }));
        let joined = parse(&messages.try_recv().unwrap());
        assert_eq!(joined["billiards"]["turn"], 2);
        assert_eq!(joined["billiards"]["balls"][0], json!([-600, 0]));
        send(json!({ "type": "shoot_billiards", "direction": [1, 0], "power": 1 }));
        let shot = parse(&messages.try_recv().unwrap());
        assert_eq!(shot["type"], "billiards_changed");
        assert_eq!(shot["shot"]["frames"][0][0], 0);

        send(json!({ "type": "join_bowling", "lane": 8 }));
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "join_bowling", "lane": 3 }));
        send(json!({ "type": "join_bowling", "lane": 4 }));
        send(json!({ "type": "throw_bowling", "from": 0, "to": 0, "power": 1, "spin": 0 }));
        let joined = parse(&messages.try_recv().unwrap());
        assert_eq!(
            (&joined["lane"], &joined["game"]["turn"]),
            (&json!(3), &json!(2))
        );
        let thrown = parse(&messages.try_recv().unwrap());
        assert_eq!(thrown["type"], "bowling_changed");
        assert_eq!(thrown["throw"]["frames"][0][0], 0);

        send(json!({ "type": "join_foosball" }));
        assert_eq!(
            parse(&messages.try_recv().unwrap())["type"],
            "foosball_changed"
        );
        send(json!({ "type": "play_foosball", "at": 1, "kicks": true }));
        tokio::select! {
            _ = museum.run_foosball() => {},
            moved = messages.recv() => {
                let moved = parse(&moved.unwrap());
                assert_eq!(moved["type"], "foosball_moved");
                assert_eq!(moved["moment"]["ball"][0], 0);
            }
        }
        send(json!({ "type": "leave" }));
        let everyone = parse(&museum.join(3).0);
        assert_eq!(everyone["billiards"]["players"], json!([]));
        assert_eq!(everyone["bowling"][3]["players"], json!([]));
        assert_eq!(everyone["foosball"]["players"], json!([null, null]));
    }

    #[tokio::test(start_paused = true)]
    async fn the_bot_boxes_with_whoever_is_alone() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let send = |json: Value| museum.receive(1, &member(), message(json));
        send(json!({ "type": "join_boxing" }));
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(0.0) }));
        messages.try_recv().unwrap();
        send(json!({ "type": "join_boxing" }));
        let boxing = parse(&messages.try_recv().unwrap())["boxing"].clone();
        assert_eq!(boxing["phase"], "waiting");
        send(json!({ "type": "boxing_stance", "stance": "guard" }));
        send(json!({ "type": "throw_punch", "is_heavy": true }));
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "fight_bot" }));
        let boxing = parse(&messages.try_recv().unwrap())["boxing"].clone();
        assert_eq!(boxing["phase"], "ready");
        assert_eq!(boxing["boxers"][0]["stance"], "open");
        assert!(boxing["boxers"][1]["id"].is_null());
        tokio::select! {
            _ = museum.run_boxing() => {},
            changed = messages.recv() => {
                assert_eq!(parse(&changed.unwrap())["type"], "boxing_changed");
            }
        }
        send(json!({ "type": "leave" }));
        let everyone = parse(&museum.join(3).0);
        assert_eq!(everyone["boxing"]["boxers"], json!([null, null]));
    }

    #[tokio::test(start_paused = true)]
    async fn trivia_asks_whoever_is_on_the_dance_floor() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let send = |json: Value| museum.receive(1, &member(), message(json));
        let mut on_floor = pose(-3.0);
        on_floor["place"] = Value::Null;
        on_floor["z"] = json!(4);
        send(json!({ "type": "move", "pose": on_floor }));
        messages.try_recv().unwrap();
        send(json!({ "type": "start_trivia" }));
        send(json!({ "type": "start_trivia" }));
        museum.trivia_wanted().await;
        // No karaoke at the same time
        send(json!({ "type": "queue_karaoke", "video": "abc-DEF_123" }));
        assert!(messages.try_recv().is_err());

        let lore = (1..=4).map(|id| {
            let mut someone = member();
            someone.user_id = UserId::new(id);
            (someone, vec!["Has a very big boat".to_string()])
        });
        let questions = house_trivia::questions(&lore.collect::<Vec<_>>());
        assert_eq!(questions.len(), 4);
        museum.play_trivia(questions).await;
        let mut phases = Vec::new();
        while let Ok(changed) = messages.try_recv() {
            let changed = parse(&changed);
            if changed["trivia"]["phase"] == "revealing" {
                assert_eq!(changed["trivia"]["stood"], json!({ "1": 0 }));
            }
            phases.push(changed["trivia"]["phase"].clone());
        }
        // Ready, four rounds, the scores, then nothing
        assert_eq!(phases.len(), 1 + 4 * 2 + 1 + 1);
        assert_eq!(phases.last(), Some(&Value::Null));
    }

    #[tokio::test]
    async fn ideas_are_heard_from_visitors_and_answered_by_the_admin() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let (author, mut admin) = (member(), member());
        admin.user_id = UserId::new(1);
        assert_ne!(author.user_id, admin.user_id);
        let idea = json!({ "type": "suggest_idea", "text": "A goose" });
        // Only once they're in the house
        museum.receive(1, &author, message(idea.clone()));
        assert!(messages.try_recv().is_err());
        museum.receive(
            1,
            &author,
            message(json!({ "type": "move", "pose": pose(0.0) })),
        );
        messages.try_recv().unwrap();
        museum.receive(1, &author, message(idea));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["idea"]["text"], "A goose");
        assert_eq!(changed["idea"]["status"], "new");
        let answer = json!({ "type": "answer_idea", "idea": 1, "status": "planned", "note": "" });
        museum.receive(1, &author, message(answer.clone()));
        assert!(messages.try_recv().is_err());
        museum.receive(2, &admin, message(answer));
        assert_eq!(
            parse(&messages.try_recv().unwrap())["idea"]["status"],
            "planned"
        );
        let vote = json!({ "type": "vote_idea", "idea": 1, "is_wanted": true });
        museum.receive(2, &admin, message(vote));
        assert_eq!(
            parse(&messages.try_recv().unwrap())["idea"]["votes"],
            json!(["1"])
        );
        museum.receive(
            1,
            &author,
            message(json!({ "type": "remove_idea", "idea": 1 })),
        );
        assert!(parse(&messages.try_recv().unwrap())["idea"].is_null());
    }

    #[tokio::test]
    async fn resolutions_are_removed_by_who_wrote_them_or_the_admin() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let (author, mut other, mut admin) = (member(), member(), member());
        other.user_id = UserId::new(77);
        admin.user_id = UserId::new(1);
        let write = json!({ "type": "write_resolution", "text": "Fewer doners" });
        // Only once they're in the house
        museum.receive(1, &author, message(write.clone()));
        assert!(messages.try_recv().is_err());
        let moved = json!({ "type": "move", "pose": pose(0.0) });
        museum.receive(1, &author, message(moved));
        messages.try_recv().unwrap();
        for by in [&author, &admin] {
            museum.receive(1, &author, message(write.clone()));
            let changed = parse(&messages.try_recv().unwrap());
            assert_eq!(changed["type"], "resolution_changed");
            assert_eq!(changed["resolution"]["text"], "Fewer doners");
            let remove = json!({ "type": "remove_resolution", "user_id": changed["user_id"] });
            museum.receive(2, &other, message(remove.clone()));
            assert!(messages.try_recv().is_err());
            museum.receive(3, by, message(remove));
            assert!(parse(&messages.try_recv().unwrap())["resolution"].is_null());
        }
    }

    #[tokio::test]
    async fn movie_nights_are_planned_in_the_house() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let starts_at = unix_now() + 3600;
        let night = json!({ "type": "plan_movie_night", "plan": { "title": "The Bird", "note": "", "starts_at": starts_at } });
        museum.receive(1, &member(), message(night.clone()));
        assert!(messages.try_recv().is_err());
        let moved = json!({ "type": "move", "pose": pose(0.0) });
        museum.receive(1, &member(), message(moved));
        messages.try_recv().unwrap();
        museum.receive(1, &member(), message(night));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["type"], "movie_nights_changed");
        assert_eq!(changed["movie_nights"][0]["starts_at"], starts_at);
        assert_eq!(museum.take_movie_posts(unix_now()).len(), 1);
        let cancel = json!({ "type": "cancel_movie_night", "night": 1 });
        museum.receive(1, &member(), message(cancel));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["movie_nights"], json!([]));
    }

    #[tokio::test]
    async fn the_cinema_plays_the_film_of_a_movie_night() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json| museum.receive(1, &member(), message(json));
        let mut seated = pose(0.0);
        seated["seat"] = json!(0);
        send(json!({ "type": "move", "pose": seated }));
        send(json!({ "type": "tune", "screen": 0, "channel": "before" }));
        let starts_at = unix_now() + 3600;
        for (link, expected) in [
            (
                json!({ "site": "youtube", "video": "video-----1" }),
                "clips",
            ),
            (json!({ "site": "twitch", "channel": "Somebody" }), "tuned"),
        ] {
            let plan =
                json!({ "title": "The Bird", "note": "", "link": link, "starts_at": starts_at });
            send(json!({ "type": "plan_movie_night", "plan": plan }));
            while messages.try_recv().is_ok() {}
            museum.take_movie_posts(starts_at);
            let first = parse(&messages.try_recv().unwrap());
            if expected == "clips" {
                assert_eq!(first["clips"]["playing"]["clip"]["title"], "The Bird");
            } else {
                assert_eq!(first["tv"]["channel"], "somebody");
                let clips = parse(&messages.try_recv().unwrap());
                assert!(clips["clips"]["playing"].is_null());
            }
            let id = museum.people.lock().movie_nights.all(unix_now()).len();
            assert_eq!(id, 1);
            let night = if expected == "clips" { 1 } else { 2 };
            send(json!({ "type": "cancel_movie_night", "night": night }));
        }
    }

    #[tokio::test]
    async fn races_end_without_anyone() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let send = |json: Value| museum.receive(1, &member(), message(json));
        send(json!({ "type": "join_race", "vehicle": 1 }));
        // Only once they're in the house
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(0.0) }));
        messages.try_recv().unwrap();
        send(json!({ "type": "join_race", "vehicle": 1 }));
        let race = parse(&messages.try_recv().unwrap())["race"].clone();
        assert_eq!(race["racers"][0]["member"]["username"], "Alice");
        send(json!({ "type": "leave_race" }));
        messages.try_recv().unwrap();
        tokio::select! {
            _ = museum.run_races() => {}
            changed = messages.recv() => {
                assert!(parse(&changed.unwrap())["race"].is_null());
            }
        }
    }

    #[tokio::test]
    async fn people_shoot_at_the_range() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let send = |json: Value| museum.receive(1, &member(), message(json));
        send(json!({ "type": "join_shooting" }));
        // Only once they're in the house
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(0.0) }));
        messages.try_recv().unwrap();
        send(json!({ "type": "join_shooting" }));
        let range = parse(&messages.try_recv().unwrap())["shooting"].clone();
        assert_eq!(
            (&range["phase"], range["left_ms"].as_u64().unwrap() > 9_000),
            (&json!("ready"), true)
        );
        museum.people.lock().shooting.next(Instant::now());
        send(json!({ "type": "shoot", "at_ms": 0, "target": null, "at": [0.5, 2] }));
        let shot = parse(&messages.try_recv().unwrap());
        assert_eq!(
            (&shot["type"], &shot["shot"]["shooter"]["shots"]),
            (&json!("range_shot"), &json!(1))
        );
        send(json!({ "type": "leave" }));
        let left = std::iter::from_fn(|| messages.try_recv().ok()).map(|sent| parse(&sent));
        let changed = left
            .filter(|sent| sent["type"] == "shooting_changed")
            .last()
            .unwrap();
        assert_eq!(changed["shooting"]["phase"], "waiting");
    }

    #[tokio::test]
    async fn hosts_hear_who_is_close() {
        let museum = museum();
        let send = |json: Value| museum.receive(1, &member(), message(json));
        send(json!({ "type": "move", "pose": pose(0.0) }));
        send(json!({ "type": "say", "text": "psst" }));
        assert!(museum.ask_host(Host::Butler).is_none());
        send(json!({ "type": "say", "text": "good  evening", "is_near_butler": true }));
        museum.host_heard(Host::Butler).await;
        let situation = museum.ask_host(Host::Butler).unwrap();
        assert_eq!(situation.transcript, "Alice: good evening");
        assert_eq!(situation.people.len(), 1);
        let (_, mut messages) = museum.join(9);
        museum.say_as(Host::Butler, "Is it?");
        let mut said = parse(&messages.try_recv().unwrap());
        assert!(said["said_at"].take().is_u64());
        let expected = json!({ "type": "butler_said", "said_at": null, "text": "Is it?" });
        assert_eq!(said, expected);
        // The bossman heard nothing of that
        assert!(museum.ask_host(Host::Bossman).is_none());

        send(json!({ "type": "say", "text": "hungry", "host": "bossman" }));
        messages.try_recv().unwrap();
        museum.host_heard(Host::Bossman).await;
        let situation = museum.ask_host(Host::Bossman).unwrap();
        assert_eq!(situation.transcript, "Alice: hungry");
        assert_eq!(situation.nickname.as_deref(), Some("Globibot"));
        assert!(museum.ask_host(Host::Butler).is_none());
        museum.say_as(Host::Bossman, "SALAD, boss?");
        let said = parse(&messages.try_recv().unwrap());
        assert_eq!(
            (
                &said["type"],
                &said["member"]["username"],
                &said["message_id"]
            ),
            (&json!("bot_said"), &json!("Globibot"), &Value::Null)
        );

        send(json!({ "type": "say", "text": "a slice", "host": "sal" }));
        messages.try_recv().unwrap();
        assert!(museum.ask_host(Host::Bossman).is_none());
        let situation = museum.ask_host(Host::Sal).unwrap();
        assert_eq!(situation.transcript, "Alice: a slice");
        museum.say_as(Host::Sal, "Ayyy!");
        let said = parse(&messages.try_recv().unwrap());
        assert_eq!(
            (&said["type"], &said["member"]["username"]),
            (&json!("sal_said"), &json!("Sal"))
        );
    }

    #[test]
    fn what_was_said_is_kept_for_who_comes_later() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let say = |text: &str| {
            museum.receive(
                1,
                &member(),
                message(json!({ "type": "say", "text": text })),
            );
        };
        say("not in the house yet");
        museum.receive(
            1,
            &member(),
            message(json!({ "type": "move", "pose": pose(0.0) })),
        );
        messages.try_recv().unwrap();
        say("hi  there");
        museum.say_as(Host::Butler, "Good evening");
        let emojis = discord_emojis("<:dance:4>");
        museum.discord_said(MessageId::new(5), member(), ":dance:", &emojis, 0, None);
        museum.discord_said(MessageId::new(6), member(), "oops", &Emojis::new(), 0, None);
        museum.bot_said(MessageId::new(7), bot(), "next!", &Emojis::new(), 0, None);
        museum.discord_deleted(MessageId::new(6));

        let log = parse(&museum.chat_log());
        assert_eq!(log["type"], "chat_log");
        let lines = log["lines"].as_array().unwrap();
        let texts = lines.iter().map(|line| line["text"].as_str().unwrap());
        assert_eq!(
            texts.collect_vec(),
            ["hi there", "Good evening", ":dance:", "next!"]
        );
        assert_eq!(lines[0]["member"]["username"], "Alice");
        assert_eq!(lines[1]["member"], Value::Null);
        assert_eq!(lines[2]["emojis"]["dance"]["id"], "4");
        assert_eq!(lines[3]["message_id"], "7");

        // For pages to know which ones they have
        let said = parse(&messages.try_recv().unwrap());
        assert_eq!(said["type"], "said");
        assert_eq!(said["said_at"], lines[0]["said_at"]);
    }

    #[test]
    fn orders_leave_with_who_made_them() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let send = |json: Value| museum.receive(1, &member(), message(json));
        let order = json!({ "type": "order_food", "dish": 4, "sauce": 0 });
        // Only once they're in the house
        send(order.clone());
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(0.0) }));
        messages.try_recv().unwrap();
        send(order.clone());
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["orders"]["queue"][0]["customer"], 1);
        let everyone = parse(&museum.join(3).0);
        assert_eq!(everyone["orders"]["queue"], changed["orders"]["queue"]);
        // Nobody to bring it to
        send(json!({ "type": "cancel_order" }));
        messages.try_recv().unwrap();
        send(json!({ "type": "order_food", "dish": 0, "sauce": 0, "to": 7 }));
        assert!(messages.try_recv().is_err());
        send(order);
        messages.try_recv().unwrap();
        // He didn't even start
        send(json!({ "type": "take_order" }));
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "leave" }));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["orders"]["queue"], json!([]));
    }

    #[test]
    fn people_slap_and_tuck_in_who_is_close() {
        let museum = museum();
        let (_, mut messages) = museum.join(9);
        let send = |id: u64, json: Value| museum.receive(id, &member(), message(json));
        for (id, x) in [(1, 0.0), (2, 1.5), (3, 9.0), (4, -1.0)] {
            send(id, json!({ "type": "move", "pose": pose(x) }));
            messages.try_recv().unwrap();
        }
        let touch = |id: u64, target: u64, touch: &str| {
            send(
                id,
                json!({ "type": "touch", "target": target, "touch": touch }),
            );
        };
        // Too far, themselves, nobody, someone who's up
        touch(1, 3, "slap");
        touch(1, 1, "slap");
        touch(1, 42, "slap");
        touch(1, 2, "tuck_in");
        assert!(messages.try_recv().is_err());
        touch(1, 2, "slap");
        let expected = json!({ "type": "touched", "id": 1, "target": 2, "touch": "slap" });
        assert_eq!(parse(&messages.try_recv().unwrap()), expected);
        // Not so fast
        touch(1, 2, "slap");
        assert!(messages.try_recv().is_err());
        touch(2, 1, "high_five");
        assert_eq!(parse(&messages.try_recv().unwrap())["touch"], "high_five");

        let mut lying = pose(1.5);
        lying["rest"] = json!("lying");
        send(2, json!({ "type": "move", "pose": lying }));
        messages.try_recv().unwrap();
        touch(4, 2, "tuck_in");
        assert_eq!(parse(&messages.try_recv().unwrap())["touch"], "tuck_in");
    }

    #[tokio::test]
    async fn says_who_streams() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        assert_eq!(parse(&everyone)["stream"], Value::Null);
        museum.set_stream(Some(member()));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["type"], "stream_changed");
        assert_eq!(changed["stream"]["user_id"], "7");
        assert_eq!(museum.streamer().unwrap().user_id, UserId::new(7));
        assert_eq!(parse(&museum.join(2).0)["stream"]["user_id"], "7");
        museum.set_stream(None);
        assert_eq!(parse(&museum.join(3).0)["stream"], Value::Null);
    }

    #[tokio::test]
    async fn people_play_at_the_casino() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |action: Value| {
            let message = json!({ "type": "casino", "action": action });
            museum.receive(1, &member(), serde_json::from_value(message).unwrap());
        };
        send(json!({ "do": "sit", "table": 0 }));
        assert!(messages.try_recv().is_err(), "only visitors play");
        let moves = json!({ "type": "move", "pose": pose(0.0) });
        museum.receive(1, &member(), serde_json::from_value(moves).unwrap());
        send(json!({ "do": "sit", "table": 0 }));
        send(json!({ "do": "spin", "chips": 5 }));
        let changed = std::iter::from_fn(|| messages.try_recv().ok())
            .map(|sent| parse(&sent))
            .filter(|sent| sent["type"] == "casino_changed")
            .collect_vec();
        assert_eq!(changed[0]["casino"]["purses"]["7"], 100);
        assert_eq!(changed[0]["spin"], Value::Null);
        assert_eq!(changed[1]["spin"]["machine"], 0);
        museum.changed_purses().await;
        send(json!({ "do": "leave" }));
        assert_eq!(
            parse(&museum.join(2).0)["casino"]["machines"][0],
            Value::Null
        );
    }

    #[tokio::test]
    async fn people_shop_at_the_mall() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        assert_eq!(parse(&everyone)["mall"]["prices"]["kimono"], 500);
        let send = |json: Value| museum.receive(1, &member(), message(json));
        let ask = |action: Value| send(json!({ "type": "mall", "action": action }));
        let wallet = || parse(&museum.wallet(member().user_id))["wallet"].take();
        ask(json!({ "do": "enter" }));
        assert!(messages.try_recv().is_err(), "only visitors shop");
        assert_eq!(wallet()["chips"], 0);

        let mut in_a_hat = pose(1.0);
        in_a_hat["accessories"] = json!(5 + (1 << 22));
        let moves = json!({ "type": "move", "pose": in_a_hat });
        send(moves.clone());
        let entered = parse(&messages.try_recv().unwrap());
        assert_eq!(entered["visitor"]["pose"]["accessories"], 5);
        let dress = json!({ "type": "dress", "outfit": { "choices": [0, 0, 6], "emojis": [], "picture": null } });
        send(dress);
        assert!(messages.try_recv().is_err());

        let mut next = || parse(&messages.try_recv().unwrap());
        let changed = json!({ "type": "wallet_changed", "user_id": "7" });
        ask(json!({ "do": "enter" }));
        assert_eq!(next(), changed);
        ask(json!({ "do": "borrow", "chips": 100 }));
        assert_eq!(next(), changed);
        ask(json!({ "do": "buy", "item": "straw_hat" }));
        assert_eq!(
            next(),
            json!({ "type": "bought", "id": 1, "item": "straw_hat" })
        );
        assert_eq!(next(), changed);
        send(moves);
        assert_eq!(next()["pose"]["accessories"], 5 + (1 << 22));
        ask(json!({ "do": "draw_capsule" }));
        let drawn = next();
        assert_eq!(
            (&drawn["type"], &drawn["is_new"]),
            (&json!("capsule_drawn"), &json!(true))
        );
        assert_eq!(drawn["capsules"][drawn["capsule"].to_string()], 1);
        assert_eq!(next(), changed);
        ask(json!({ "do": "show_wanted", "is_shown": true }));
        assert_eq!(next(), changed);
        assert_eq!(next()["wanted"]["owed"], 110);
        assert_eq!(
            wallet(),
            json!({ "chips": 25, "owned": ["straw_hat"], "savings": 0, "owed": 110, "is_wanted": true })
        );
        museum.changed_purses().await;
    }

    #[test]
    fn only_emojis_of_other_servers_are_sent_with_a_text() {
        let emoji = |id, uses| Emoji {
            id: EmojiId::new(id),
            is_animated: false,
            uses,
        };
        let known = Emojis::from([
            ("ours".to_string(), emoji(1, None)),
            ("wave".to_string(), emoji(2, Some(3))),
            ("cat".to_string(), emoji(3, Some(3))),
        ]);
        let names = |text: &str| others_in(text, &known).into_keys().collect_vec();
        assert_eq!(names(":ours: :wave::cat: :nope:"), ["cat", "wave"]);
        assert!(names("wave: cat :wave").is_empty());
    }

    #[test]
    fn the_butler_tells_when_we_restart() {
        let museum = museum();
        assert!(!museum.say_restarting(), "to nobody");
        museum.say_back();
        assert!(museum.saved_later().4.lines().is_empty());

        let (_, mut messages) = museum.join(1);
        let moves = json!({ "type": "move", "pose": pose(1.0) });
        museum.receive(1, &member(), message(moves));
        messages.try_recv().unwrap();
        assert!(museum.say_restarting());
        let told = parse(&messages.try_recv().unwrap());
        assert_eq!(told["type"], "butler_said");
        assert!(museum.saved_later().4.is_restarting());
        // Only once
        museum.say_back();
        museum.say_back();
        assert_eq!(museum.saved_later().4.lines().len(), 2);
    }

    #[tokio::test]
    async fn a_secret_pays_once_and_nobody_is_told_which() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        assert_eq!(parse(&everyone)["has_secrets"], true);
        let find = |secret| {
            // Not that fast otherwise
            if let Some(visitor) = museum.people.lock().visitors.get_mut(&1) {
                visitor.found_at = None;
            }
            museum.find_secret(1, &member(), secret)
        };
        assert!(find(10).is_none(), "only visitors find them");
        let moves = |x| {
            let moves = json!({ "type": "move", "pose": pose(x) });
            museum.receive(1, &member(), message(moves));
        };
        moves(1.0);
        museum.changed_secrets().await;
        messages.try_recv().unwrap();
        let mut next = || parse(&messages.try_recv().unwrap());
        assert!(find(1).is_none());
        assert_eq!(next()["type"], "wallet_changed");
        assert_eq!(next(), json!({ "type": "secret_found", "id": 1 }));
        let chips = || parse(&museum.wallet(member().user_id))["wallet"]["chips"].take();
        assert_eq!(chips(), 150);
        assert!(find(1).is_none());
        assert_eq!(chips(), 150);

        let denied = |number| json!({ "type": "appeal_denied", "number": number });
        assert_eq!(parse(&find(10).unwrap()), denied(4012));
        assert!(museum.find_secret(1, &member(), 10).is_none(), "too fast");
        assert_eq!(parse(&find(10).unwrap()), denied(4013));
        assert_eq!(chips(), 200);

        let stood_for = |time| {
            let mut people = museum.people.lock();
            let still = &mut people.visitors.get_mut(&1).unwrap().still;
            still.2 = Instant::now().checked_sub(time).unwrap();
        };
        stood_for(secrets::STAND_STILL_FOR);
        moves(1.5);
        find(2);
        assert_eq!(chips(), 200);
        stood_for(secrets::STAND_STILL_FOR);
        moves(1.52);
        find(2);
        assert_eq!(chips(), 250);

        find(5);
        assert_eq!(chips(), 250);
        let order = json!({ "type": "order_food", "dish": 4, "sauce": 0 });
        museum.receive(1, &member(), message(order));
        find(5);
        assert_eq!(chips(), 300);
        museum.changed_purses().await;
    }

    #[tokio::test(start_paused = true)]
    async fn chores_pay_whoever_does_them() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(1, &member(), message(json));
        send(json!({ "type": "start_chore", "chore": { "kind": "plate" } }));
        assert!(messages.try_recv().is_err(), "they aren't there");
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        let mut chores = {
            let mut people = museum.people.lock();
            people.chores.add_plate();
            people.chores.clone()
        };
        send(json!({ "type": "start_chore", "chore": { "kind": "plate" } }));
        let changed = parse(&messages.try_recv().unwrap());
        assert_eq!(changed["type"], "chores_changed");
        assert_eq!(
            changed["chores"]["doing"],
            json!([{ "id": 1, "kind": "plate" }])
        );
        // Not that fast
        send(json!({ "type": "finish_chore" }));
        let refused = parse(&messages.try_recv().unwrap());
        assert_eq!(refused["chores"]["plates"], 1);
        assert_eq!(refused["chores"]["doing"], json!([]));
        chores.start(1, Chore::Plate, Instant::now() - Duration::from_secs(5));
        museum.people.lock().chores = chores;
        send(json!({ "type": "finish_chore" }));
        assert_eq!(
            parse(&messages.try_recv().unwrap())["type"],
            "wallet_changed"
        );
        let done = parse(&messages.try_recv().unwrap());
        assert_eq!(
            (&done["type"], &done["chips"]),
            (&json!("chore_done"), &json!(1))
        );
        assert_eq!(done["chores"]["plates"], 0);
        assert_eq!(
            museum.people.lock().casino.purses.chips(UserId::new(7)),
            Some(101)
        );
        museum.changed_chores().await;
        // They weren't in a bed, and nobody lives there
        send(json!({ "type": "leave_bed", "number": 2 }));
        assert!(messages.try_recv().is_err());
    }

    #[tokio::test]
    async fn everyone_sees_the_claw_go_down() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let send = |json: Value| museum.receive(2, &member(), message(json));
        let prize = json!({ "emoji": "🐈", "from": "7" });
        let drop = json!({ "type": "drop_claw", "x": 0.2, "z": 5, "prize": prize, "accuracy": 1 });
        send(drop.clone());
        // Not from outside of the house
        assert!(messages.try_recv().is_err());
        send(json!({ "type": "move", "pose": pose(1.0) }));
        messages.try_recv().unwrap();
        send(drop.clone());
        let dropped = parse(&messages.try_recv().unwrap());
        assert_eq!(dropped["type"], "claw_dropped");
        assert_eq!((&dropped["id"], &dropped["z"]), (&json!(2), &json!(1.0)));
        assert_eq!(dropped["prize"], prize);
        let user = member().user_id.to_string();
        assert_eq!(dropped["claw"][&user]["tries"], 1);
        let won = usize::from(dropped["is_won"] == true);
        let plushies = dropped["claw"][&user]["plushies"].as_array().unwrap();
        assert_eq!(plushies.len(), won);
        // It isn't back up yet
        send(drop);
        assert!(messages.try_recv().is_err());
        museum.changed_claw().await;
        assert_eq!(parse(&museum.join(3).0)["claw"], dropped["claw"]);
    }

    #[test]
    fn voices_reach_whoever_is_close() {
        let museum = museum();
        let mut voices = museum.voices.subscribe();
        let enter = |id: u64, pose: Value| {
            let entered = message(json!({ "type": "move", "pose": pose }));
            museum.receive(id, &member(), entered);
        };
        enter(1, pose(0.0));
        enter(2, pose(HEARING_DISTANCE - 1.0));
        enter(3, pose(HEARING_DISTANCE + 1.0));
        // Right there, but in a room
        let mut in_room = pose(0.0);
        in_room["place"] = json!("7");
        enter(4, in_room);

        museum.talk(1, b"opus");
        let voice = voices.try_recv().unwrap();
        assert_eq!(*voice.listeners, [2]);
        assert_eq!(*voice.packet, *b"\x01\0\0\0opus");

        // On stage they're heard further away
        let send = |id: u64, json: Value| museum.receive(id, &member(), message(json));
        send(
            1,
            json!({ "type": "queue_karaoke", "video": "abc-DEF_123" }),
        );
        send(
            1,
            json!({ "type": "play_karaoke", "at": 0, "is_playing": true }),
        );
        museum.talk(1, b"opus");
        assert_eq!(*voices.try_recv().unwrap().listeners, [2, 3]);
        // The audience claps, whoever is in a room doesn't
        send(3, json!({ "type": "emote", "emote": 3 }));
        send(4, json!({ "type": "emote", "emote": 3 }));
        let karaoke = &parse(&museum.join(9).0)["karaoke"];
        assert_eq!(karaoke["applause"], 1);
        assert_eq!(karaoke["songs"][0]["singer"], 1);
        send(1, json!({ "type": "leave_karaoke" }));
        museum.talk(1, b"opus");
        assert_eq!(*voices.try_recv().unwrap().listeners, [2]);

        // Nobody hears them, they aren't in the museum, and too much at once
        museum.talk(4, b"opus");
        museum.talk(5, b"opus");
        museum.talk(1, &[0; MAX_VOICE_PACKET_BYTES + 1]);
        assert!(voices.try_recv().is_err());
    }

    #[test]
    fn whoever_posts_on_discord_leaves_the_seats_of_visitors() {
        let museum = museum();
        let mut seated = pose(1.0);
        seated["seat"] = json!(0);
        museum.receive(
            2,
            &member(),
            message(json!({ "type": "move", "pose": seated })),
        );
        let mut people = museum.people.lock();
        assert_eq!(people.lounge(bot(), Instant::now()).seat, 1);
    }

    #[test]
    fn discord_messages_are_made_readable() {
        let text = |content: &str| discord_text(content).unwrap();
        assert_eq!(
            text("look\n<:pepe:123> <a:dance:4>!"),
            "look :pepe: :dance:!"
        );
        assert_eq!(text("a < b <3 <t:12:R> é<"), "a < b <3 <t:12:R> é<");
        assert_eq!(
            text("he ||dies|| and ||she too||"),
            "he [spoiler] and [spoiler]"
        );
        assert_eq!(text("a || b"), "a || b");
        assert_eq!(text("||x|| a || b"), "[spoiler] a || b");
        assert_eq!(discord_text(" \n"), None);
        let long = text(&"é".repeat(MAX_CHAT_CHARS + 1));
        assert_eq!(long.chars().count(), MAX_CHAT_CHARS);
        assert!(long.ends_with('…'));
    }

    #[test]
    fn visitors_enter_move_and_leave() {
        let museum = museum();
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
        let said = say(" hi\n there ").unwrap();
        assert_eq!(said["type"], "said");
        assert_eq!(said["id"], 2);
        assert_eq!(said["text"], "hi there");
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

    #[test]
    fn everyone_sees_what_is_drawn() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let mut next = || -> Value { serde_json::from_str(&messages.try_recv().unwrap()).unwrap() };
        let line = json!({ "is_new": true, "color": 2, "width": 10, "points": [1, 2, 3, 4] });
        let draw = json!({ "type": "draw", "line": line });
        // Not from outside
        museum.receive(1, &member(), message(draw.clone()));
        museum.receive(
            1,
            &member(),
            message(json!({ "type": "move", "pose": pose(1.0) })),
        );
        assert_eq!(next()["type"], "entered");
        museum.receive(1, &member(), message(draw));
        let drawn = next();
        assert_eq!(
            (&drawn["type"], &drawn["stroke"]["points"], &drawn["from"]),
            (&json!("drawn"), &json!([1, 2, 3, 4]), &json!(0))
        );
        let board: Value = serde_json::from_str(&museum.whiteboard()).unwrap();
        assert_eq!(board["whiteboard"]["strokes"][0]["by"], "7");
        museum.receive(1, &member(), message(json!({ "type": "undo_drawing" })));
        assert_eq!(next(), json!({ "type": "erased", "ids": [1] }));
    }

    #[test]
    fn everyone_has_their_own_drawings() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let mut next = || -> Value { serde_json::from_str(&messages.try_recv().unwrap()).unwrap() };
        let line = json!({ "is_new": true, "color": 2, "width": 10, "points": [1, 2, 3, 4] });
        let enter = json!({ "type": "move", "pose": pose(1.0) });
        for sent in [enter, json!({ "type": "add_painting" })] {
            museum.receive(1, &member(), message(sent));
        }
        assert_eq!(next()["type"], "entered");
        assert_eq!(next()["paintings"]["list"][0]["is_empty"], true);
        for sent in [
            json!({ "type": "open_painting", "painting": 1 }),
            json!({ "type": "paint", "painting": 1, "line": line }),
        ] {
            museum.receive(1, &member(), message(sent));
        }
        assert_eq!(next()["paintings"]["open"], json!([1]));
        let painted = next();
        assert_eq!(
            (&painted["type"], &painted["painting"], &painted["from"]),
            (&json!("painted"), &json!(1), &json!(0))
        );
        assert_eq!(next()["paintings"]["list"][0]["is_empty"], false);
        let shown = parse(&museum.painting(1).unwrap());
        assert_eq!(shown["whiteboard"]["strokes"][0]["color"], 2);
        assert!(museum.painting(2).is_none());
        // Whoever leaves puts the pen down
        museum.receive(1, &member(), message(json!({ "type": "leave" })));
        assert_eq!(next()["paintings"]["open"], json!([]));
    }

    #[test]
    fn the_cookbook_stays_open_where_it_was_left() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        let everyone: Value = serde_json::from_str(&everyone).unwrap();
        assert_eq!(everyone["cookbook"], Value::Null);
        let open = json!({ "type": "open_cookbook", "post": "20" });
        // Not from outside
        museum.receive(1, &member(), message(open.clone()));
        let enter = json!({ "type": "move", "pose": pose(1.0) });
        for sent in [enter, open.clone(), open] {
            museum.receive(1, &member(), message(sent));
        }
        let received = std::iter::from_fn(|| messages.try_recv().ok())
            .map(|text| serde_json::from_str::<Value>(&text).unwrap())
            .collect_vec();
        assert_eq!(received.len(), 2);
        assert_eq!(
            received[1],
            json!({ "type": "cookbook_opened", "post": "20" })
        );
        // For who comes later
        let everyone: Value = serde_json::from_str(&museum.join(2).0).unwrap();
        assert_eq!(everyone["cookbook"], "20");
    }

    #[test]
    fn the_train_comes_earlier_once_per_call() {
        let museum = museum();
        let shift = |from: u64, to: u64| {
            let call = json!({ "type": "shift_train", "from": from, "to": to });
            museum.receive(1, &member(), message(call));
            parse(&museum.join(9).0)["train_shift"].clone()
        };
        assert_eq!(shift(0, 9000), 0, "not from outside");
        let enter = json!({ "type": "move", "pose": pose(1.0) });
        museum.receive(1, &member(), message(enter));
        assert_eq!(shift(0, 9000), 9000);
        // Someone else was faster, back in time, too far
        assert_eq!(shift(0, 9500), 9000);
        assert_eq!(shift(9000, 8000), 9000);
        assert_eq!(shift(9000, 9001 + TRAIN_CYCLE_MS), 9000);
    }

    #[test]
    fn the_mood_of_the_lounge_stays_until_the_house_is_empty() {
        let museum = museum();
        let mood = || {
            let everyone: Value = serde_json::from_str(&museum.join(9).0).unwrap();
            everyone["mood"].clone()
        };
        let set = |id, mood: u8| {
            museum.receive(
                id,
                &member(),
                message(json!({ "type": "set_mood", "mood": mood })),
            );
        };
        // Not from outside
        set(1, 3);
        assert_eq!(mood(), 0);
        for id in [1, 2] {
            let enter = json!({ "type": "move", "pose": pose(1.0) });
            museum.receive(id, &member(), message(enter));
        }
        set(1, MOODS);
        assert_eq!(mood(), 0);
        set(1, 3);
        museum.receive(1, &member(), message(json!({ "type": "leave" })));
        assert_eq!(mood(), 3);
        museum.receive(2, &member(), message(json!({ "type": "leave" })));
        assert_eq!(mood(), 0);
    }

    #[test]
    fn instruments_are_heard_until_who_plays_leaves() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        let everyone: Value = serde_json::from_str(&everyone).unwrap();
        assert_eq!(
            everyone["instruments"],
            json!([null, null, null, null, null])
        );
        let take = json!({ "type": "take_instrument", "instrument": 2 });
        let play = json!({ "type": "play_notes", "notes": [[52, 1200, true], [52, 1310, false]] });
        for sent in [
            json!({ "type": "move", "pose": pose(1.0) }),
            // Nothing in their hands yet
            play.clone(),
            take,
            play,
        ] {
            museum.receive(1, &member(), message(sent));
        }
        museum.receive(1, &member(), FromVisitor::Leave);
        let received = std::iter::from_fn(|| messages.try_recv().ok())
            .map(|text| serde_json::from_str::<Value>(&text).unwrap())
            .collect_vec();
        let changed =
            |players: Value| json!({ "type": "instruments_changed", "instruments": players });
        assert_eq!(
            received[1..],
            [
                changed(json!([null, null, 1, null, null])),
                json!({ "type": "notes_played", "id": 1, "notes": [[52, 1200, true], [52, 1310, false]] }),
                changed(json!([null, null, null, null, null])),
                json!({ "type": "left", "id": 1 }),
            ]
        );
    }

    #[test]
    fn the_jukebox_plays_for_whoever_is_here() {
        let museum = museum();
        let (_, mut messages) = museum.join(1);
        let mut send = |id: u64, json: Value| -> Option<Value> {
            museum.receive(id, &member(), message(json));
            std::iter::from_fn(|| messages.try_recv().ok())
                .map(|message| serde_json::from_str::<Value>(&message).unwrap())
                .find(|message| message["type"] == "music_changed")
                .map(|message| message["music"].clone())
        };
        let add = json!({ "type": "add_music", "video": "video-----1", "title": "Song" });
        // Not from outside
        assert!(send(1, add.clone()).is_none());
        assert!(send(1, json!({ "type": "move", "pose": pose(1.0) })).is_none());
        // Without sitting down anywhere
        let music = send(1, add).unwrap();
        assert_eq!(music["playing"]["clip"]["title"], "Song");
        let next = json!({ "type": "add_music", "video": "video-----2", "title": "Other" });
        assert_eq!(send(1, next).unwrap()["queue"][0]["title"], "Other");
        let music = send(1, json!({ "type": "skip_music", "clip": 0 })).unwrap();
        assert_eq!(music["playing"]["clip"]["title"], "Other");
    }

    #[test]
    fn each_floor_has_its_own_jukebox() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        let everyone: Value = serde_json::from_str(&everyone).unwrap();
        let station = |jukebox: &Value| jukebox["station"]["station"]["name"].clone();
        let first = everyone["jukeboxes"]
            .as_array()
            .unwrap()
            .iter()
            .map(station);
        assert_eq!(first.collect_vec(), FIRST_STATIONS.map(|name| json!(name)));
        let mut send = |id: u64, json: Value| {
            museum.receive(id, &member(), message(json));
            std::iter::from_fn(|| messages.try_recv().ok())
                .map(|message| serde_json::from_str::<Value>(&message).unwrap())
                .filter(|message| {
                    let kind = message["type"].as_str().unwrap();
                    ["jukebox_changed", "music_changed", "radio_changed"].contains(&kind)
                })
                .collect_vec()
        };
        let hear = |floor: usize| json!({ "type": "hear_floor", "floor": floor });
        let add = |video: &str| json!({ "type": "add_music", "video": video, "title": video });
        for id in [1, 2] {
            send(id, json!({ "type": "move", "pose": pose(1.0) }));
        }
        assert!(send(1, hear(3)).is_empty());
        // Pages that only know the house don't hear of it
        let changed = send(1, add("video-----1"));
        assert_eq!(changed.len(), 1);
        assert_eq!(
            (&changed[0]["type"], &changed[0]["floor"]),
            (&json!("jukebox_changed"), &json!(3))
        );
        assert_eq!(
            changed[0]["music"]["playing"]["clip"]["title"],
            "video-----1"
        );
        send(1, add("video-----2"));
        // Another song at the same time
        let changed = send(2, add("video-----3"));
        assert_eq!(changed[0]["floor"], 1);
        assert_eq!(changed[1]["type"], "music_changed");
        // Someone of another floor can't stop it, nor turn its radio off
        send(2, json!({ "type": "skip_music", "clip": 0 }));
        send(2, json!({ "type": "tune_radio", "station": null }));
        let people = museum.people.lock();
        assert_eq!(people.jukeboxes[3].music.title(), Some("video-----1"));
        assert_eq!(people.jukeboxes[3].radio.name(), Some("Nightride FM"));
        assert_eq!(people.jukeboxes[1].music.title(), None);
        assert_eq!(people.jukeboxes[1].radio.name(), None);
        drop(people);
        // Not a floor
        send(1, hear(99));
        assert_eq!(museum.people.lock().visitors[&1].floor, 4);
    }

    #[tokio::test]
    async fn the_radio_is_for_everyone() {
        let museum = museum();
        let (everyone, mut messages) = museum.join(1);
        let everyone: Value = serde_json::from_str(&everyone).unwrap();
        assert_eq!(everyone["radio"]["presets"][0]["name"], "FIP");
        let tune = |station: Value| json!({ "type": "tune_radio", "station": station });
        for sent in [
            // Not from outside
            tune(json!("FIP Jazz")),
            json!({ "type": "move", "pose": pose(1.0) }),
            tune(json!("FIP")),
            tune(json!(null)),
        ] {
            museum.receive(1, &member(), message(sent));
        }
        let names = std::iter::from_fn(|| messages.try_recv().ok())
            .map(|text| serde_json::from_str::<Value>(&text).unwrap())
            .filter(|message| message["type"] == "radio_changed")
            .map(|message| message["radio"]["playing"]["station"]["name"].clone())
            .collect_vec();
        assert_eq!(names, [json!("FIP"), json!(null)]);
        let Radios(saved) = museum.changed_radios().await;
        let names = saved.iter().map(|radio| radio.name()).collect_vec();
        let mut kept = FIRST_STATIONS.map(Some);
        kept[HOUSE_FLOOR] = None;
        assert_eq!(names, kept);
    }
}
