//! Web radios on the jukeboxes of the Movie House, while nobody's songs play. Every page plays them by
//! itself, straight from the station: this keeps which one is on at each, and looks for others in the
//! directory of Radio Browser. Only stations from here can be played, never an address that someone
//! sent.

use std::{collections::VecDeque, sync::Arc, time::Duration};

use axum::{
    Json,
    extract::{Query, State},
    http::StatusCode,
};
use globibot_core::storage::{self, DiscordProfile, StorageValue};
use itertools::Itertools;
use serde::{Deserialize, Serialize};

use crate::{LlmPlugin, museum::Museum};

const DIRECTORY: &str = "https://all.api.radio-browser.info/json/stations/search";
/// They ask programs to say what they are
const USER_AGENT: &str = "jukebox/1.0";
const TIMEOUT: Duration = Duration::from_secs(10);
/// Of each of the two searches, by name and by genre
const MAX_RESULTS: usize = 30;
const MAX_SEARCH_CHARS: usize = 60;
const MAX_NAME_CHARS: usize = 60;
const MAX_TAGS: usize = 3;
/// Stations people found, which can be played
const MAX_FOUND: usize = 1000;
/// What all browsers can play
const CODECS: [&str; 3] = ["MP3", "AAC", "AAC+"];

/// Always there: a name, which is also the id, what it plays, and where
const PRESETS: [(&str, &str, &str); 8] = [
    (
        "FIP",
        "a bit of everything",
        "https://icecast.radiofrance.fr/fip-midfi.mp3",
    ),
    (
        "FIP Jazz",
        "jazz",
        "https://icecast.radiofrance.fr/fipjazz-midfi.mp3",
    ),
    (
        "FIP Rock",
        "rock",
        "https://icecast.radiofrance.fr/fiprock-midfi.mp3",
    ),
    (
        "FIP Electro",
        "electro",
        "https://icecast.radiofrance.fr/fipelectro-midfi.mp3",
    ),
    (
        "FIP Groove",
        "funk, soul",
        "https://icecast.radiofrance.fr/fipgroove-midfi.mp3",
    ),
    (
        "Radio Paradise",
        "eclectic rock",
        "https://stream.radioparadise.com/mp3-128",
    ),
    (
        "Chillhop",
        "lo-fi",
        "https://streams.fluxfm.de/Chillhop/mp3-128/",
    ),
    (
        "Nightride FM",
        "synthwave",
        "https://stream.nightride.fm/nightride.mp3",
    ),
];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Station {
    id: String,
    name: String,
    /// What it plays, and its country when it's known
    about: String,
    url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Playing {
    station: Station,
    /// Who picked it
    member: DiscordProfile,
}

/// The ones that can be played
#[derive(Debug)]
pub struct Stations {
    presets: Vec<Station>,
    /// The latest last
    found: VecDeque<Station>,
}

/// Of one jukebox
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct Radio {
    playing: Option<Playing>,
}

pub const RADIOS_KEY: &str = "latest";

/// What's saved, for a restart not to change what's on: one per jukebox, by floor
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct Radios(pub Vec<Radio>);

impl StorageValue for Radios {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_radios";
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    presets: &'a [Station],
    /// Also while songs play: it goes on after them
    playing: Option<&'a Playing>,
}

impl Default for Stations {
    fn default() -> Self {
        let preset = |(name, about, url): (&str, &str, &str)| Station {
            id: name.to_owned(),
            name: name.to_owned(),
            about: about.to_owned(),
            url: url.to_owned(),
        };
        Self {
            presets: PRESETS.map(preset).into(),
            found: VecDeque::new(),
        }
    }
}

impl Stations {
    pub fn view<'a>(&'a self, radio: &'a Radio) -> View<'a> {
        View {
            presets: &self.presets,
            playing: radio.playing(),
        }
    }

    /// The one of that floor as it was saved, also when it was off. The address of a preset may have
    /// changed since. A floor that's new gets its `first` station, from the bot
    pub fn restore(&self, saved: Option<Radio>, first: &str, bot: &DiscordProfile) -> Radio {
        let Some(mut radio) = saved else {
            let mut radio = Radio::default();
            radio.tune(self, bot, Some(first));
            return radio;
        };
        if let Some(Playing { station, .. }) = &mut radio.playing
            && let Some(preset) = self.presets.iter().find(|preset| preset.id == station.id)
        {
            *station = preset.clone();
        }
        radio
    }

    pub fn found(&mut self, stations: &[Station]) {
        self.found.retain(|known| !stations.contains(known));
        self.found.extend(stations.iter().cloned());
        let extra = self.found.len().saturating_sub(MAX_FOUND);
        self.found.drain(..extra);
    }
}

impl Radio {
    pub fn playing(&self) -> Option<&Playing> {
        self.playing.as_ref()
    }

    pub fn name(&self) -> Option<&str> {
        Some(&self.playing.as_ref()?.station.name)
    }

    /// Off without a station
    pub fn tune(&mut self, stations: &Stations, member: &DiscordProfile, id: Option<&str>) -> bool {
        let Some(id) = id else {
            return self.playing.take().is_some();
        };
        if self
            .playing
            .as_ref()
            .is_some_and(|playing| playing.station.id == id)
        {
            return false;
        }
        let mut known = stations.presets.iter().chain(&stations.found);
        let Some(station) = known.find(|station| station.id == id) else {
            return false;
        };
        self.playing = Some(Playing {
            station: station.clone(),
            member: member.clone(),
        });
        true
    }
}

#[derive(Debug, Deserialize)]
struct Listed {
    stationuuid: String,
    name: String,
    url_resolved: String,
    codec: String,
    /// 1 for a kind of stream that not every browser plays
    hls: u8,
    #[serde(default)]
    tags: String,
    #[serde(default)]
    countrycode: String,
    #[serde(default)]
    votes: i64,
}

/// The ones that pages can play, the most popular first
fn playable(listed: Vec<Listed>) -> Vec<Station> {
    let short = |text: &str| -> String {
        let text = text.split_whitespace().join(" ");
        text.chars().take(MAX_NAME_CHARS).collect()
    };
    listed
        .into_iter()
        .filter(|station| {
            station.hls == 0
                && station.url_resolved.starts_with("https://")
                && CODECS.contains(&station.codec.as_str())
                && !station.name.trim().is_empty()
        })
        .sorted_by_key(|station| std::cmp::Reverse(station.votes))
        // Many are listed again and again
        .unique_by(|station| station.url_resolved.clone())
        .map(|station| {
            let tags = station.tags.split(',').map(str::trim);
            let tags = tags.filter(|tag| !tag.is_empty()).take(MAX_TAGS);
            let country = Some(station.countrycode.trim()).filter(|code| !code.is_empty());
            Station {
                name: short(&station.name),
                about: short(&country.into_iter().chain(tags).join(", ")),
                id: station.stationuuid,
                url: station.url_resolved,
            }
        })
        .collect()
}

async fn search(http: &reqwest::Client, by: &str, text: &str) -> reqwest::Result<Vec<Listed>> {
    let limit = MAX_RESULTS.to_string();
    http.get(DIRECTORY)
        .query(&[
            (by, text),
            ("limit", &limit),
            ("order", "votes"),
            ("reverse", "true"),
            ("hidebroken", "true"),
            ("is_https", "true"),
        ])
        .header(reqwest::header::USER_AGENT, USER_AGENT)
        .timeout(TIMEOUT)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await
}

#[derive(Debug, Deserialize)]
pub struct WebSearchQuery {
    text: String,
}

pub async fn web_search(
    State(plugin): State<Arc<LlmPlugin>>,
    State(museum): State<Arc<Museum>>,
    Query(WebSearchQuery { text }): Query<WebSearchQuery>,
) -> Result<Json<Vec<Station>>, StatusCode> {
    let text = text.trim();
    if text.is_empty() || text.chars().count() > MAX_SEARCH_CHARS {
        return Err(StatusCode::BAD_REQUEST);
    }
    let http = plugin.llm_client.http();
    // Genres are in lowercase there
    let genre = text.to_lowercase();
    let (by_name, by_genre) =
        tokio::try_join!(search(http, "name", text), search(http, "tag", &genre)).map_err(
            |err| {
                tracing::warn!("Failed to search for radios: {err}");
                StatusCode::BAD_GATEWAY
            },
        )?;
    let stations = playable(by_name.into_iter().chain(by_genre).collect());
    museum.found_stations(&stations);
    Ok(Json(stations))
}

#[cfg(test)]
mod tests {
    use globibot_core::serenity::all::UserId;
    use serde_json::json;

    use super::*;

    fn listed(id: &str, url: &str, codec: &str, votes: i64) -> Listed {
        serde_json::from_value(json!({
            "stationuuid": id, "name": format!(" Radio  {id}"), "url_resolved": url,
            "codec": codec, "hls": 0, "tags": "jazz,, soul,funk,disco", "countrycode": "FR",
            "votes": votes, "bitrate": 128
        }))
        .unwrap()
    }

    #[test]
    fn only_lists_what_pages_can_play() {
        let stations = playable(vec![
            listed("a", "https://a.example/a", "MP3", 1),
            listed("b", "http://b.example/b", "MP3", 9),
            listed("c", "https://c.example/c", "OGG", 9),
            listed("d", "https://d.example/d", "AAC+", 5),
            listed("e", "https://d.example/d", "AAC+", 2),
            Listed {
                hls: 1,
                ..listed("f", "https://f.example/f", "AAC", 9)
            },
        ]);
        assert_eq!(stations.iter().map(|it| &it.id).collect_vec(), ["d", "a"]);
        assert_eq!(stations[1].name, "Radio a");
        assert_eq!(stations[1].about, "FR, jazz, soul, funk");
    }

    #[test]
    fn only_plays_known_stations() {
        let member = DiscordProfile {
            user_id: UserId::new(1),
            username: "zoe".into(),
            avatar_url: None,
        };
        let mut radio = Radio::default();
        let mut known = Stations::default();
        assert!(!radio.tune(&known, &member, Some("https://evil.example")));
        assert!(!radio.tune(&known, &member, None));
        assert!(radio.tune(&known, &member, Some("FIP")));
        assert!(!radio.tune(&known, &member, Some("FIP")));
        let stations = playable(vec![listed("a", "https://a.example/a", "MP3", 1)]);
        assert!(!radio.tune(&known, &member, Some("a")));
        known.found(&stations);
        known.found(&stations);
        assert_eq!(known.found.len(), 1);
        assert!(radio.tune(&known, &member, Some("a")));
        assert_eq!(radio.name(), Some("Radio a"));
        assert!(radio.tune(&known, &member, None));
        assert_eq!(radio.name(), None);
    }

    #[test]
    fn a_restart_changes_nothing() {
        let member = |name: &str| DiscordProfile {
            user_id: UserId::new(1),
            username: name.into(),
            avatar_url: None,
        };
        let mut known = Stations::default();
        known.found(&playable(vec![listed(
            "a",
            "https://a.example/a",
            "MP3",
            1,
        )]));
        let mut radios = Radios(vec![Radio::default(); 3]);
        radios.0[0].tune(&known, &member("zoe"), Some("a"));
        radios.0[1].tune(&known, &member("zoe"), Some("FIP"));
        radios.0[1].playing.as_mut().unwrap().station.url = "https://old.example".into();

        let saved = serde_json::to_string(&radios).unwrap();
        let Radios(saved) = serde_json::from_str(&saved).unwrap();
        let mut saved = saved.into_iter();
        // Nobody has searched for anything yet
        let known = Stations::default();
        let mut restore = || known.restore(saved.next(), "Chillhop", &member("bot"));
        let found = restore().playing.unwrap();
        assert_eq!(found.station.url, "https://a.example/a");
        assert_eq!(found.member.username, "zoe");
        assert_eq!(restore().playing.unwrap().station.url, PRESETS[0].2);
        assert_eq!(restore().name(), None, "it was off");
        assert_eq!(restore().name(), Some("Chillhop"), "a new floor");
    }

    #[tokio::test]
    #[ignore = "asks the directory"]
    async fn finds_stations() {
        let http = reqwest::Client::new();
        let found = playable(search(&http, "tag", "jazz").await.unwrap());
        for station in &found {
            println!("{station:?}");
        }
        assert!(!found.is_empty());
    }
}
