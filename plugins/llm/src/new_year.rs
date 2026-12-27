//! Every December 31, five minutes before midnight in Paris, calls everyone in the general channel
//! (`LLM_LOUNGE_CHANNEL_ID`) to the fireworks of the house. The party itself is the website's:
//! `newyear.ts` in `lore-museum`.

use std::{sync::Arc, time::Duration};

use globibot_core::{rpc, serenity::all::Timestamp};

use crate::{LlmPlugin, nightly_lore::HOUSE_URL, unix_now};

const CALL_SECS_BEFORE: u64 = 5 * 60;

/// Never returns, even with no channel set.
pub async fn call_everyone(plugin: Arc<LlmPlugin>, rpc: rpc::ProtocolClient) {
    let Some(channel_id) = plugin.lounge_channel_id else {
        return std::future::pending().await;
    };

    let mut midnight = next_midnight_to_call(unix_now());
    loop {
        // Never more than an hour at a time: the clock can jump
        let wait = (midnight - CALL_SECS_BEFORE).saturating_sub(unix_now());
        if wait > 0 {
            tokio::time::sleep(Duration::from_secs(wait.min(3600))).await;
            continue;
        }

        // Discord counts down on its own
        let text = format!(
            "🎆 Midnight in Paris <t:{midnight}:R>! Countdown, fireworks and champagne on the \
             terrace of the [Movie Night Gaming House](<{HOUSE_URL}>), come over!\n\
             -# Later tonight: London, New York, Chicago and Los Angeles"
        );
        match rpc
            .send_message(rpc::context::current(), channel_id, text)
            .await
        {
            Ok(Ok(_)) => tracing::info!("Called everyone for the new year"),
            Ok(Err(err)) => tracing::error!("New year message failed: {err:?}"),
            Err(err) => tracing::error!("New year message failed: {err:?}"),
        }
        midnight = next_midnight_to_call(unix_now());
    }
}

/// The next new year in Paris that's more than five minutes away: a restart never calls twice
fn next_midnight_to_call(now: u64) -> u64 {
    let year: u64 = Timestamp::from_unix_timestamp(now as i64)
        .expect("The clock is valid")
        .to_string()[..4]
        .parse()
        .expect("Dates start with their year");
    [year, year + 1]
        .map(|year| {
            Timestamp::parse(&format!("{year}-12-31T23:00:00Z"))
                .expect("A valid date")
                .unix_timestamp() as u64
        })
        .into_iter()
        .find(|midnight| midnight - CALL_SECS_BEFORE > now)
        .expect("Next year is far enough")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calls_once_a_year() {
        let at = |date: &str| Timestamp::parse(date).unwrap().unix_timestamp() as u64;
        let midnight = at("2026-12-31T23:00:00Z");
        assert_eq!(next_midnight_to_call(at("2026-12-27T12:00:00Z")), midnight);
        assert_eq!(next_midnight_to_call(at("2026-12-31T22:54:59Z")), midnight);
        let next = at("2027-12-31T23:00:00Z");
        assert_eq!(next_midnight_to_call(at("2026-12-31T22:55:00Z")), next);
        assert_eq!(next_midnight_to_call(at("2027-01-01T00:00:00Z")), next);
    }
}
