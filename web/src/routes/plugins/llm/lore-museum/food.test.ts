import { expect, it } from 'vitest';
import { dishOfTheDay, fridgePosts, type FoodPost } from './food';

const posts = Array.from(
  { length: 60 },
  (_, i): FoodPost => ({
    id: `${i}`,
    author: 'Bob',
    text: '',
    stars: i % 3,
    link: '',
    posted_at: 0,
    image: { width: 4, height: 3 },
    reply_to: null
  })
);

it('shows what people reacted to, and another dish every day', () => {
  const fridge = fridgePosts(posts);
  expect(fridge.map(({ id }) => id)).toEqual(['1', '2', '4', '5', '7', '8']);
  const dishes = Array.from({ length: 20 }, (_, day) => dishOfTheDay(posts, day)!);
  expect(new Set(dishes).size).toBeGreaterThan(8);
  expect(dishes.every((dish) => dish.stars > 0 && !fridge.includes(dish))).toBe(true);
  expect(dishOfTheDay(posts, 3)).toBe(dishes[3]);
});

it('makes do with what there is', () => {
  expect(fridgePosts([posts[0]])).toEqual([]);
  expect(dishOfTheDay([posts[0]], 1)).toBeUndefined();
  expect(dishOfTheDay([posts[1]], 1)).toBe(posts[1]);
});
