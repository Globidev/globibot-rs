//! The lore trivia of the gaming house: whose lore is this? People answer by standing on one of the
//! four lanes of the dance floor. Whoever is right gets a point, the others fall through it.

use std::{
    collections::BTreeMap,
    time::{Duration, Instant},
};

use globibot_core::{serenity::all::UserId, storage::DiscordProfile};
use itertools::Itertools;
use rand::seq::{IndexedRandom, SliceRandom};
use serde::Serialize;

use crate::trivia::redact;

const ANSWERS: usize = 4;
const ROUNDS: usize = 8;
/// With the same person as the right answer
const MAX_ROUNDS_EACH: usize = 2;
/// Longer ones can't be read in time, shorter ones say nothing
const FACT_CHARS: std::ops::RangeInclusive<usize> = 12..=220;

const READY_FOR: Duration = Duration::from_secs(8);
const ASK_FOR: Duration = Duration::from_secs(16);
const REVEAL_FOR: Duration = Duration::from_secs(7);
const OVER_FOR: Duration = Duration::from_secs(12);
/// In a row, without anyone on the dance floor
const MAX_EMPTY_ROUNDS: u8 = 2;

// The dance floor, in meters. Same on the website
const MIDDLE: (f32, f32) = (0.0, 4.0);
const SIZE: (f32, f32) = (7.2, 4.5);

/// The lane at a position in the house, from west to east
pub fn lane_at(x: f32, z: f32) -> Option<usize> {
    let across = (x - MIDDLE.0) / SIZE.0 + 0.5;
    let is_on_it = (0.0..1.0).contains(&across) && (z - MIDDLE.1).abs() <= SIZE.1 / 2.0;
    is_on_it.then_some((across * ANSWERS as f32) as usize)
}

#[derive(Debug, Clone)]
pub struct Question {
    /// Without their name
    fact: String,
    answers: Vec<DiscordProfile>,
    right: usize,
}

/// `lore` is everyone's, with the text of their facts. Empty when there isn't enough of it
pub fn questions(lore: &[(DiscordProfile, Vec<String>)]) -> Vec<Question> {
    let mut rng = rand::rng();
    let mut facts = lore
        .iter()
        .flat_map(|(member, facts)| facts.iter().map(move |fact| (member, fact)))
        .map(|(member, fact)| (member, hide_name(fact, member)))
        .filter(|(_, fact)| FACT_CHARS.contains(&fact.chars().count()))
        .collect_vec();
    facts.shuffle(&mut rng);

    let members = facts
        .iter()
        .map(|(member, _)| *member)
        .unique_by(|member| member.user_id)
        .collect_vec();
    if members.len() < ANSWERS {
        return Vec::new();
    }
    let mut rounds_by_user = BTreeMap::<UserId, usize>::new();
    facts
        .into_iter()
        .filter(|(member, _)| {
            let rounds = rounds_by_user.entry(member.user_id).or_default();
            *rounds += 1;
            *rounds <= MAX_ROUNDS_EACH
        })
        .take(ROUNDS)
        .map(|(member, fact)| {
            let others = members
                .iter()
                .copied()
                .filter(|other| other.user_id != member.user_id)
                .collect_vec();
            let mut answers = others
                .choose_multiple(&mut rng, ANSWERS - 1)
                .map(|other| (*other).clone())
                .collect_vec();
            let right = rand::random_range(0..ANSWERS);
            answers.insert(right, member.clone());
            Question {
                fact,
                answers,
                right,
            }
        })
        .collect()
}

