//! Cable on the TVs of the Movie House: channels of Spelunkr (<https://spelunkr.tv>), which are videos of
//! the Internet Archive one after the other, at the same time for everyone. This reads what's on from
//! their timetable, the pages play the videos by themselves, straight from archive.org.
//!
//! Spelunkr lets anyone build on it: requests say who we are, the timetable is kept and asked for every 15
//! minutes at most, only some of the channels are here, and the pages say it's unofficial, with a link.

use std::{
    collections::{BTreeMap, HashMap},
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use anyhow::{Context, ensure};
use axum::{Json, extract::State};
use globibot_core::{serenity::all::Timestamp, storage::DiscordProfile};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize, de::DeserializeOwned};

use crate::{LlmPlugin, museum::Museum};

const DATA: &str = "https://data.spelunkr.tv/";
const USER_AGENT: &str = "globibot (spelunkr)";
/// They ask for 15 minutes at least
const REFRESH_EVERY: Duration = Duration::from_secs(20 * 60);
const TIMEOUT: Duration = Duration::from_secs(20);
/// Of what they send
const FORMAT: u32 = 1;
/// Pages only play what's there
const VIDEOS: &str = "https://archive.org/download/";
/// Today and tomorrow, in UTC
const DAYS: usize = 2;
/// How far ahead pages know what's on. They ask again long before
const AHEAD_MS: i64 = 6 * 3600 * 1000;

/// Some of theirs, by id: the whole lineup is for their website
pub const CHANNELS: [&str; 10] = [
    "saturday-morning",
    "rubber-hose",
    "computer-chronicles",
    "happy-trees",
    "late-nite-local",
    "come-on-down",
    "ray-gun",
    "it-came-from",
    "window-seat",
    "yulelog",
];

/// The channel a TV is on, when nothing else plays there
#[derive(Debug, Clone, Serialize)]
pub struct Cable {
    channel: &'static str,
    /// Who picked it
    member: DiscordProfile,
    /// Nobody did
    is_default: bool,
}

impl Cable {
    /// `None` when we don't have this one
    pub fn picked(channel: &str, member: &DiscordProfile) -> Option<Self> {
        let channel = CHANNELS.into_iter().find(|known| *known == channel)?;
        Some(Self {
            channel,
            member: member.clone(),
            is_default: false,
        })
    }

    /// What's on in the cinema until someone says otherwise
    pub fn default_of(bot: &DiscordProfile) -> Self {
        Self {
            channel: CHANNELS[0],
            member: bot.clone(),
            is_default: true,
        }
    }

    pub fn channel(&self) -> &'static str {
        self.channel
    }
}

#[derive(Debug, Deserialize)]
struct Timetable {
    format: u32,
    channels: HashMap<String, Days>,
}

