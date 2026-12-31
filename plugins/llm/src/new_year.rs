//! Every December 31, five minutes before midnight in Paris, calls everyone in the general channel
//! (`LLM_LOUNGE_CHANNEL_ID`) to the fireworks of the house, then a small line for each city after it.
//! The party itself is the website's: `newyear.ts` in `lore-museum`, with the same cities.

use std::{sync::Arc, time::Duration};

use globibot_core::{rpc, serenity::all::Timestamp};

use crate::{LlmPlugin, nightly_lore::HOUSE_URL, unix_now};

const CALL_SECS_BEFORE: u64 = 5 * 60;
/// With how many hours after Paris it's midnight there
const CITIES: [(&str, u64); 5] = [
    ("Paris", 0),
    ("London", 1),
    ("New York", 6),
    ("Chicago", 7),
    ("Los Angeles", 9),
];

/// Never returns, even with no channel set.
pub async fn call_everyone(plugin: Arc<LlmPlugin>, rpc: rpc::ProtocolClient) {
    let Some(channel_id) = plugin.lounge_channel_id else {
        return std::future::pending().await;
    };

    let (mut city, mut midnight) = next_midnight_to_call(unix_now());
    loop {
        // Never more than an hour at a time: the clock can jump
        let wait = (midnight - CALL_SECS_BEFORE).saturating_sub(unix_now());
        if wait > 0 {
            tokio::time::sleep(Duration::from_secs(wait.min(3600))).await;
            continue;
        }

        let text = message(city, midnight);
        match rpc
            .send_message(rpc::context::current(), channel_id, text)
            .await
        {
            Ok(Ok(_)) => tracing::info!("Called everyone for the new year"),
            Ok(Err(err)) => tracing::error!("New year message failed: {err:?}"),
            Err(err) => tracing::error!("New year message failed: {err:?}"),
        }
        (city, midnight) = next_midnight_to_call(unix_now());
    }
}

/// Discord counts down on its own
fn message(city: &str, midnight: u64) -> String {
    if city == CITIES[0].0 {
        format!(
            "🎆 Midnight in Paris <t:{midnight}:R>! Countdown, fireworks and champagne on the \
             terrace of the [Movie House](<{HOUSE_URL}>), come over!\n\
             -# Later tonight: London, New York, Chicago and Los Angeles"
        )
    } else {
        format!("-# 🎆 Midnight in {city} <t:{midnight}:R>")
    }
}

/// The next new year of a city that's more than five minutes away: a restart never calls twice
fn next_midnight_to_call(now: u64) -> (&'static str, u64) {
    let year: u64 = Timestamp::from_unix_timestamp(now as i64)
        .expect("The clock is valid")
        .to_string()[..4]
        .parse()
        .expect("Dates start with their year");
    // On January 1 the night began last year
    [year - 1, year, year + 1]
        .into_iter()
        .flat_map(|year| {
            let paris = Timestamp::parse(&format!("{year}-12-31T23:00:00Z"))
                .expect("A valid date")
                .unix_timestamp() as u64;
            CITIES.map(|(city, hours)| (city, paris + hours * 3600))
        })
        .find(|(_, midnight)| midnight - CALL_SECS_BEFORE > now)
        .expect("Next year is far enough")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calls_once_per_city_and_year() {
        let at = |date: &str| Timestamp::parse(date).unwrap().unix_timestamp() as u64;
        let mut now = at("2026-12-27T12:00:00Z");
        for (city, midnight) in [
            ("Paris", "2026-12-31T23:00:00Z"),
            ("London", "2027-01-01T00:00:00Z"),
            ("New York", "2027-01-01T05:00:00Z"),
            ("Chicago", "2027-01-01T06:00:00Z"),
            ("Los Angeles", "2027-01-01T08:00:00Z"),
            ("Paris", "2027-12-31T23:00:00Z"),
        ] {
            let midnight = at(midnight);
            assert_eq!(next_midnight_to_call(now), (city, midnight));
            assert_eq!(next_midnight_to_call(midnight - 301), (city, midnight));
            // When it's called
            now = midnight - 300;
        }
    }

    #[test]
    fn only_paris_has_the_link() {
        for (city, _) in CITIES {
            let text = message(city, 1);
            assert!(text.contains(&format!("Midnight in {city} <t:1:R>")));
            assert_eq!(text.contains(HOUSE_URL), city == "Paris");
        }
    }
}
