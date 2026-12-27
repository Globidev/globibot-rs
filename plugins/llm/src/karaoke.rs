//! The karaoke stage of the gaming house: who sings, who's next, and the applause. The songs are
//! videos on YouTube. The player of the singer says where the song is, everyone else's follows.

use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

use globibot_core::storage::DiscordProfile;
use serde::Serialize;

const MAX_SONGS: usize = 12;
/// Then others can send the next one on stage: they didn't start, or don't stop
const START_WITHIN: Duration = Duration::from_secs(30);
const MAX_SONG: Duration = Duration::from_secs(10 * 60);
/// By the same person
const CLAP_EVERY: Duration = Duration::from_secs(1);
/// 👎, in the emotes of the website
const BOO: u8 = 6;

// ponytail: not saved, a restart ends the evening
#[derive(Debug, Default)]
pub struct Karaoke {
    /// The first one is on stage
    songs: Vec<Song>,
    next_song: u32,
    /// Since when the first one is
    on_stage_since: Option<Instant>,
    playing: Option<Playing>,
    applause: u32,
    claps: HashMap<u64, Instant>,
    last: Option<Performance>,
}

#[derive(Debug, Serialize)]
struct Song {
    id: u32,
    /// Their connection, like visitors
    singer: u64,
    member: DiscordProfile,
    /// On YouTube
    video: String,
}

/// Where the player of the singer is
#[derive(Debug)]
struct Playing {
    /// In seconds, at `since`
    at: f64,
    since: Instant,
    is_playing: bool,
    /// How many times they told us for this song
    changes: u32,
}

#[derive(Debug, Clone, Serialize)]
struct Performance {
    member: DiscordProfile,
    applause: u32,
}

#[derive(Debug, Serialize)]
struct PlayingView {
    /// Now
    at: f64,
    is_playing: bool,
    changes: u32,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    songs: &'a [Song],
    /// `None` until the singer starts
    playing: Option<PlayingView>,
    applause: u32,
    /// Of whoever sang before
    last: Option<&'a Performance>,
    /// Until others can send the next one on stage
    skip_in_ms: u64,
}

/// Whether it looks like the id of one
pub fn is_youtube_video(id: &str) -> bool {
    id.len() == 11
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
}

impl Karaoke {
    pub fn view(&self, now: Instant) -> View<'_> {
        View {
            songs: &self.songs,
            playing: self.playing.as_ref().map(|playing| {
                let elapsed = if playing.is_playing {
                    now.saturating_duration_since(playing.since).as_secs_f64()
                } else {
                    0.0
                };
                PlayingView {
                    at: playing.at + elapsed,
                    is_playing: playing.is_playing,
                    changes: playing.changes,
                }
            }),
            applause: self.applause,
            last: self.last.as_ref(),
            skip_in_ms: self
                .skippable_at()
                .map_or(0, |at| at.saturating_duration_since(now).as_millis() as u64),
        }
    }

    /// Nobody sings, nobody wants to
    /// By name
    pub fn singer_name(&self) -> Option<&str> {
        Some(&self.songs.first()?.member.username)
    }

    pub fn is_idle(&self) -> bool {
        self.songs.is_empty()
    }

    /// Whose voice carries far
    pub fn singer(&self) -> Option<u64> {
        self.playing.as_ref()?;
        Some(self.songs.first()?.singer)
    }

    /// One song each, then they can queue again
    pub fn queue(&mut self, id: u64, member: &DiscordProfile, video: &str, now: Instant) -> bool {
        let is_queued = self.songs.iter().any(|song| song.singer == id);
        if !is_youtube_video(video) || is_queued || self.songs.len() >= MAX_SONGS {
            return false;
        }
        self.songs.push(Song {
            id: self.next_song,
            singer: id,
            member: member.clone(),
            video: video.to_owned(),
        });
        self.next_song += 1;
        self.on_stage_since.get_or_insert(now);
        true
    }

    /// The player of the singer started, stopped or jumped
    pub fn play(&mut self, id: u64, at: f64, is_playing: bool, now: Instant) -> bool {
        let is_singer = self.songs.first().is_some_and(|song| song.singer == id);
        if !is_singer || !at.is_finite() || at < 0.0 {
            return false;
        }
        let changes = self.playing.as_ref().map_or(0, |playing| playing.changes) + 1;
        if changes == 1 {
            self.on_stage_since = Some(now);
        }
        self.playing = Some(Playing {
            at,
            since: now,
            is_playing,
            changes,
        });
        true
    }

    /// They sang to the end, changed their mind or left the house
    pub fn leave(&mut self, id: u64, now: Instant) -> bool {
        match self.songs.iter().position(|song| song.singer == id) {
            Some(0) => {
                self.next(now);
                true
            }
            Some(position) => {
                self.songs.remove(position);
                true
            }
            None => false,
        }
    }

    pub fn skip(&mut self, now: Instant) -> bool {
        let can_skip = self.skippable_at().is_some_and(|at| now >= at);
        if can_skip {
            self.next(now);
        }
        can_skip
    }

    /// `emote` is from someone who hears the singer
    pub fn applaud(&mut self, id: u64, emote: u8, now: Instant) -> bool {
        let is_early = |last: &Instant| now.saturating_duration_since(*last) < CLAP_EVERY;
        if emote == BOO
            || self.singer().is_none_or(|singer| singer == id)
            || self.claps.get(&id).is_some_and(is_early)
        {
            return false;
        }
        self.claps.insert(id, now);
        self.applause += 1;
        true
    }

    fn skippable_at(&self) -> Option<Instant> {
        let limit = if self.playing.is_some() {
            MAX_SONG
        } else {
            START_WITHIN
        };
        Some(self.on_stage_since? + limit)
    }

    fn next(&mut self, now: Instant) {
        let song = self.songs.remove(0);
        if self.playing.take().is_some() {
            self.last = Some(Performance {
                member: song.member,
                applause: self.applause,
            });
        }
        self.applause = 0;
        self.claps.clear();
        self.on_stage_since = (!self.songs.is_empty()).then_some(now);
    }
}

