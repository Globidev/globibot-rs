//! The casino of the arena: slot machines, a roulette and a blackjack table. Only with chips of the
//! house, see [`purse`](crate::purse). Everything is drawn here, the website shows it.

use std::{
    collections::{BTreeMap, BTreeSet},
    time::{Duration, Instant},
};

use globibot_core::{serenity::all::UserId, storage::DiscordProfile};
use itertools::Itertools;
use rand::seq::{IndexedRandom, SliceRandom};
use serde::{Deserialize, Serialize};

use crate::purse::Purses;

/// What can be put down at once. Same on the website
const CHIPS: [u32; 4] = [5, 10, 25, 100];
/// On the board
const RICHEST: usize = 5;

/// Tables are sent as numbers: the machines, then these two. Same on the website
const MACHINES: usize = 5;
const ROULETTE: usize = MACHINES;
const BLACKJACK: usize = MACHINES + 1;

/// How many times each symbol is on a reel, and what three of them pay for each chip. Same order
/// on the website: cherries, lemon, pigeon, doner, gem
const SYMBOLS: [(u32, u32); 5] = [(6, 5), (5, 8), (4, 14), (3, 30), (2, 100)];
/// For two cherries
const TWO_CHERRIES: u32 = 2;
/// For the reels to stop. Same on the website
const REELS_TIME: Duration = Duration::from_millis(2_600);

const MAX_ROULETTE_PLAYERS: usize = 6;
const SEATS: usize = 4;
const BET_TIME: Duration = Duration::from_secs(20);
/// Same on the website
const BALL_TIME: Duration = Duration::from_secs(7);
const RESULT_TIME: Duration = Duration::from_secs(6);
const TURN_TIME: Duration = Duration::from_secs(20);
/// For the dealer to show each card. Same on the website
const CARD_TIME: Duration = Duration::from_millis(700);
const SHOWN_NUMBERS: usize = 10;
const DECKS: u8 = 4;

const RED: [u8; 18] = [
    1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
];
/// The numbers from 0, then the ones of `pays`. Same on the website
const SPOTS: u8 = 49;

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Action {
    Sit {
        table: usize,
    },
    Leave,
    /// Their slot machine
    Spin {
        chips: u32,
    },
    /// On the roulette, see [`SPOTS`]
    Bet {
        spot: u8,
        chips: u32,
    },
    /// Everything they've put on the roulette, or at the blackjack
    TakeBack,
    /// At the blackjack, before the cards
    Stake {
        chips: u32,
    },
    /// No need to wait for them
    Ready,
    Hit,
    Stand,
    /// Twice the stake, for a single card
    Double,
    /// Two cards that count the same become two hands, for the same stake again
    Split,
}

#[derive(Debug, Clone, Serialize)]
struct Player {
    id: u64,
    member: DiscordProfile,
}

#[derive(Debug, Clone, Serialize)]
pub struct Spin {
    machine: usize,
    id: u64,
    reels: [u8; 3],
    chips: u32,
    won: u32,
}

#[derive(Debug, Default)]
struct Machine {
    player: Option<Player>,
    busy_until: Option<Instant>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize)]
#[serde(rename_all = "snake_case")]
enum Phase {
    /// For someone to bet
    #[default]
    Waiting,
    Betting,
    /// The ball rolls, or people play their cards
    Playing,
    Over,
}

/// When `phase` ends, never while waiting
#[derive(Debug, Default)]
struct Clock {
    phase: Phase,
    until: Option<Instant>,
}

impl Clock {
    fn set(&mut self, phase: Phase, until: Instant) {
        *self = Self {
            phase,
            until: Some(until),
        };
    }

    /// The first bet starts it. False when it's too late to bet
    fn can_bet(&mut self, now: Instant) -> bool {
        if self.phase == Phase::Waiting {
            self.set(Phase::Betting, now + BET_TIME);
        }
        self.phase == Phase::Betting
    }

    fn left_ms(&self, now: Instant) -> u128 {
        let left = self.until.map(|until| until.saturating_duration_since(now));
        left.unwrap_or_default().as_millis()
    }
}

#[derive(Debug, Clone, Serialize)]
struct Bet {
    user_id: UserId,
    spot: u8,
    chips: u32,
}

#[derive(Debug, Default)]
struct Roulette {
    clock: Clock,
    players: Vec<Player>,
    ready: BTreeSet<UserId>,
    /// Also of who left since: they still count
    bets: Vec<Bet>,
    /// The latest last
    numbers: Vec<u8>,
}

/// For each chip, the one that was put down included
fn pays(spot: u8, number: u8) -> u32 {
    if spot <= 36 {
        return if spot == number { 36 } else { 0 };
    }
    // Nobody but who bet on it wins with the 0
    if number == 0 {
        return 0;
    }
    let is_red = RED.contains(&number);
    let (wins, pays) = match spot {
        37 => (is_red, 2),
        38 => (!is_red, 2),
        39 => (number.is_multiple_of(2), 2),
        40 => (!number.is_multiple_of(2), 2),
        41 => (number <= 18, 2),
        42 => (number > 18, 2),
        // By dozens
        43..=45 => ((number - 1) / 12 == spot - 43, 3),
        // By columns: 1, 4, 7... then 2, 5, 8... then 3, 6, 9...
        _ => ((number - 1) % 3 == spot - 46, 3),
    };
    if wins { pays } else { 0 }
}

