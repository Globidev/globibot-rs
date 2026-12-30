//! The clips of the big TV: anyone adds some, everyone votes for what's next, and all of them watch
//! the same thing at the same time. The players are on the website, this keeps the time. The jukebox
//! has a queue of its own, for the whole house.

use std::time::{Duration, Instant};

use globibot_core::{serenity::all::UserId, storage::DiscordProfile};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

use crate::karaoke::is_youtube_video;

const MAX_CLIPS: usize = 30;
const MAX_CLIPS_EACH: usize = 5;
const MAX_TITLE_CHARS: usize = 100;
const MAX_TWITCH_SLUG_CHARS: usize = 100;
/// For the players to load before it starts
const LEAD: Duration = Duration::from_secs(3);
/// Players start a bit late
const TAIL: Duration = Duration::from_millis(1500);
/// Twitch's player doesn't tell how long clips are: that's as long as they get
const TWITCH_CLIP: Duration = Duration::from_secs(60);
/// Then nobody's player could play it
const UNKNOWN_LENGTH: Duration = Duration::from_secs(90);
const MAX_LENGTH: Duration = Duration::from_secs(4 * 60 * 60);

// ponytail: not saved, a restart empties the queue
#[derive(Debug, Default)]
pub struct Clips {
    /// The most voted first, then the oldest
    queue: Vec<Clip>,
    next_id: u32,
    /// Whether the TV plays them, instead of a channel or nothing
    is_on: bool,
    playing: Option<Playing>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Site {
    Youtube,
    /// Its clips only
    Twitch,
}

#[derive(Debug, Serialize)]
struct Clip {
    id: u32,
    site: Site,
    /// Its id there
    video: String,
    title: String,
    member: DiscordProfile,
    /// Whoever added it is one of them
    votes: Vec<UserId>,
    /// The one of a movie night, before all others. It can be live, or start late: it's waited for
    #[serde(skip)]
    is_film: bool,
}

#[derive(Debug)]
struct Playing {
    clip: Clip,
    /// Later than now while it loads
    since: Instant,
    /// Once a player knows
    length: Option<Duration>,
    /// Who wants the next one
    skips: Vec<UserId>,
}

#[derive(Debug, Serialize)]
struct PlayingView<'a> {
    clip: &'a Clip,
    /// Where it is now, in seconds. Negative while it loads
    at: f64,
    skips: &'a [UserId],
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    queue: &'a [Clip],
    is_on: bool,
    /// `None` too when nobody is there to watch: it waits
    playing: Option<PlayingView<'a>>,
}

impl Playing {
    fn until(&self) -> Instant {
        let length = match (self.length, self.clip.site) {
            (Some(length), _) => length + TAIL,
            (None, _) if self.clip.is_film => MAX_LENGTH,
            (None, Site::Twitch) => TWITCH_CLIP + TAIL,
            (None, Site::Youtube) => UNKNOWN_LENGTH,
        };
        self.since + length
    }
}

