// What the plugin tells us about the secrets of the house (`secrets.rs`): riddles, and what's behind
// the ones we found. What's done to find them is in `secrets.ts`

export type SecretStamp = {
  // In seconds
  at: number;
  // The name of who found it before everyone else
  first: string;
  // Who it's about, and the fact of their lore. Null when it's gone from the lore book
  whose: string | null;
  fact: string | null;
};
export type SecretsCard = {
  // By number, from 1. `stamp` is null until we find it
  secrets: { riddle: string; found_by: number; stamp: SecretStamp | null }[];
  // How many people came to the house since there are secrets
  explorers: number;
  // How many to find for each reward
  rewards: number[];
  // Who found all of them
  honoured: string[];
  // Of the butler, when it has been a while
  hint: string | null;
};
/** By connection, or by the number of our appeal */
export type SecretNews = { finder: number } | { appeal: number };

/** Null when it doesn't answer */
export async function loadSecrets(): Promise<SecretsCard | null> {
  try {
    const response = await fetch('/plugin-api/llm/secrets');
    if (!response.ok) throw new Error(`${response.status}`);
    return await response.json();
  } catch (err) {
    console.warn('No secrets:', err);
    return null;
  }
}