impl Roulette {
    fn next(&mut self, purses: &mut Purses, now: Instant) {
        match self.clock.phase {
            Phase::Waiting => {}
            Phase::Betting if self.bets.is_empty() => self.clock = Clock::default(),
            Phase::Betting => {
                self.numbers.push(rand::random_range(0..=36));
                if self.numbers.len() > SHOWN_NUMBERS {
                    self.numbers.remove(0);
                }
                self.clock.set(Phase::Playing, now + BALL_TIME);
            }
            Phase::Playing => {
                let number = self.numbers.last().copied().unwrap_or_default();
                for Bet {
                    user_id,
                    spot,
                    chips,
                } in &self.bets
                {
                    purses.give(*user_id, chips.saturating_mul(pays(*spot, number)));
                }
                self.clock.set(Phase::Over, now + RESULT_TIME);
            }
            Phase::Over => {
                self.bets.clear();
                self.ready.clear();
                self.clock = Clock::default();
            }
        }
    }

    fn is_everyone_ready(&self) -> bool {
        !self.bets.is_empty()
            && self
                .bets
                .iter()
                .all(|bet| self.ready.contains(&bet.user_id))
    }
}

/// From 0 to 51: 13 of each suit, from the ace to the king
type Card = u8;

/// 1 for an ace
fn points(card: Card) -> u8 {
    (card % 13 + 1).min(10)
}

/// The best without going over 21, if there's one. And whether an ace counts for 11 in it
fn count(cards: &[Card]) -> (u8, bool) {
    let sum = cards.iter().map(|card| points(*card)).sum::<u8>();
    let has_ace = cards.iter().any(|card| card % 13 == 0);
    if has_ace && sum <= 11 {
        (sum + 10, true)
    } else {
        (sum, false)
    }
}
fn is_blackjack(cards: &[Card]) -> bool {
    cards.len() == 2 && count(cards).0 == 21
}

#[derive(Debug, Clone, Default, Serialize)]
struct Hand {
    chips: u32,
    cards: Vec<Card>,
    /// They don't want more, or can't have any
    is_done: bool,
    /// What they got back, once it's over
    won: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
struct Seat {
    #[serde(flatten)]
    player: Player,
    #[serde(flatten)]
    hand: Hand,
    /// Played after the first one. Only once per round: it can't be split again
    split: Option<Hand>,
    is_ready: bool,
    #[serde(skip)]
    has_left: bool,
}

impl Seat {
    fn is_playing(&self) -> bool {
        !self.hand.cards.is_empty()
    }

    fn hands(&self) -> impl Iterator<Item = &Hand> {
        std::iter::once(&self.hand).chain(&self.split)
    }

    fn hands_mut(&mut self) -> impl Iterator<Item = &mut Hand> {
        std::iter::once(&mut self.hand).chain(&mut self.split)
    }

    /// The one they play now
    fn current(&mut self) -> Option<&mut Hand> {
        self.hands_mut().find(|hand| !hand.is_done)
    }

    /// Without looking at what they have in their purse
    fn can_split(&self) -> bool {
        self.split.is_none()
            && matches!(self.hand.cards[..], [one, other] if points(one) == points(other))
    }

    /// 21 with an ace after a split isn't one
    fn has_blackjack(&self) -> bool {
        self.split.is_none() && is_blackjack(&self.hand.cards)
    }
}

#[derive(Debug, Default)]
struct Blackjack {
    clock: Clock,
    seats: [Option<Seat>; SEATS],
    dealer: Vec<Card>,
    shoe: Vec<Card>,
}

impl Blackjack {
    fn seated(&mut self) -> impl Iterator<Item = &mut Seat> {
        self.seats.iter_mut().flatten()
    }

    fn turn(&self) -> Option<usize> {
        if self.clock.phase != Phase::Playing {
            return None;
        }
        self.seats.iter().position(|seat| {
            seat.as_ref()
                .is_some_and(|s| s.is_playing() && s.hands().any(|hand| !hand.is_done))
        })
    }

    fn draw(&mut self) -> Card {
        // There are enough for a round
        self.shoe.pop().unwrap_or_default()
    }

    fn deal(&mut self, purses: &mut Purses, now: Instant) {
        self.shoe = (0..52 * DECKS).map(|card| card % 52).collect();
        self.shoe.shuffle(&mut rand::rng());
        self.dealer = vec![self.draw(), self.draw()];
        for i in 0..SEATS {
            let cards = vec![self.draw(), self.draw()];
            if let Some(seat) = self.seats[i].as_mut().filter(|seat| seat.hand.chips > 0) {
                seat.hand.is_done = is_blackjack(&cards);
                seat.hand.cards = cards;
            }
        }
        // Nothing they could do about it
        if is_blackjack(&self.dealer) {
            self.seated().for_each(|seat| seat.hand.is_done = true);
        }
        self.clock.set(Phase::Playing, now + TURN_TIME);
        self.go_on(purses, now);
    }

    /// After a card, or once someone is done
    fn go_on(&mut self, purses: &mut Purses, now: Instant) {
        for seat in self.seated() {
            let has_left = seat.has_left;
            for hand in seat.hands_mut() {
                hand.is_done |= has_left || count(&hand.cards).0 >= 21;
            }
        }
        if self.turn().is_some() {
            self.clock.set(Phase::Playing, now + TURN_TIME);
        } else {
            self.end(purses, now);
        }
    }