impl Clips {
    pub fn view(&self, now: Instant) -> View<'_> {
        View {
            queue: &self.queue,
            is_on: self.is_on,
            playing: self.playing.as_ref().map(|playing| PlayingView {
                clip: &playing.clip,
                at: now.saturating_duration_since(playing.since).as_secs_f64()
                    - playing.since.saturating_duration_since(now).as_secs_f64(),
                skips: &playing.skips,
            }),
        }
    }

    /// Of what's on
    pub fn title(&self) -> Option<&str> {
        Some(&self.playing.as_ref()?.clip.title)
    }

    pub fn until(&self) -> Option<Instant> {
        self.playing.as_ref().map(Playing::until)
    }

    /// Goes on to the next one when it's time, as long as there's an audience
    pub fn update(&mut self, has_audience: bool, now: Instant) -> bool {
        let is_over = self.until().is_some_and(|until| now >= until);
        if is_over {
            self.playing = None;
        }
        if !self.is_on || self.playing.is_some() {
            return is_over;
        }
        if self.queue.is_empty() {
            self.is_on = false;
            return true;
        }
        if has_audience {
            self.playing = Some(Playing {
                clip: self.queue.remove(0),
                since: now + LEAD,
                length: None,
                skips: Vec::new(),
            });
        }
        is_over || has_audience
    }

    /// Votes for it when it's already in the queue. `is_tv_free` when no channel would be cut
    pub fn add(
        &mut self,
        member: &DiscordProfile,
        (site, video): (Site, &str),
        title: &str,
        is_tv_free: bool,
    ) -> bool {
        let is_valid = match site {
            Site::Youtube => is_youtube_video(video),
            Site::Twitch => {
                (1..=MAX_TWITCH_SLUG_CHARS).contains(&video.len())
                    && video
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
            }
        };
        if !is_valid {
            return false;
        }
        let same = |clip: &&mut Clip| clip.site == site && clip.video == video;
        if let Some(clip) = self.queue.iter_mut().find(same) {
            if clip.votes.contains(&member.user_id) {
                return false;
            }
            clip.votes.push(member.user_id);
            self.sort();
            return true;
        }
        let own = self
            .queue
            .iter()
            .filter(|clip| clip.member.user_id == member.user_id);
        if own.count() >= MAX_CLIPS_EACH || self.queue.len() >= MAX_CLIPS {
            return false;
        }
        let title = title.split_whitespace().join(" ");
        self.queue.push(Clip {
            id: self.next_id,
            site,
            video: video.to_owned(),
            title: title.chars().take(MAX_TITLE_CHARS).collect(),
            member: member.clone(),
            votes: vec![member.user_id],
            is_film: false,
        });
        self.next_id += 1;
        self.sort();
        self.is_on |= is_tv_free;
        true
    }

    /// Instead of whatever is on, as soon as someone watches. The queue goes on after it
    pub fn show_film(&mut self, host: &DiscordProfile, video: &str, title: &str) {
        self.queue.retain(|clip| !clip.is_film);
        self.queue.push(Clip {
            id: self.next_id,
            site: Site::Youtube,
            video: video.to_owned(),
            title: title.to_owned(),
            member: host.clone(),
            votes: vec![host.user_id],
            is_film: true,
        });
        self.next_id += 1;
        self.sort();
        self.playing = None;
        self.is_on = true;
    }

    /// Or takes the vote back
    pub fn vote(&mut self, user_id: UserId, id: u32) -> bool {
        let Some(clip) = self.queue.iter_mut().find(|clip| clip.id == id) else {
            return false;
        };
        toggle(&mut clip.votes, user_id);
        self.sort();
        true
    }

    /// Only one's own
    pub fn remove(&mut self, user_id: UserId, id: u32) -> bool {
        let before = self.queue.len();
        self.queue
            .retain(|clip| clip.id != id || clip.member.user_id != user_id);
        self.queue.len() < before
    }

    /// Half of the `audience` is enough. So is whoever added it, or anyone for clips of Twitch: only
    /// people see that they're over. `id` is the one they saw: it could have just ended
    pub fn skip(&mut self, user_id: UserId, id: u32, audience: &[UserId]) -> bool {
        let Some(playing) = self.playing.as_mut().filter(|p| p.clip.id == id) else {
            return false;
        };
        toggle(&mut playing.skips, user_id);
        let skips = playing
            .skips
            .iter()
            .filter(|id| audience.contains(id))
            .count();
        let is_alone_enough =
            playing.clip.site == Site::Twitch || playing.clip.member.user_id == user_id;
        if is_alone_enough || (skips > 0 && skips * 2 >= audience.len()) {
            self.playing = None;
        }
        true
    }

    /// The first player that knows how long it is, in seconds
    pub fn set_length(&mut self, id: u32, seconds: f64) -> bool {
        let Some(playing) = self.playing.as_mut() else {
            return false;
        };
        let is_wanted = playing.clip.id == id && playing.length.is_none();
        if !is_wanted || !(1.0..=MAX_LENGTH.as_secs_f64()).contains(&seconds) {
            return false;
        }
        playing.length = Some(Duration::from_secs_f64(seconds));
        true
    }

    /// Instead of the channel
    pub fn start(&mut self) -> bool {
        let can_start = !self.is_on && !self.queue.is_empty();
        self.is_on |= can_start;
        can_start
    }

    /// The queue stays
    pub fn stop(&mut self) -> bool {
        self.playing = None;
        std::mem::take(&mut self.is_on)
    }

    fn sort(&mut self) {
        self.queue
            .sort_by_key(|clip| (!clip.is_film, std::cmp::Reverse(clip.votes.len()), clip.id));
    }
}

