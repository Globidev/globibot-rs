//! The whiteboard of the Movie House, on which everyone draws at once. The website draws it: here
//! are only the strokes, in the order they were made.

use std::collections::BTreeMap;

use globibot_core::{
    serenity::all::UserId,
    storage::{self, DiscordProfile, StorageValue},
};
use serde::{Deserialize, Serialize};

/// In the pixels strokes are made of. Same on the website
const WIDTH: u16 = 4096;
const HEIGHT: u16 = 1024;
/// Same on the website. The first one is the eraser: white, like the board
const COLORS: u8 = 12;
const MAX_LINE_WIDTH: u8 = 100;
/// Longer ones go on as another stroke, for the oldest ones to be able to go one by one
const MAX_STROKE_POINTS: usize = 1_000;
/// Of the whole board: the oldest strokes go to make space for new ones. Less than 2 MB of JSON,
/// which is what limits it: pages load it whole, and draw it all again when something is erased
const MAX_POINTS: usize = 200_000;
/// How much space is made at once, for pages not to draw it all again with every line
const FREED_POINTS: usize = 2_000;
/// What a stroke takes besides its points, in points
const STROKE_POINTS: usize = 10;
/// How many times it can be brought back as it was
const MAX_WIPED: usize = 3;

pub const WHITEBOARD_KEY: &str = "latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Stroke {
    id: u64,
    by: UserId,
    color: u8,
    width: u8,
    /// x and y of each, one after the other
    points: Vec<u16>,
    /// The connection it's drawn from, which can add to it
    #[serde(skip)]
    visitor: u64,
}

impl Stroke {
    fn weight(&self) -> usize {
        self.points.len() / 2 + STROKE_POINTS
    }
}

/// What someone just drew
#[derive(Debug, Deserialize)]
pub struct Line {
    /// Or it goes on from their last one
    is_new: bool,
    color: u8,
    width: u8,
    points: Vec<u16>,
}

impl Line {
    fn is_valid(&self) -> bool {
        self.color < COLORS
            && (1..=MAX_LINE_WIDTH).contains(&self.width)
            && !self.points.is_empty()
            && self.points.len().is_multiple_of(2)
            && self
                .points
                .as_chunks::<2>()
                .0
                .iter()
                .all(|[x, y]| *x <= WIDTH && *y <= HEIGHT)
    }
}

/// Added to the board
#[derive(Debug, Serialize)]
pub struct Drawn {
    /// With only the new points
    stroke: Stroke,
    /// How many numbers the stroke had before
    from: usize,
    /// Who draws, with their first points
    artist: Option<DiscordProfile>,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    strokes: &'a [Stroke],
    /// Some may have nothing on it anymore
    artists: Vec<&'a DiscordProfile>,
    can_bring_back: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Whiteboard {
    /// The latest last
    strokes: Vec<Stroke>,
    /// What was wiped each time, the latest last
    wiped: Vec<Vec<Stroke>>,
    artists: BTreeMap<UserId, DiscordProfile>,
    last_id: u64,
}

impl StorageValue for Whiteboard {
    type Format = storage::JsonFormat;

    const REDIS_NS: &'static str = "llm_whiteboard";
}

impl Whiteboard {
    pub fn view(&self) -> View<'_> {
        View {
            strokes: &self.strokes,
            artists: self.artists.values().collect(),
            can_bring_back: !self.wiped.is_empty(),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.strokes.is_empty()
    }

    /// `visitor` is their connection. Also returns the strokes that made space for it
    pub fn draw(
        &mut self,
        visitor: u64,
        member: &DiscordProfile,
        line: &Line,
    ) -> Option<(Drawn, Vec<u64>)> {
        self.draw_up_to(MAX_POINTS, visitor, member, line)
    }

    pub fn draw_up_to(
        &mut self,
        max_points: usize,
        visitor: u64,
        member: &DiscordProfile,
        line: &Line,
    ) -> Option<(Drawn, Vec<u64>)> {
        if !line.is_valid() {
            return None;
        }
        let mut points = line.points.clone();
        // Not there anymore when it was just wiped
        let last = self
            .strokes
            .iter_mut()
            .rfind(|stroke| stroke.visitor == visitor)
            .filter(|_| !line.is_new);
        let drawn = match last {
            Some(last) if last.points.len() / 2 < MAX_STROKE_POINTS => {
                let from = last.points.len();
                last.points.extend(&points);
                Drawn {
                    stroke: Stroke {
                        points,
                        ..last.clone()
                    },
                    from,
                    artist: None,
                }
            }
            full => {
                if let Some(full) = full {
                    let end = full.points[full.points.len() - 2..].to_vec();
                    points.splice(0..0, end);
                }
                self.last_id += 1;
                let stroke = Stroke {
                    id: self.last_id,
                    by: member.user_id,
                    color: line.color,
                    width: line.width,
                    points,
                    visitor,
                };
                self.strokes.push(stroke.clone());
                self.artists.insert(member.user_id, member.clone());
                Drawn {
                    stroke,
                    from: 0,
                    artist: Some(member.clone()),
                }
            }
        };

        // ponytail: counted again with every line, a few thousand strokes at most
        let total = self.strokes.iter().map(Stroke::weight).sum::<usize>();
        let kept = if total > max_points {
            max_points - FREED_POINTS
        } else {
            max_points
        };
        let mut excess = total;
        let gone = self
            .strokes
            .iter()
            .take_while(|stroke| {
                let is_gone = excess > kept;
                excess = excess.saturating_sub(stroke.weight());
                is_gone
            })
            .count();
        let gone = self.strokes.drain(..gone).map(|stroke| stroke.id).collect();
        Some((drawn, gone))
    }

