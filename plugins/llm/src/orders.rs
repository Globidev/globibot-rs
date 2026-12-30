//! The orders of food in the Movie House. The website walks who makes it (the bossman, Sal or the
//! butler, by dish) to whoever ordered, this has the queue and the numbers.

use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};

use globibot_core::storage::DiscordProfile;
use serde::Serialize;

/// More than there are of each on the website's menu
const MAX_CHOICES: u8 = 16;
const MAX_ORDERS: usize = 20;
const FIRST_NUMBER: u32 = 47;
const LAST_NUMBER: u32 = 99;
/// At least. Same on the website
const COOK_FOR: Duration = Duration::from_secs(6);
/// Whoever is next doesn't wait longer for someone who can't be found. Same on the website
const BIN_AFTER: Duration = Duration::from_secs(90);

// ponytail: not saved, a restart loses the orders
#[derive(Debug)]
pub struct Orders {
    /// Made one by one, whoever makes them
    queue: VecDeque<Order>,
    first_since: Instant,
    next_number: u32,
}

#[derive(Debug, Serialize)]
struct Order {
    number: u32,
    /// Who gets it, of their connection
    customer: u64,
    member: DiscordProfile,
    /// Who ordered it, also of their connection
    by: u64,
    /// Same, when it's for someone else
    from: Option<DiscordProfile>,
    /// Indexes in the website's menu
    dish: u8,
    sauce: u8,
}

#[derive(Debug, Serialize)]
pub struct View<'a> {
    queue: &'a VecDeque<Order>,
    /// How long he's been on the first one
    first_for_ms: u64,
    /// Older versions didn't have orders for others
    has_presents: bool,
}

impl Orders {
    pub fn new(now: Instant) -> Self {
        Self {
            queue: VecDeque::new(),
            first_since: now,
            next_number: FIRST_NUMBER,
        }
    }

    /// Whose turn it is comes first
    pub fn customers(&self) -> impl Iterator<Item = &str> {
        self.queue
            .iter()
            .map(|order| order.member.username.as_str())
    }

