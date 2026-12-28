//! The instruments of the music room of the Movie House: who plays which one. The website makes
//! their sounds: this only passes on which keys people press, and when.

use serde::{Deserialize, Serialize};

/// Same on the website: drums, piano, guitar, bass, saxophone
const INSTRUMENTS: usize = 5;
/// The website sends them about 12 times a second
const MAX_NOTES: usize = 24;
/// Like in MIDI
const MAX_PITCH: u8 = 127;

/// By instrument, the connection of who plays it
// ponytail: not saved, everyone picks theirs up again after a restart
#[derive(Debug, Default, Serialize)]
#[serde(transparent)]
pub struct Instruments([Option<u64>; INSTRUMENTS]);

/// The pitch, when it was on the clock of who plays, in milliseconds, and whether it starts or ends
#[derive(Debug, Deserialize, Serialize)]
pub struct Note(u8, u32, bool);

impl Instruments {
    /// Instead of the one they had
    pub fn take(&mut self, id: u64, instrument: u8) -> bool {
        let Some(None) = self.0.get(instrument as usize) else {
            return false;
        };
        self.put_down(id);
        self.0[instrument as usize] = Some(id);
        true
    }

    pub fn put_down(&mut self, id: u64) -> bool {
        let held = self.0.iter_mut().find(|player| **player == Some(id));
        held.and_then(Option::take).is_some()
    }

    pub fn can_play(&self, id: u64, notes: &[Note]) -> bool {
        self.0.contains(&Some(id))
            && (1..=MAX_NOTES).contains(&notes.len())
            && notes.iter().all(|&Note(pitch, ..)| pitch <= MAX_PITCH)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everyone_has_one_instrument_that_nobody_else_has() {
        let mut instruments = Instruments::default();
        assert!(instruments.take(1, 0));
        assert!(!instruments.take(1, 0));
        assert!(!instruments.take(2, 0));
        assert!(!instruments.take(2, INSTRUMENTS as u8));
        assert!(instruments.take(1, 3));
        assert!(instruments.take(2, 0));
        assert_eq!(instruments.0, [Some(2), None, None, Some(1), None]);
        assert!(instruments.put_down(1));
        assert!(!instruments.put_down(1));
    }

    #[test]
    fn only_who_has_one_plays() {
        let mut instruments = Instruments::default();
        let note = |pitch| Note(pitch, 0, true);
        assert!(!instruments.can_play(1, &[note(60)]));
        instruments.take(1, 1);
        assert!(instruments.can_play(1, &[note(60)]));
        assert!(!instruments.can_play(1, &[]));
        assert!(!instruments.can_play(1, &[note(MAX_PITCH + 1)]));
        let many = std::iter::repeat_with(|| note(60)).take(MAX_NOTES + 1);
        assert!(!instruments.can_play(1, &many.collect::<Vec<_>>()));
    }
}