#[cfg(test)]
mod tests {
    use globibot_core::serenity::all::UserId;

    use super::*;

    const VIDEO: &str = "abc-DEF_123";

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Singer {id}"),
            avatar_url: None,
        }
    }

    #[test]
    fn singers_take_turns() {
        let mut karaoke = Karaoke::default();
        let now = Instant::now();
        for video in ["", "short", "abc-DEF_12\"", "abc-DEF_1234"] {
            assert!(!karaoke.queue(1, &member(1), video, now));
        }
        for id in 1..=3 {
            assert!(karaoke.queue(id, &member(id), VIDEO, now));
        }
        assert!(!karaoke.queue(1, &member(1), VIDEO, now));
        // Not their turn, and nobody is heard before they start
        assert!(!karaoke.play(2, 0.0, true, now));
        assert_eq!(karaoke.singer(), None);
        assert!(karaoke.play(1, 2.0, true, now));
        assert_eq!(karaoke.singer(), Some(1));

        let later = now + Duration::from_secs(5);
        assert_eq!(karaoke.view(later).playing.unwrap().at, 7.0);
        assert!(karaoke.play(1, 7.0, false, later));
        let playing = karaoke
            .view(later + Duration::from_secs(5))
            .playing
            .unwrap();
        assert_eq!((playing.at, playing.changes), (7.0, 2));

        assert!(karaoke.leave(2, later));
        assert!(karaoke.leave(1, later));
        assert!(!karaoke.leave(1, later));
        assert_eq!(karaoke.songs[0].singer, 3);
        assert!(karaoke.view(later).playing.is_none());
    }

    #[test]
    fn whoever_blocks_the_stage_can_be_skipped() {
        let mut karaoke = Karaoke::default();
        let mut now = Instant::now();
        assert!(!karaoke.skip(now));
        karaoke.queue(1, &member(1), VIDEO, now);
        karaoke.queue(2, &member(2), VIDEO, now);
        assert!(!karaoke.skip(now));
        now += START_WITHIN;
        assert!(karaoke.skip(now));
        // Never sang
        assert!(karaoke.last.is_none());

        karaoke.play(2, 0.0, true, now);
        assert!(!karaoke.skip(now + START_WITHIN));
        assert!(karaoke.skip(now + MAX_SONG));
        assert!(karaoke.songs.is_empty() && !karaoke.skip(now + MAX_SONG * 2));
    }

    #[test]
    fn applause_comes_from_others_once_a_second() {
        let mut karaoke = Karaoke::default();
        let now = Instant::now();
        karaoke.queue(1, &member(1), VIDEO, now);
        assert!(!karaoke.applaud(2, 3, now));
        karaoke.play(1, 0.0, true, now);
        assert!(!karaoke.applaud(1, 3, now));
        assert!(!karaoke.applaud(2, BOO, now));
        assert!(karaoke.applaud(2, 3, now));
        assert!(!karaoke.applaud(2, 5, now));
        assert!(karaoke.applaud(3, 5, now));
        assert!(karaoke.applaud(2, 5, now + CLAP_EVERY));
        karaoke.leave(1, now);
        assert_eq!(karaoke.last.as_ref().unwrap().applause, 3);
        assert_eq!(karaoke.applause, 0);
    }
}