    pub fn view(&self, now: Instant) -> View<'_> {
        View {
            queue: &self.queue,
            first_for_ms: self.first_for(now).as_millis() as u64,
            has_presents: true,
        }
    }

    fn first_for(&self, now: Instant) -> Duration {
        now.saturating_duration_since(self.first_since)
    }

    /// One at a time for everyone, whoever it's for, and one present at a time for whoever gets it
    pub fn order(
        &mut self,
        (by, orderer): (u64, &DiscordProfile),
        (customer, member): (u64, &DiscordProfile),
        (dish, sauce): (u8, u8),
        now: Instant,
    ) -> bool {
        let is_present = by != customer;
        let is_waiting = self.queue.iter().any(|order| {
            order.by == by || (is_present && order.customer == customer && order.from.is_some())
        });
        let is_on_menu = dish < MAX_CHOICES && sauce < MAX_CHOICES;
        if is_waiting || !is_on_menu || self.queue.len() >= MAX_ORDERS {
            return false;
        }
        if self.queue.is_empty() {
            self.first_since = now;
        }
        self.queue.push_back(Order {
            number: self.next_number,
            customer,
            member: member.clone(),
            by,
            from: is_present.then(|| orderer.clone()),
            dish,
            sauce,
        });
        self.next_number = if self.next_number == LAST_NUMBER {
            1
        } else {
            self.next_number + 1
        };
        true
    }

    /// He's in front of the customer, who says so
    pub fn take(&mut self, customer: u64, now: Instant) -> Option<u32> {
        let is_theirs = self.queue.front()?.customer == customer;
        (is_theirs && self.first_for(now) >= COOK_FOR).then(|| self.remove(0, now))?
    }

    /// Anyone's website asks for it once it's time
    pub fn bin(&mut self, number: u32, now: Instant) -> Option<u32> {
        let is_first = self.queue.front()?.number == number;
        (is_first && self.first_for(now) >= BIN_AFTER).then(|| self.remove(0, now))?
    }

    /// By who ordered it, or who would get it. Without a number, the first of theirs
    pub fn cancel(&mut self, visitor: u64, number: Option<u32>, now: Instant) -> bool {
        let index = self.queue.iter().position(|order| {
            (order.by == visitor || order.customer == visitor)
                && number.is_none_or(|number| order.number == number)
        });
        index.and_then(|index| self.remove(index, now)).is_some()
    }

    /// Nothing is brought to who isn't there. What they ordered for others still is
    pub fn leave(&mut self, customer: u64, now: Instant) -> bool {
        let before = self.queue.len();
        while let Some(index) = self
            .queue
            .iter()
            .position(|order| order.customer == customer)
        {
            self.remove(index, now);
        }
        self.queue.len() != before
    }

    fn remove(&mut self, index: usize, now: Instant) -> Option<u32> {
        if index == 0 {
            self.first_since = now;
        }
        self.queue.remove(index).map(|order| order.number)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use globibot_core::serenity::all::UserId;

    #[test]
    fn makes_them_one_by_one() {
        let start = Instant::now();
        let at = |seconds: u64| start + Duration::from_secs(seconds);
        let member = DiscordProfile {
            user_id: UserId::new(1),
            username: "Alice".to_string(),
            avatar_url: None,
        };
        let mut orders = Orders::new(start);
        let own = |id: u64| ((id, &member), (id, &member));
        let order = |orders: &mut Orders, id: u64, dish: (u8, u8), now: Instant| {
            let (by, to) = own(id);
            orders.order(by, to, dish, now)
        };
        assert!(!order(&mut orders, 1, (MAX_CHOICES, 0), start));
        for customer in [1, 2, 3] {
            assert!(order(&mut orders, customer, (0, 1), at(10)));
        }
        assert!(!order(&mut orders, 1, (0, 1), at(10)));
        assert_eq!(orders.view(at(12)).first_for_ms, 2_000);

        // Still raw, then not theirs
        assert_eq!(orders.take(1, at(12)), None);
        assert_eq!(orders.take(2, at(20)), None);
        assert_eq!(orders.take(1, at(20)), Some(47));
        assert_eq!(orders.take(2, at(21)), None);

        // Nobody finds the second one
        assert_eq!(orders.bin(48, at(100)), None);
        assert_eq!(orders.bin(49, at(200)), None);
        assert_eq!(orders.bin(48, at(110)), Some(48));
        assert!(!orders.cancel(2, None, at(111)) && orders.cancel(3, None, at(111)));
        assert_eq!(orders.take(3, at(200)), None);

        orders.next_number = LAST_NUMBER;
        order(&mut orders, 4, (0, 0), at(300));
        order(&mut orders, 5, (0, 0), at(300));
        let numbers = orders.queue.iter().map(|order| order.number);
        assert_eq!(numbers.collect::<Vec<_>>(), [LAST_NUMBER, 1]);
    }
    #[test]
    fn brings_presents_to_others() {
        let start = Instant::now();
        let at = |seconds: u64| start + Duration::from_secs(seconds);
        let [alice, bob, zoe] = [(1, "Alice"), (2, "Bob"), (3, "Zoé")].map(|(id, name)| {
            let member = DiscordProfile {
                user_id: UserId::new(id),
                username: name.to_string(),
                avatar_url: None,
            };
            (id, member)
        });
        let [alice, bob, zoe] = [&alice, &bob, &zoe].map(|(id, member)| (*id, member));
        let mut orders = Orders::new(start);
        // One present at a time for Bob, who can still order for himself
        assert!(orders.order(alice, bob, (0, 0), start));
        assert!(!orders.order(zoe, bob, (0, 0), start));
        assert!(orders.order(bob, bob, (0, 0), start));
        assert!(orders.order(zoe, alice, (0, 0), start));
        // Alice waits for hers to be brought
        assert!(!orders.order(alice, alice, (0, 0), start));
        let from = |order: &Order| order.from.as_ref().map(|from| from.username.clone());
        let senders: Vec<_> = orders.queue.iter().map(from).collect();
        assert_eq!(senders, [Some("Alice".into()), None, Some("Zoé".into())]);

        // Only who gets it can take it
        assert_eq!(orders.take(1, at(10)), None);
        assert_eq!(orders.take(2, at(10)), Some(47));
        // No, thanks. Not by someone else
        assert!(!orders.cancel(2, Some(49), at(11)) && orders.cancel(1, Some(49), at(11)));

        // Gone, with what was for them only
        assert!(orders.order(alice, bob, (0, 0), at(12)));
        assert!(orders.order(zoe, alice, (0, 0), at(12)));
        assert!(!orders.leave(3, at(13)) && orders.leave(2, at(13)));
        assert_eq!(orders.customers().collect::<Vec<_>>(), ["Alice"]);
    }
}