    fn end(&mut self, purses: &mut Purses, now: Instant) {
        // Against nobody, or only blackjacks, the dealer needs no more cards
        let has_opponent = self.seats.iter().flatten().any(|seat| {
            seat.is_playing()
                && !seat.has_blackjack()
                && seat.hands().any(|hand| count(&hand.cards).0 <= 21)
        });
        while has_opponent && count(&self.dealer).0 < 17 {
            let card = self.draw();
            self.dealer.push(card);
        }
        let dealer = self.dealer.clone();
        for seat in self.seated().filter(|seat| seat.is_playing()) {
            let has_blackjack = seat.has_blackjack();
            for hand in seat.hands_mut() {
                hand.won = Some(payout(&hand.cards, has_blackjack, &dealer, hand.chips));
            }
            let won = seat.hands().filter_map(|hand| hand.won).sum();
            purses.give(seat.player.member.user_id, won);
        }
        let shown = u32::try_from(self.dealer.len()).unwrap_or(1) - 1;
        self.clock
            .set(Phase::Over, now + CARD_TIME * shown + RESULT_TIME);
    }

    fn next(&mut self, purses: &mut Purses, now: Instant) {
        match self.clock.phase {
            Phase::Waiting => {}
            Phase::Betting if self.seats.iter().flatten().all(|s| s.hand.chips == 0) => {
                self.clock = Clock::default();
            }
            Phase::Betting => self.deal(purses, now),
            Phase::Playing => {
                if let Some(turn) = self.turn()
                    && let Some(hand) = self.seats[turn].as_mut().and_then(Seat::current)
                {
                    hand.is_done = true;
                }
                self.go_on(purses, now);
            }
            Phase::Over => {
                self.dealer.clear();
                for seat in &mut self.seats {
                    seat.take_if(|seat| seat.has_left);
                    if let Some(Seat { player, .. }) = seat.take() {
                        *seat = Some(new_seat(player));
                    }
                }
                self.clock = Clock::default();
            }
        }
    }
}

fn new_seat(player: Player) -> Seat {
    Seat {
        player,
        hand: Hand::default(),
        split: None,
        is_ready: false,
        has_left: false,
    }
}

/// With their stake
fn payout(cards: &[Card], has_blackjack: bool, dealer: &[Card], chips: u32) -> u32 {
    let ((own, _), (theirs, _)) = (count(cards), count(dealer));
    match (has_blackjack, is_blackjack(dealer)) {
        (true, true) => chips,
        // Half a chip is for who plays
        (true, false) => chips.saturating_mul(5).div_ceil(2),
        (false, true) => 0,
        _ if own > 21 => 0,
        _ if theirs > 21 || own > theirs => chips.saturating_mul(2),
        _ if own == theirs => chips,
        _ => 0,
    }
}

fn reel() -> u8 {
    let symbols = (0u8..).zip(SYMBOLS).collect_vec();
    let picked = symbols.choose_weighted(&mut rand::rng(), |(_, (weight, _))| *weight);
    picked.map_or(0, |(symbol, _)| *symbol)
}
/// For each chip
fn reels_pay(reels: [u8; 3]) -> u32 {
    if reels.iter().all_equal() {
        return SYMBOLS[usize::from(reels[0])].1;
    }
    let cherries = reels.iter().filter(|symbol| **symbol == 0).count();
    if cherries == 2 { TWO_CHERRIES } else { 0 }
}

// ponytail: only the purses are saved, what's on the tables is lost when the plugin restarts
#[derive(Debug, Default)]
pub struct Casino {
    pub purses: Purses,
    machines: [Machine; MACHINES],
    roulette: Roulette,
    blackjack: Blackjack,
}

#[derive(Debug, Serialize)]
struct RouletteView<'a> {
    phase: Phase,
    left_ms: u128,
    players: &'a [Player],
    ready: &'a BTreeSet<UserId>,
    bets: &'a [Bet],
    numbers: &'a [u8],
}