fn toggle(people: &mut Vec<UserId>, user_id: UserId) {
    let before = people.len();
    people.retain(|id| *id != user_id);
    if people.len() == before {
        people.push(user_id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Viewer {id}"),
            avatar_url: None,
        }
    }

    fn add(clips: &mut Clips, id: u64, video: &str) -> bool {
        clips.add(&member(id), (Site::Youtube, video), " A \n title ", true)
    }

    fn videos(clips: &Clips) -> Vec<&str> {
        clips.queue.iter().map(|clip| &clip.video[10..]).collect()
    }

    fn on(clips: &Clips) -> Option<&str> {
        Some(&clips.playing.as_ref()?.clip.video)
    }

    #[test]
    fn the_most_voted_is_next() {
        let mut clips = Clips::default();
        assert!(!add(&mut clips, 1, "short"));
        assert!(!clips.add(&member(1), (Site::Twitch, "a&parent=b"), "", true));
        for (id, video) in [(1, "video-----1"), (2, "video-----2"), (3, "video-----3")] {
            assert!(add(&mut clips, id, video));
        }
        assert_eq!(clips.queue[0].title, "A title");
        // The same one is a vote
        assert!(add(&mut clips, 1, "video-----3"));
        assert!(!add(&mut clips, 1, "video-----3"));
        assert_eq!(videos(&clips), ["3", "1", "2"]);
        let (first, second) = (UserId::new(1), UserId::new(2));
        assert!(clips.vote(first, 1) && clips.vote(second, 0) && clips.vote(first, 2));
        assert_eq!(videos(&clips), ["1", "2", "3"]);
        assert!(!clips.remove(second, 0));
        assert!(clips.remove(first, 0));
        for i in 0..MAX_CLIPS_EACH {
            assert!(add(&mut clips, 7, &format!("another---{i}")));
        }
        assert!(!add(&mut clips, 7, "another---x"));
    }

    #[test]
    fn they_follow_each_other_while_someone_watches() {
        let mut clips = Clips::default();
        let mut now = Instant::now();
        assert!(!clips.update(true, now));
        for video in ["video-----1", "video-----2", "video-----3"] {
            add(&mut clips, 1, video);
        }
        assert!(!clips.update(false, now));
        assert!(clips.update(true, now));
        assert_eq!(on(&clips), Some("video-----1"));
        assert_eq!(clips.view(now).playing.unwrap().at, -3.0);
        assert!(!clips.set_length(1, 20.0) && !clips.set_length(0, f64::NAN));
        assert!(clips.set_length(0, 20.0));
        // Only the first one
        assert!(!clips.set_length(0, 2.0));
        now += LEAD + Duration::from_secs(20);
        assert!(!clips.update(true, now));
        assert_eq!(clips.view(now).playing.unwrap().at, 20.0);
        now += TAIL;
        // Everyone left
        assert!(clips.update(false, now));
        assert!(on(&clips).is_none() && !clips.update(false, now));
        assert!(clips.update(true, now));
        assert_eq!(on(&clips), Some("video-----2"));

        assert!(clips.stop() && on(&clips).is_none());
        assert!(!clips.update(true, now));
        assert!(clips.start() && clips.update(true, now));
        // Nobody's player could play it
        now += LEAD + UNKNOWN_LENGTH;
        assert!(clips.update(true, now));
        assert!(!clips.is_on && !clips.start());
    }

    #[test]
    fn a_channel_isnt_cut() {
        let mut clips = Clips::default();
        clips.add(&member(1), (Site::Twitch, "FunnyClip-1_a"), "", false);
        assert!(!clips.update(true, Instant::now()));
        assert!(clips.start() && clips.update(true, Instant::now()));
    }

    #[test]
    fn a_film_comes_first_and_is_waited_for() {
        let mut clips = Clips::default();
        let now = Instant::now();
        for video in ["video-----1", "video-----2"] {
            add(&mut clips, 1, video);
        }
        clips.update(true, now);
        clips.show_film(&member(9), "the-film---", "The Bird");
        // Nobody is there yet, and votes don't change that
        assert!(add(&mut clips, 3, "video-----2") && !clips.update(false, now));
        assert!(clips.update(true, now));
        assert_eq!(
            (on(&clips), clips.title()),
            (Some("the-film---"), Some("The Bird"))
        );
        // The stream is late
        let later = now + LEAD + UNKNOWN_LENGTH * 10;
        assert!(!clips.update(true, later));
        assert!(clips.set_length(2, 60.0) && clips.update(true, later));
        assert_eq!(on(&clips), Some("video-----2"));
    }

    #[test]
    fn half_of_the_audience_skips() {
        let mut clips = Clips::default();
        let now = Instant::now();
        for video in ["video-----1", "video-----2"] {
            add(&mut clips, 1, video);
        }
        clips.update(true, now);
        let audience = [1, 2, 3, 4].map(UserId::new);
        // Not the one that's on
        assert!(!clips.skip(audience[1], 1, &audience));
        clips.skip(audience[1], 0, &audience);
        // Changed their mind
        clips.skip(audience[1], 0, &audience);
        clips.skip(audience[2], 0, &audience);
        assert_eq!(on(&clips), Some("video-----1"));
        clips.skip(audience[1], 0, &audience);
        assert!(on(&clips).is_none());
        clips.update(true, now);
        // It's theirs
        clips.skip(audience[0], 1, &audience);
        assert!(on(&clips).is_none());
    }
}