#[derive(Debug, Deserialize)]
struct Days {
    /// Where each is. Another name when it changed
    days: BTreeMap<String, String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Day {
    format: u32,
    channel_info: Info,
    rows: Vec<Row>,
}

#[derive(Debug, Clone, Deserialize)]
struct Info {
    name: String,
    dial: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Row {
    start_ms: i64,
    length_ms: i64,
    /// What was skipped of the beginning
    #[serde(default)]
    in_ms: i64,
    /// `None` for the breaks
    tape: Option<Tape>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Tape {
    id: String,
    title: String,
    year: Option<String>,
    url: String,
    #[serde(default)]
    file_start_ms: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
struct Show {
    start_ms: i64,
    length_ms: i64,
    /// Where it starts in the video
    from_ms: i64,
    url: String,
    /// Its page on archive.org
    item: String,
    title: String,
    year: Option<String>,
}

#[derive(Debug)]
struct Channel {
    info: Info,
    /// By path
    days: BTreeMap<String, Vec<Show>>,
}

#[derive(Debug, Default)]
pub struct Lineup(Mutex<BTreeMap<&'static str, Channel>>);

#[derive(Debug, Serialize)]
struct ChannelView {
    id: &'static str,
    name: String,
    dial: u32,
    shows: Vec<Show>,
}

#[derive(Debug, Serialize)]
pub struct View {
    /// Clocks of computers can be wrong
    now_ms: i64,
    channels: Vec<ChannelView>,
}

impl Day {
    fn shows(self) -> Vec<Show> {
        let shows = self.rows.into_iter().filter_map(|row| {
            let tape = row.tape.filter(|tape| tape.url.starts_with(VIDEOS))?;
            Some(Show {
                start_ms: row.start_ms,
                length_ms: row.length_ms,
                from_ms: tape.file_start_ms + row.in_ms,
                url: tape.url,
                item: tape.id,
                title: tape.title,
                year: tape.year,
            })
        });
        shows.collect()
    }
}

impl Lineup {
    fn view(&self, now_ms: i64) -> View {
        let known = self.0.lock();
        let channels = CHANNELS.iter().filter_map(|id| {
            let Channel { info, days } = known.get(id)?;
            let mut shows: Vec<_> = days
                .values()
                .flatten()
                .filter(|show| {
                    show.start_ms + show.length_ms > now_ms && show.start_ms < now_ms + AHEAD_MS
                })
                .cloned()
                .collect();
            shows.sort_by_key(|show| show.start_ms);
            // The one of midnight is in both days
            shows.dedup_by_key(|show| show.start_ms);
            Some(ChannelView {
                id,
                name: info.name.clone(),
                dial: info.dial,
                shows,
            })
        });
        View {
            now_ms,
            channels: channels.collect(),
        }
    }

    async fn refresh(&self, http: &reqwest::Client) -> anyhow::Result<()> {
        let timetable: Timetable = get(http, "timetable.json").await?;
        ensure!(timetable.format == FORMAT, "another format");
        let today = Timestamp::now().to_string()[..10].to_string();
        for id in CHANNELS {
            let Some(Days { days }) = timetable.channels.get(id) else {
                self.0.lock().remove(id);
                continue;
            };
            let paths: Vec<_> = days
                .range(today.clone()..)
                .take(DAYS)
                .map(|day| day.1)
                .collect();
            for path in &paths {
                let is_known =
                    (self.0.lock().get(id)).is_some_and(|channel| channel.days.contains_key(*path));
                if is_known {
                    continue;
                }
                let day: Day = get(http, path).await?;
                ensure!(day.format == FORMAT, "another format");
                let mut known = self.0.lock();
                let channel = known.entry(id).or_insert_with(|| Channel {
                    info: day.channel_info.clone(),
                    days: BTreeMap::new(),
                });
                channel.info = day.channel_info.clone();
                channel.days.insert(path.to_string(), day.shows());
            }
            // Once the new ones are there
            if let Some(channel) = self.0.lock().get_mut(id) {
                channel.days.retain(|path, _| paths.contains(&path));
            }
        }
        Ok(())
    }
}

async fn get<T: DeserializeOwned>(http: &reqwest::Client, path: &str) -> anyhow::Result<T> {
    let response = http
        .get(format!("{DATA}{path}"))
        .header(reqwest::header::USER_AGENT, USER_AGENT)
        .timeout(TIMEOUT)
        .send()
        .await?
        .error_for_status()?;
    response.json().await.with_context(|| path.to_string())
}

fn now_ms() -> i64 {
    let since_1970 = SystemTime::now().duration_since(UNIX_EPOCH);
    since_1970.unwrap_or_default().as_millis() as i64
}

/// Until the plugin stops
pub async fn keep_fresh(plugin: Arc<LlmPlugin>, museum: Arc<Museum>) {
    loop {
        if let Err(err) = museum.lineup.refresh(plugin.llm_client.http()).await {
            tracing::warn!("Failed to read the channels of Spelunkr: {err:?}");
        }
        tokio::time::sleep(REFRESH_EVERY).await;
    }
}

pub async fn web_list(State(museum): State<Arc<Museum>>) -> Json<View> {
    Json(museum.lineup.view(now_ms()))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn says_what_is_on() {
        let row = |start: i64, length: i64, url: &str| {
            json!({
                "startMs": start, "lengthMs": length, "inMs": 5, "type": "tape",
                "tape": { "id": "Item", "title": "A show", "year": null, "url": url,
                          "fileStartMs": 100, "airMs": length }
            })
        };
        let good = format!("{VIDEOS}Item/a.mp4");
        let day = |rows: serde_json::Value| -> Day {
            serde_json::from_value(json!({
                "format": 1, "channelInfo": { "name": "TOONS", "dial": 4, "color": "#fff" }, "rows": rows
            }))
            .unwrap()
        };
        let today = day(json!([
            row(0, 1000, &good),
            { "startMs": 1000, "lengthMs": 50, "inMs": 0, "type": "break", "slides": [] },
            row(1050, 1000, &good),
            row(2050, 1000, "https://elsewhere.example/a.mp4"),
            row(3050, 1000, &good),
        ]));
        let tomorrow = day(json!([
            row(3050, 1000, &good),
            row(AHEAD_MS + 5000, 1000, &good)
        ]));
        let lineup = Lineup::default();
        let info = today.channel_info.clone();
        let days = [("a", today), ("b", tomorrow)];
        let days = days.map(|(path, day)| (path.to_string(), day.shows()));
        let channel = Channel {
            info,
            days: days.into(),
        };
        lineup.0.lock().insert(CHANNELS[1], channel);
        // The first one is over, one isn't from archive.org, one is too far away
        let view = lineup.view(1020);
        assert_eq!(view.channels.len(), 1);
        let starts: Vec<_> = view.channels[0].shows.iter().map(|s| s.start_ms).collect();
        assert_eq!(starts, [1050, 3050]);
        assert_eq!(view.channels[0].shows[0].from_ms, 105);
    }

    /// Asks Spelunkr: `cargo test -p globibot-plugin-llm reads_spelunkr -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn reads_spelunkr() {
        let lineup = Lineup::default();
        lineup.refresh(&reqwest::Client::new()).await.unwrap();
        let view = lineup.view(now_ms());
        for channel in &view.channels {
            let title = channel.shows.first().map(|show| &show.title);
            println!(
                "{} {}: {} {title:?}",
                channel.dial,
                channel.name,
                channel.shows.len()
            );
        }
        println!("{} bytes", serde_json::to_string(&view).unwrap().len());
        assert_eq!(view.channels.len(), CHANNELS.len());
        assert!(
            view.channels
                .iter()
                .all(|channel| !channel.shows.is_empty())
        );
        if let Ok(path) = std::env::var("CABLE_OUT") {
            std::fs::write(path, serde_json::to_string(&view).unwrap()).unwrap();
        }
    }
}