/// Facts often start with it, or with a part of it
fn hide_name(fact: &str, member: &DiscordProfile) -> String {
    let mention = format!("<@{}>", member.user_id);
    let name = &member.username;
    // Not "the", in longer names
    let parts = name.split_whitespace().filter(|part| part.len() > 3);
    parts.fold(redact(fact.trim(), &mention, name), |fact, part| {
        redact(&fact, &mention, part)
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Phase {
    /// People come to the dance floor
    Ready,
    Asking,
    Revealing,
    Over,
}

// ponytail: not saved, a restart ends the game
#[derive(Debug)]
pub struct Trivia {
    questions: Vec<Question>,
    round: usize,
    phase: Phase,
    until: Instant,
    scores: BTreeMap<UserId, Score>,
    /// The lanes people were on when the time was up, by their connection
    stood: BTreeMap<u64, usize>,
    empty_rounds: u8,
}

#[derive(Debug, Clone, Serialize)]
struct Score {
    member: DiscordProfile,
    points: u32,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    phase: Phase,
    /// Until the next phase
    left_ms: u64,
    /// From 1
    round: usize,
    rounds: usize,
    /// `None` before the first one
    fact: Option<&'a str>,
    answers: &'a [DiscordProfile],
    /// Only once the time is up
    right: Option<usize>,
    stood: &'a BTreeMap<u64, usize>,
    /// The best first
    scores: Vec<&'a Score>,
}

impl Trivia {
    /// `None` without questions
    pub fn new(questions: Vec<Question>, now: Instant) -> Option<Self> {
        (!questions.is_empty()).then(|| Self {
            questions,
            round: 0,
            phase: Phase::Ready,
            until: now + READY_FOR,
            scores: BTreeMap::new(),
            stood: BTreeMap::new(),
            empty_rounds: 0,
        })
    }

    pub fn until(&self) -> Instant {
        self.until
    }

    pub fn view(&self, now: Instant) -> View<'_> {
        let question = matches!(self.phase, Phase::Asking | Phase::Revealing)
            .then(|| &self.questions[self.round]);
        View {
            phase: self.phase,
            left_ms: self.until.saturating_duration_since(now).as_millis() as u64,
            round: self.round + 1,
            rounds: self.questions.len(),
            fact: question.map(|question| question.fact.as_str()),
            answers: question.map_or(&[], |question| &question.answers),
            right: question
                .filter(|_| self.phase == Phase::Revealing)
                .map(|question| question.right),
            stood: &self.stood,
            scores: self
                .scores
                .values()
                .sorted_by_key(|score| std::cmp::Reverse(score.points))
                .collect(),
        }
    }

    /// The time is up. `on_floor` is everyone on a lane, by connection. Returns whether it goes on
    pub fn next(
        &mut self,
        on_floor: &BTreeMap<u64, (DiscordProfile, usize)>,
        now: Instant,
    ) -> bool {
        let duration = match self.phase {
            Phase::Ready => {
                self.phase = Phase::Asking;
                ASK_FOR
            }
            Phase::Asking => {
                self.reveal(on_floor);
                REVEAL_FOR
            }
            Phase::Revealing => {
                self.stood.clear();
                let is_last = self.round + 1 == self.questions.len();
                if is_last || self.empty_rounds >= MAX_EMPTY_ROUNDS {
                    self.phase = Phase::Over;
                    OVER_FOR
                } else {
                    self.round += 1;
                    self.phase = Phase::Asking;
                    ASK_FOR
                }
            }
            Phase::Over => return false,
        };
        self.until = now + duration;
        true
    }

    fn reveal(&mut self, on_floor: &BTreeMap<u64, (DiscordProfile, usize)>) {
        self.phase = Phase::Revealing;
        self.stood = on_floor
            .iter()
            .map(|(id, (_, lane))| (*id, *lane))
            .collect();
        self.empty_rounds = if on_floor.is_empty() {
            self.empty_rounds + 1
        } else {
            0
        };
        let right = self.questions[self.round].right;
        // Once each, whatever they have open: in two tabs, one of them has to be right
        for (user_id, tabs) in on_floor
            .values()
            .into_group_map_by(|(member, _)| member.user_id)
        {
            let score = self.scores.entry(user_id).or_insert_with(|| Score {
                member: tabs[0].0.clone(),
                points: 0,
            });
            if tabs.len() == 1 && tabs[0].1 == right {
                score.points += 1;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64, username: &str) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: username.to_owned(),
            avatar_url: None,
        }
    }

    fn lore() -> Vec<(DiscordProfile, Vec<String>)> {
        (1..=6)
            .map(|id| {
                let facts = (0..5).map(|i| format!("Fact {i} about someone, number {id}"));
                (member(id, &format!("Someone{id}")), facts.collect())
            })
            .collect()
    }

    #[test]
    fn lanes_cover_the_dance_floor() {
        let at = |x| lane_at(x, 4.0);
        assert_eq!(
            [at(-3.5), at(-0.1), at(0.1), at(3.5)],
            [0, 1, 2, 3].map(Some)
        );
        assert_eq!([at(-3.7), at(3.7), lane_at(0.0, 7.0)], [None; 3]);
        assert_eq!(lane_at(f32::NAN, 4.0), None);
    }

    #[test]
    fn questions_have_one_right_answer_and_no_name() {
        let questions = questions(&lore());
        assert_eq!(questions.len(), ROUNDS);
        for question in &questions {
            assert_eq!(question.answers.len(), ANSWERS);
            assert!(question.answers.iter().map(|a| a.user_id).all_unique());
            let right = question.answers[question.right].user_id;
            assert!(question.fact.ends_with(&format!("number {right}")));
        }
        let most = questions.iter().counts_by(|q| q.answers[q.right].user_id);
        assert!(most.into_values().all(|rounds| rounds <= MAX_ROUNDS_EACH));
        assert!(super::questions(&lore()[..3]).is_empty());

        let bob = member(42, "Bob the Builder");
        assert_eq!(
            hide_name("bob the builder, or BUILDER (<@42>), owns the boat", &bob),
            "███, or ███ (███), owns the boat"
        );
    }

    #[test]
    fn whoever_stands_right_gets_a_point() {
        let now = Instant::now();
        assert!(Trivia::new(Vec::new(), now).is_none());
        let mut trivia = Trivia::new(questions(&lore()), now).unwrap();
        assert!(trivia.view(now).fact.is_none());
        let next = |trivia: &mut Trivia, on_floor: &[(u64, u64, usize)]| {
            let now = trivia.until();
            let on_floor = on_floor
                .iter()
                .map(|(id, user, lane)| (*id, (member(*user, "x"), *lane)))
                .collect();
            trivia.next(&on_floor, now)
        };
        assert!(next(&mut trivia, &[]));
        // Not before the time is up
        assert!(trivia.view(now).fact.is_some() && trivia.view(now).right.is_none());
        let right = trivia.questions[0].right;
        let wrong = (right + 1) % ANSWERS;
        // The third one hedges, with two tabs
        next(
            &mut trivia,
            &[(1, 1, right), (2, 2, wrong), (3, 3, right), (4, 3, wrong)],
        );
        let view = trivia.view(now);
        assert_eq!(view.right, Some(right));
        assert_eq!(view.stood[&2], wrong);
        let points = view.scores.iter().map(|score| score.points).collect_vec();
        assert_eq!(points, [1, 0, 0]);

        // Everyone leaves: it doesn't go on forever
        let mut phases = 0;
        while next(&mut trivia, &[]) {
            phases += 1;
        }
        assert_eq!(phases, 2 * usize::from(MAX_EMPTY_ROUNDS) + 1);
    }
}
