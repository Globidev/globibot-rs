// The pictures of the food channel of Discord, in the kitchen of the house: all of them in the
// cookbook, some on the fridge, one on the wall. See `plugins/llm/src/food.rs`
import { shuffled, type StarboardPost } from './starboard';

/** `stars` is how many reactions it got. One per picture: there's always one */
export type FoodPost = StarboardPost & { image: NonNullable<StarboardPost['image']> };

export const NO_RECIPE = 'No recipe. The chef remains silent.';

export const ON_FRIDGE = 6;

// What nobody reacted to may be a menu or a meme: it's only in the cookbook
const isGood = ({ stars }: FoodPost) => stars > 0;

/** The latest first */
export const fridgePosts = (posts: FoodPost[]) => posts.filter(isGood).slice(0, ON_FRIDGE);

/** The same one for everyone on the same `day`. Not one from the fridge, unless there are no others */
export function dishOfTheDay(posts: FoodPost[], day: number): FoodPost | undefined {
  const good = posts.filter(isGood);
  const others = good.slice(ON_FRIDGE);
  const order = ({ id }: FoodPost) => shuffled(`${day} ${id}`);
  return (others.length > 0 ? others : good).toSorted((a, b) => order(a) - order(b))[0];
}