    /// Their last stroke
    pub fn undo(&mut self, user_id: UserId) -> Option<u64> {
        let last = self
            .strokes
            .iter()
            .rposition(|stroke| stroke.by == user_id)?;
        Some(self.strokes.remove(last).id)
    }

    /// Everything, or only what one person drew. Returns whether there was something
    pub fn wipe(&mut self, by: Option<UserId>) -> bool {
        let (wiped, kept): (Vec<_>, Vec<_>) = std::mem::take(&mut self.strokes)
            .into_iter()
            .partition(|stroke| by.is_none_or(|by| stroke.by == by));
        self.strokes = kept;
        if wiped.is_empty() {
            return false;
        }
        self.wiped.push(wiped);
        if self.wiped.len() > MAX_WIPED {
            self.wiped.remove(0);
        }
        // The ones who could still come back
        let strokes = self.strokes.iter().chain(self.wiped.iter().flatten());
        let artists: Vec<_> = strokes.map(|stroke| stroke.by).collect();
        self.artists.retain(|user_id, _| artists.contains(user_id));
        true
    }

    /// What was wiped last, where it was between the other strokes. Returns whether there was
    /// something. The next stroke makes space if that's too much
    pub fn bring_back(&mut self) -> bool {
        let Some(wiped) = self.wiped.pop() else {
            return false;
        };
        self.strokes.extend(wiped);
        self.strokes.sort_by_key(|stroke| stroke.id);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Member {id}"),
            avatar_url: None,
        }
    }

    fn line(is_new: bool, points: &[u16]) -> Line {
        Line {
            is_new,
            color: 1,
            width: 10,
            points: points.to_vec(),
        }
    }

    fn ids(board: &Whiteboard) -> Vec<u64> {
        board.strokes.iter().map(|stroke| stroke.id).collect()
    }

    #[test]
    fn people_draw_at_the_same_time() {
        let mut board = Whiteboard::default();
        let (alice, bob) = (member(1), member(2));
        let (drawn, _) = board.draw(10, &alice, &line(true, &[1, 2])).unwrap();
        assert_eq!((drawn.stroke.id, drawn.from), (1, 0));
        assert_eq!(drawn.artist.unwrap().username, "Member 1");
        board.draw(20, &bob, &line(true, &[5, 6])).unwrap();
        // Alice goes on with hers
        let (drawn, _) = board.draw(10, &alice, &line(false, &[3, 4])).unwrap();
        assert_eq!((drawn.stroke.id, drawn.from), (1, 2));
        assert_eq!(drawn.stroke.points, [3, 4]);
        assert_eq!(board.strokes[0].points, [1, 2, 3, 4]);

        // Outside of it, half a point, or no such color
        assert!(board.draw(10, &alice, &line(true, &[4097, 0])).is_none());
        assert!(board.draw(10, &alice, &line(true, &[1])).is_none());
        assert!(board.draw(10, &alice, &line(true, &[])).is_none());
        let invisible = Line {
            color: COLORS,
            ..line(true, &[1, 1])
        };
        assert!(board.draw(10, &alice, &invisible).is_none());

        assert_eq!(board.undo(alice.user_id), Some(1));
        assert_eq!(board.undo(alice.user_id), None);
        // What they were drawing is gone: the rest is a new one
        let (drawn, _) = board.draw(10, &alice, &line(false, &[7, 8])).unwrap();
        assert_eq!((drawn.stroke.id, drawn.from), (3, 0));
    }

    #[test]
    fn what_is_wiped_can_come_back() {
        let mut board = Whiteboard::default();
        assert!(!board.wipe(None) && !board.bring_back());
        for (visitor, id) in [(10, 1), (20, 2), (10, 1)] {
            board.draw(visitor, &member(id), &line(true, &[1, 1]));
        }
        assert!(board.wipe(Some(UserId::new(1))));
        assert_eq!(ids(&board), [2]);
        assert!(board.wipe(None));
        assert_eq!(board.view().artists.len(), 2);
        // A dot before wiping again doesn't make the rest go away
        board.draw(20, &member(2), &line(true, &[1, 1]));
        assert!(board.wipe(None));
        for expected in [vec![4], vec![2, 4], vec![1, 2, 3, 4]] {
            assert!(board.bring_back());
            assert_eq!(ids(&board), expected);
        }
        assert!(!board.view().can_bring_back);
    }

    #[test]
    fn the_oldest_strokes_make_space() {
        let mut board = Whiteboard::default();
        let points = [7; 80];
        board.draw(10, &member(1), &line(true, &points));
        let mut gone = Vec::new();
        for _ in 0..MAX_POINTS / 40 {
            gone.extend(board.draw(10, &member(1), &line(false, &points)).unwrap().1);
        }
        // Several at once, not one with every line
        assert_eq!(gone, [1, 2, 3, 4]);
        // Long ones are cut, without a gap
        assert!(board.strokes.len() > 30);
        assert!(board.strokes.iter().map(Stroke::weight).sum::<usize>() <= MAX_POINTS);
    }
}