#[derive(Debug, Serialize)]
struct BlackjackView<'a> {
    phase: Phase,
    left_ms: u128,
    seats: &'a [Option<Seat>; SEATS],
    turn: Option<usize>,
    /// Whoever's turn it is, with enough chips
    can_split: bool,
    /// Only the first one while people play: the other one is face down
    dealer: &'a [Card],
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    machines: [Option<&'a Player>; MACHINES],
    roulette: RouletteView<'a>,
    blackjack: BlackjackView<'a>,
    /// Of who plays
    purses: BTreeMap<UserId, u32>,
    /// The best first, also with what they have at the bank
    richest: Vec<(&'a DiscordProfile, u32)>,
}

impl Casino {
    pub fn new(purses: Purses) -> Self {
        Self {
            purses,
            ..Self::default()
        }
    }

    pub fn view(&self, now: Instant) -> View<'_> {
        let Blackjack {
            clock,
            seats,
            dealer,
            ..
        } = &self.blackjack;
        let shown = match clock.phase {
            Phase::Over => dealer.len(),
            _ => dealer.len().min(1),
        };
        let can_split = self
            .blackjack
            .turn()
            .and_then(|turn| seats[turn].as_ref())
            .is_some_and(|seat| {
                let chips = self.purses.chips(seat.player.member.user_id);
                seat.can_split() && chips.is_some_and(|chips| chips >= seat.hand.chips)
            });
        View {
            machines: self.machines.each_ref().map(|m| m.player.as_ref()),
            purses: self
                .players()
                .filter_map(|player| {
                    let user_id = player.member.user_id;
                    Some((user_id, self.purses.chips(user_id)?))
                })
                .collect(),
            richest: self.purses.richest(RICHEST),
            roulette: RouletteView {
                phase: self.roulette.clock.phase,
                left_ms: self.roulette.clock.left_ms(now),
                players: &self.roulette.players,
                ready: &self.roulette.ready,
                bets: &self.roulette.bets,
                numbers: &self.roulette.numbers,
            },
            blackjack: BlackjackView {
                phase: clock.phase,
                left_ms: clock.left_ms(now),
                turn: self.blackjack.turn(),
                can_split,
                dealer: &dealer[..shown],
                seats,
            },
        }
    }

    fn players(&self) -> impl Iterator<Item = &Player> {
        let machines = self.machines.iter().filter_map(|m| m.player.as_ref());
        let seats = self.blackjack.seats.iter().flatten();
        machines
            .chain(&self.roulette.players)
            .chain(seats.filter(|seat| !seat.has_left).map(|seat| &seat.player))
    }

    pub fn is_open(&self) -> bool {
        self.players().next().is_some()
    }

    /// When there's something to do without anyone asking
    pub fn until(&self) -> Option<Instant> {
        let clocks = [&self.roulette.clock, &self.blackjack.clock];
        clocks.into_iter().filter_map(|clock| clock.until).min()
    }

    pub fn next(&mut self, now: Instant) {
        let is_over = |clock: &Clock| clock.until.is_some_and(|until| until <= now);
        if is_over(&self.roulette.clock) {
            self.roulette.next(&mut self.purses, now);
        }
        if is_over(&self.blackjack.clock) {
            self.blackjack.next(&mut self.purses, now);
        }
    }

    /// `None` when they can't do that. With what the reels show after a [`Action::Spin`]
    pub fn act(
        &mut self,
        id: u64,
        member: &DiscordProfile,
        action: Action,
        day: u64,
        now: Instant,
    ) -> Option<Option<Spin>> {
        let user_id = member.user_id;
        let done = match action {
            Action::Sit { table } => self.sit(id, member, table, day),
            Action::Leave => self.leave(id, now),
            Action::Spin { chips } => return self.spin(id, user_id, chips, now).map(Some),
            Action::Bet { spot, chips } => self.bet(id, user_id, spot, chips, now),
            Action::Stake { chips } => self.stake(id, chips, now),
            Action::TakeBack => self.take_back(id, user_id),
            Action::Ready => self.get_ready(id, user_id, now),
            Action::Hit | Action::Stand | Action::Double | Action::Split => {
                self.play(id, action, now)
            }
        };
        done.then_some(None)
    }

    fn sit(&mut self, id: u64, member: &DiscordProfile, table: usize, day: u64) -> bool {
        if self.players().any(|player| player.id == id) {
            return false;
        }
        let player = Player {
            id,
            member: member.clone(),
        };
        match table {
            ROULETTE if self.roulette.players.len() < MAX_ROULETTE_PLAYERS => {
                self.roulette.players.push(player);
            }
            BLACKJACK => {
                let Some(free) = self.blackjack.seats.iter_mut().find(|seat| seat.is_none()) else {
                    return false;
                };
                *free = Some(new_seat(player));
            }
            _ => match self.machines.get_mut(table) {
                Some(machine) if machine.player.is_none() => machine.player = Some(player),
                _ => return false,
            },
        }
        self.purses.open(member, day);
        true
    }

    fn leave(&mut self, id: u64, now: Instant) -> bool {
        if !self.players().any(|player| player.id == id) {
            return false;
        }
        for machine in &mut self.machines {
            machine.player.take_if(|player| player.id == id);
        }
        self.roulette.players.retain(|player| player.id != id);
        let seats = &mut self.blackjack.seats;
        for seat in seats {
            if let Some(gone) = seat.as_mut().filter(|seat| seat.player.id == id) {
                if gone.is_playing() {
                    // Nobody's: their page would think they still sit there
                    gone.player.id = 0;
                    gone.has_left = true;
                } else {
                    self.purses
                        .give(gone.player.member.user_id, gone.hand.chips);
                    *seat = None;
                }
            }
        }
        if self.blackjack.clock.phase == Phase::Playing {
            let turn = self.blackjack.turn();
            let is_theirs = turn
                .and_then(|turn| self.blackjack.seats[turn].as_ref())
                .is_some_and(|seat| seat.has_left);
            if is_theirs {
                self.blackjack.go_on(&mut self.purses, now);
            }
        }
        true
    }

    fn spin(&mut self, id: u64, user_id: UserId, chips: u32, now: Instant) -> Option<Spin> {
        let is_theirs = |machine: &Machine| machine.player.as_ref().is_some_and(|p| p.id == id);
        let index = self.machines.iter().position(is_theirs)?;
        let machine = &mut self.machines[index];
        let is_busy = machine.busy_until.is_some_and(|until| now < until);
        if is_busy || !CHIPS.contains(&chips) || !self.purses.take(user_id, chips) {
            return None;
        }
        machine.busy_until = Some(now + REELS_TIME);
        let reels = [reel(), reel(), reel()];
        let won = chips * reels_pay(reels);
        self.purses.give(user_id, won);
        Some(Spin {
            machine: index,
            id,
            reels,
            chips,
            won,
        })
    }

    fn bet(&mut self, id: u64, user_id: UserId, spot: u8, chips: u32, now: Instant) -> bool {
        let roulette = &mut self.roulette;
        let is_valid = spot < SPOTS
            && CHIPS.contains(&chips)
            && roulette.players.iter().any(|player| player.id == id)
            && matches!(roulette.clock.phase, Phase::Waiting | Phase::Betting);
        if !is_valid || !self.purses.take(user_id, chips) {
            return false;
        }
        roulette.clock.can_bet(now);
        roulette.ready.remove(&user_id);
        let same = |bet: &&mut Bet| bet.user_id == user_id && bet.spot == spot;
        match roulette.bets.iter_mut().find(same) {
            Some(bet) => bet.chips += chips,
            None => roulette.bets.push(Bet {
                user_id,
                spot,
                chips,
            }),
        }
        true
    }

    fn stake(&mut self, id: u64, chips: u32, now: Instant) -> bool {
        let phase = self.blackjack.clock.phase;
        let is_valid = CHIPS.contains(&chips) && matches!(phase, Phase::Waiting | Phase::Betting);
        let Some(seat) = self.blackjack.seated().find(|seat| seat.player.id == id) else {
            return false;
        };
        if !is_valid || !self.purses.take(seat.player.member.user_id, chips) {
            return false;
        }
        seat.hand.chips += chips;
        seat.is_ready = false;
        self.blackjack.clock.can_bet(now);
        true
    }

    fn take_back(&mut self, id: u64, user_id: UserId) -> bool {
        let is_at_roulette = self.roulette.players.iter().any(|player| player.id == id);
        if is_at_roulette && self.roulette.clock.phase == Phase::Betting {
            for bet in self.roulette.bets.extract_if(.., |b| b.user_id == user_id) {
                self.purses.give(user_id, bet.chips);
            }
            return true;
        }
        let is_betting = self.blackjack.clock.phase == Phase::Betting;
        let seat = self.blackjack.seated().find(|seat| seat.player.id == id);
        if let Some(seat) = seat.filter(|_| is_betting) {
            self.purses
                .give(user_id, std::mem::take(&mut seat.hand.chips));
            return true;
        }
        false
    }

    fn get_ready(&mut self, id: u64, user_id: UserId, now: Instant) -> bool {
        let Self {
            purses,
            roulette,
            blackjack,
            ..
        } = self;
        let is_at_roulette = roulette.players.iter().any(|player| player.id == id);
        if is_at_roulette && roulette.clock.phase == Phase::Betting {
            roulette.ready.insert(user_id);
            if roulette.is_everyone_ready() {
                roulette.next(purses, now);
            }
            return true;
        }
        let is_betting = blackjack.clock.phase == Phase::Betting;
        let seat = blackjack.seated().find(|seat| seat.player.id == id);
        let Some(seat) = seat.filter(|seat| is_betting && seat.hand.chips > 0) else {
            return false;
        };
        seat.is_ready = true;
        if blackjack
            .seated()
            .all(|seat| seat.is_ready || seat.hand.chips == 0)
        {
            blackjack.next(purses, now);
        }
        true
    }

    fn play(&mut self, id: u64, action: Action, now: Instant) -> bool {
        let Self {
            purses, blackjack, ..
        } = self;
        let Some(turn) = blackjack.turn() else {
            return false;
        };
        let Blackjack { seats, shoe, .. } = &mut *blackjack;
        let Some(seat) = seats[turn].as_mut().filter(|s| s.player.id == id) else {
            // Their turn hasn't come, or is over
            return false;
        };
        let user_id = seat.player.member.user_id;
        // There are enough for a round
        let mut draw = || shoe.pop().unwrap_or_default();
        if matches!(action, Action::Split) {
            if !seat.can_split() || !purses.take(user_id, seat.hand.chips) {
                return false;
            }
            let has_aces = points(seat.hand.cards[0]) == 1;
            let mut split = seat.hand.clone();
            seat.hand.cards[1] = draw();
            split.cards = vec![split.cards[1], draw()];
            // Only one card on each ace, like everywhere
            seat.hand.is_done = has_aces;
            split.is_done = has_aces;
            seat.split = Some(split);
        } else {
            let Some(hand) = seat.current() else {
                return false;
            };
            match action {
                Action::Hit => hand.cards.push(draw()),
                Action::Double => {
                    if hand.cards.len() != 2 || !purses.take(user_id, hand.chips) {
                        return false;
                    }
                    hand.chips *= 2;
                    hand.cards.push(draw());
                    hand.is_done = true;
                }
                _ => hand.is_done = true,
            }
        }
        blackjack.go_on(purses, now);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn member(id: u64) -> DiscordProfile {
        DiscordProfile {
            user_id: UserId::new(id),
            username: format!("Player {id}"),
            avatar_url: None,
        }
    }

    fn chips_of(casino: &Casino, id: u64) -> u32 {
        casino.purses.chips(UserId::new(id)).unwrap()
    }

    /// By 1, who has the connection 1, and so on
    fn act(casino: &mut Casino, id: u64, action: Action, now: Instant) -> bool {
        casino.act(id, &member(id), action, 1, now).is_some()
    }

    #[test]
    fn chips_are_given_once_a_day() {
        let mut casino = Casino::default();
        let now = Instant::now();
        for (day, chips) in [(1, 100), (1, 100), (2, 200), (5, 300)] {
            assert!(
                casino
                    .act(1, &member(1), Action::Sit { table: 0 }, day, now)
                    .is_some()
            );
            assert_eq!(chips_of(&casino, 1), chips);
            assert!(act(&mut casino, 1, Action::Leave, now));
        }
    }

    #[test]
    fn machines_give_almost_everything_back() {
        let total: u32 = SYMBOLS.iter().map(|(weight, _)| weight).sum();
        let weight = |symbol: u8| f64::from(SYMBOLS[usize::from(symbol)].0) / f64::from(total);
        let back: f64 = (0..3)
            .map(|_| 0..5u8)
            .multi_cartesian_product()
            .map(|r| {
                let chance = weight(r[0]) * weight(r[1]) * weight(r[2]);
                chance * f64::from(reels_pay([r[0], r[1], r[2]]))
            })
            .sum();
        assert!((0.93..0.97).contains(&back), "{back}");
    }

    #[test]
    fn a_machine_takes_and_pays() {
        let mut casino = Casino::default();
        let mut now = Instant::now();
        assert!(act(&mut casino, 1, Action::Sit { table: 3 }, now));
        assert!(!act(&mut casino, 2, Action::Sit { table: 3 }, now));
        // Not a chip, and more than they have
        for chips in [0, 7, u32::MAX] {
            assert!(!act(&mut casino, 1, Action::Spin { chips }, now));
        }
        let spin = casino
            .act(1, &member(1), Action::Spin { chips: 10 }, 1, now)
            .unwrap()
            .unwrap();
        assert_eq!(spin.won, 10 * reels_pay(spin.reels));
        assert_eq!(chips_of(&casino, 1), 90 + spin.won);
        // It still turns
        assert!(!act(&mut casino, 1, Action::Spin { chips: 5 }, now));
        now += REELS_TIME;
        assert!(act(&mut casino, 1, Action::Spin { chips: 5 }, now));
    }

    #[test]
    fn every_bet_on_the_roulette_gives_back_36_out_of_37() {
        for spot in 0..SPOTS {
            let back: u32 = (0..=36).map(|number| pays(spot, number)).sum();
            assert_eq!(back, 36, "{spot}");
        }
        assert_eq!([pays(37, 32), pays(38, 32), pays(39, 32)], [2, 0, 2]);
        assert_eq!([pays(43, 12), pays(44, 12), pays(48, 12)], [3, 0, 3]);
    }

    #[test]
    fn the_roulette_waits_for_everyone_who_bet() {
        let mut casino = Casino::default();
        let mut now = Instant::now();
        for id in 1..=3 {
            assert!(act(&mut casino, id, Action::Sit { table: ROULETTE }, now));
        }
        let bet = |spot, chips| Action::Bet { spot, chips };
        assert!(act(&mut casino, 1, bet(37, 25), now));
        assert!(act(&mut casino, 1, bet(37, 25), now));
        assert!(act(&mut casino, 1, bet(38, 25), now));
        assert!(!act(&mut casino, 1, bet(38, 100), now));
        assert!(!act(&mut casino, 2, bet(SPOTS, 5), now));
        assert!(act(&mut casino, 2, bet(0, 10), now));
        assert!(act(&mut casino, 2, Action::TakeBack, now));
        assert_eq!(chips_of(&casino, 2), 100);
        assert!(act(&mut casino, 2, bet(5, 10), now));
        assert!(act(&mut casino, 1, Action::Ready, now));
        assert_eq!(casino.roulette.clock.phase, Phase::Betting);
        assert!(act(&mut casino, 2, Action::Ready, now));
        assert_eq!(casino.roulette.clock.phase, Phase::Playing);
        assert!(!act(&mut casino, 3, bet(5, 10), now));

        // Whoever leaves is still paid
        assert!(act(&mut casino, 1, Action::Leave, now));
        let number = casino.roulette.numbers[0];
        now = casino.until().unwrap();
        casino.next(now);
        assert_eq!(
            chips_of(&casino, 1),
            25 + 50 * pays(37, number) + 25 * pays(38, number)
        );
        now = casino.until().unwrap();
        casino.next(now);
        assert_eq!(casino.until(), None);
        assert!(casino.roulette.bets.is_empty());
    }

    #[test]
    fn cards_are_counted() {
        // An ace, a 9, a king, another ace
        assert_eq!(count(&[0, 8]), (20, true));
        assert_eq!(count(&[0, 8, 12]), (20, false));
        assert_eq!(count(&[0, 13, 8]), (21, true));
        assert!(is_blackjack(&[0, 12]) && !is_blackjack(&[0, 13, 8]));
        let twenty = [9, 10];
        assert_eq!(payout(&[0, 12], true, &twenty, 25), 63);
        assert_eq!(payout(&[0, 12], true, &[13, 25], 25), 25);
        assert_eq!(payout(&[0, 13, 8], false, &[13, 25], 25), 0);
        assert_eq!(payout(&twenty, false, &[9, 8], 25), 50);
        assert_eq!(payout(&twenty, false, &twenty, 25), 25);
        assert_eq!(payout(&[9, 10, 5], false, &[9, 10, 5], 25), 0);
        assert_eq!(payout(&[9, 5], false, &[9, 10, 5], 25), 50);
    }

    #[test]
    fn a_round_of_blackjack() {
        let mut casino = Casino::default();
        let mut now = Instant::now();
        for id in 1..=3 {
            assert!(act(&mut casino, id, Action::Sit { table: BLACKJACK }, now));
        }
        assert!(act(&mut casino, 1, Action::Stake { chips: 10 }, now));
        assert!(act(&mut casino, 2, Action::Stake { chips: 25 }, now));
        // Dealt by hand: 10 and 6 against 10 and 7, and 5 and 6
        casino.blackjack.dealer = vec![9, 6];
        for (seat, cards) in [(0, vec![9, 5]), (1, vec![4, 5])] {
            casino.blackjack.seats[seat].as_mut().unwrap().hand.cards = cards;
        }
        casino.blackjack.shoe = vec![3, 9, 4];
        casino.blackjack.clock.set(Phase::Playing, now + TURN_TIME);

        let view = serde_json::to_value(casino.view(now)).unwrap();
        assert_eq!(view["blackjack"]["dealer"], serde_json::json!([9]));
        assert_eq!(view["blackjack"]["turn"], 0);
        assert!(!act(&mut casino, 2, Action::Hit, now));
        assert!(!act(&mut casino, 1, Action::Stake { chips: 5 }, now));
        // A 5: 21, so it's the turn of the next one, who doubles and gets a 10
        assert!(act(&mut casino, 1, Action::Hit, now));
        assert_eq!(casino.blackjack.turn(), Some(1));
        assert!(act(&mut casino, 2, Action::Double, now));
        assert_eq!(casino.blackjack.clock.phase, Phase::Over);
        assert_eq!([chips_of(&casino, 1), chips_of(&casino, 2)], [110, 150]);
        assert_eq!(chips_of(&casino, 3), 100);

        assert!(act(&mut casino, 2, Action::Leave, now));
        let view = serde_json::to_value(casino.view(now)).unwrap();
        assert_eq!(view["blackjack"]["seats"][1]["id"], 0);
        now = casino.until().unwrap();
        casino.next(now);
        assert_eq!(casino.until(), None);
        let seats = casino.blackjack.seats.each_ref().map(Option::is_some);
        assert_eq!(seats, [true, false, true, false]);
    }

    /// Someone alone at the table with 100 chips, 10 of them down
    fn dealt(cards: [Card; 2], dealer: [Card; 2], mut shoe: Vec<Card>, now: Instant) -> Casino {
        let mut casino = Casino::default();
        assert!(act(&mut casino, 1, Action::Sit { table: BLACKJACK }, now));
        assert!(act(&mut casino, 1, Action::Stake { chips: 10 }, now));
        shoe.reverse();
        casino.blackjack.dealer = dealer.to_vec();
        casino.blackjack.shoe = shoe;
        casino.blackjack.seats[0].as_mut().unwrap().hand.cards = cards.to_vec();
        casino.blackjack.clock.set(Phase::Playing, now + TURN_TIME);
        casino
    }

    #[test]
    fn pairs_are_split_once() {
        let now = Instant::now();
        // Two 8s against 10 and 8. A 3 and a 2 come, then a 10 for the double and a 9
        let mut casino = dealt([7, 20], [9, 7], vec![2, 1, 9, 8], now);
        let view = serde_json::to_value(casino.view(now)).unwrap();
        assert_eq!(view["blackjack"]["can_split"], true);
        assert!(act(&mut casino, 1, Action::Split, now));
        assert_eq!(chips_of(&casino, 1), 80);
        let view = serde_json::to_value(casino.view(now)).unwrap();
        let seat = &view["blackjack"]["seats"][0];
        assert_eq!(seat["cards"], serde_json::json!([7, 2]));
        assert_eq!(seat["split"]["cards"], serde_json::json!([20, 1]));
        assert_eq!(view["blackjack"]["can_split"], false);
        assert!(!act(&mut casino, 1, Action::Split, now));
        // 21 with the first one, 19 with the second
        assert!(act(&mut casino, 1, Action::Double, now));
        assert_eq!(casino.blackjack.turn(), Some(0));
        assert!(act(&mut casino, 1, Action::Hit, now));
        assert!(act(&mut casino, 1, Action::Stand, now));
        assert_eq!(casino.blackjack.clock.phase, Phase::Over);
        assert_eq!(chips_of(&casino, 1), 70 + 40 + 20);
    }

    #[test]
    fn split_aces_get_one_card_each_and_are_no_blackjack() {
        let now = Instant::now();
        // A king and a 5, against 20
        let mut casino = dealt([0, 13], [9, 10], vec![12, 4], now);
        assert!(act(&mut casino, 1, Action::Split, now));
        assert_eq!(casino.blackjack.clock.phase, Phase::Over);
        assert_eq!(chips_of(&casino, 1), 80 + 20);

        // Not the same, and not enough chips
        let mut casino = dealt([7, 8], [9, 10], vec![12, 4], now);
        assert!(!act(&mut casino, 1, Action::Split, now));
        let mut casino = dealt([9, 12], [9, 10], vec![12, 4], now);
        assert!(casino.purses.take(UserId::new(1), 85));
        assert!(!act(&mut casino, 1, Action::Split, now));
        assert_eq!(chips_of(&casino, 1), 5);
    }

    /// What someone does with a hand against the card of the dealer
    type Strategy = fn(&Seat, &Hand, u8) -> Action;

    /// The best that can be done without counting cards, as in any book
    fn by_the_book(seat: &Seat, hand: &Hand, dealer: u8) -> Action {
        // An ace is the best card of the dealer
        let dealer = if dealer == 1 { 11 } else { dealer };
        let (sum, is_soft) = count(&hand.cards);
        let splits = seat.can_split()
            && match points(hand.cards[0]) {
                1 | 8 => true,
                2 | 3 | 7 => dealer <= 7,
                4 => matches!(dealer, 5 | 6),
                6 => dealer <= 6,
                9 => matches!(dealer, 2..=6 | 8 | 9),
                _ => false,
            };
        if splits {
            return Action::Split;
        }
        let doubles = hand.cards.len() == 2
            && match (sum, is_soft) {
                (17 | 18, true) => matches!(dealer, 3..=6),
                (15 | 16, true) => matches!(dealer, 4..=6),
                (13 | 14, true) => matches!(dealer, 5 | 6),
                (11, false) => dealer <= 10,
                (10, false) => dealer <= 9,
                (9, false) => matches!(dealer, 3..=6),
                _ => false,
            };
        if doubles {
            return Action::Double;
        }
        let stands = match (sum, is_soft) {
            (18, true) => dealer <= 8,
            (_, true) => sum >= 19,
            (12, false) => matches!(dealer, 4..=6),
            (13..=16, false) => dealer <= 6,
            _ => sum >= 17,
        };
        if stands { Action::Stand } else { Action::Hit }
    }

    /// What comes back on average for each chip that was put down, before doubling and splitting
    fn back_for_each_chip(rounds: u32, stake: u32, strategy: Strategy) -> f64 {
        const START: u32 = 1_000_000_000;
        let mut casino = Casino::default();
        let mut now = Instant::now();
        assert!(act(&mut casino, 1, Action::Sit { table: BLACKJACK }, now));
        casino.purses.give(UserId::new(1), START - 100);
        for _ in 0..rounds {
            assert!(act(&mut casino, 1, Action::Stake { chips: stake }, now));
            assert!(act(&mut casino, 1, Action::Ready, now));
            while casino.blackjack.turn().is_some() {
                let seat = casino.blackjack.seats[0].as_ref().unwrap();
                let hand = seat.hands().find(|hand| !hand.is_done).unwrap();
                let action = strategy(seat, hand, points(casino.blackjack.dealer[0]));
                assert!(act(&mut casino, 1, action, now));
            }
            now = casino.until().unwrap();
            casino.next(now);
        }
        let won = f64::from(chips_of(&casino, 1)) - f64::from(START);
        1.0 + won / (f64::from(rounds) * f64::from(stake))
    }

    #[test]
    fn blackjack_gives_almost_everything_back() {
        // About 0.996, and luck moves it by less than 0.02 with that many
        let back = back_for_each_chip(40_000, 10, by_the_book);
        assert!((0.97..1.02).contains(&back), "{back}");
    }

    /// `cargo test -p globibot-plugin-llm odds_of_blackjack -- --ignored --nocapture`
    #[test]
    #[ignore = "only prints"]
    fn odds_of_blackjack() {
        let strategies: [(&str, Strategy); 4] = [
            ("by the book", by_the_book),
            (
                "by the book, never splits",
                |seat, hand, dealer| match by_the_book(seat, hand, dealer) {
                    Action::Split => {
                        let mut one = seat.clone();
                        one.split = Some(Hand::default());
                        by_the_book(&one, hand, dealer)
                    }
                    action => action,
                },
            ),
            ("like the dealer, up to 17", |_, hand, _| {
                match count(&hand.cards).0 {
                    17.. => Action::Stand,
                    _ => Action::Hit,
                }
            }),
            ("never risks too many", |_, hand, _| {
                match count(&hand.cards) {
                    (12.., false) | (18.., true) => Action::Stand,
                    _ => Action::Hit,
                }
            }),
        ];
        std::thread::scope(|scope| {
            for (name, strategy) in strategies {
                scope.spawn(move || {
                    let back = back_for_each_chip(400_000, 10, strategy);
                    println!("{name}: {:.2} % back", back * 100.0);
                });
            }
        });
    }

    #[test]
    fn nobody_waits_for_who_left_or_sleeps() {
        for _ in 0..50 {
            let mut casino = Casino::default();
            let mut now = Instant::now();
            for id in 1..=3 {
                assert!(act(&mut casino, id, Action::Sit { table: BLACKJACK }, now));
                assert!(act(&mut casino, id, Action::Stake { chips: 5 }, now));
            }
            // Gets it back
            assert!(act(&mut casino, 3, Action::Leave, now));
            assert_eq!(chips_of(&casino, 3), 100);
            assert!(act(&mut casino, 1, Action::Ready, now));
            assert!(act(&mut casino, 2, Action::Ready, now));
            assert_ne!(casino.blackjack.clock.phase, Phase::Betting);
            act(&mut casino, 1, Action::Leave, now);
            assert_ne!(casino.blackjack.turn(), Some(0));
            let mut steps = 0;
            while let Some(until) = casino.until() {
                now = until;
                casino.next(now);
                steps += 1;
            }
            assert!(steps <= 2, "{steps}");
        }
    }
}
