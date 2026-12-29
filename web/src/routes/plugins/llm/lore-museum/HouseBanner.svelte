<script lang="ts">
  import { resolve } from '$app/paths';
  import { isNewYearSoon } from './newyear';
  import { isSlopOffSoon, SLOP_OFF_DATE } from './slop-off';
  import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

  type Props = {
    // Who's in it now
    members?: DiscordMember[];
    // Without it, leads to the page of the house
    onenter?: () => void;
    // Only its name and the way in
    isCompact?: boolean;
  };
  const { members = [], onenter, isCompact = false }: Props = $props();

  const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';
  const FLOORS = [
    ['icon-[mdi--bed]', 'Upstairs', 'Bedrooms: claim yours and decorate it'],
    ['icon-[mdi--sofa]', 'The house', 'Watch streams together, LAN hall, arcade, doners, pool'],
    ['icon-[mdi--bank]', 'The basement', 'The Museum of Lore: a room for each of us'],
    [
      'icon-[mdi--bowling]',
      'The Arena',
      'Bowling, boxing, laser tag, go-karts, a shooting range and a casino, under the night sky'
    ],
    [
      'icon-[mdi--train]',
      'The mall',
      'A train ride away: clothes, furniture and capsules for your chips, and a bank'
    ]
  ];
</script>

{#snippet content()}
  <span
    class="neon font-extrabold tracking-wide uppercase {isCompact
      ? 'mb-2 text-2xl sm:text-3xl'
      : 'text-3xl sm:text-5xl'}">Movie House</span
  >
  {#if !isCompact}
    <span class="my-3 flex flex-col gap-2 text-left text-sm text-indigo-100/90">
      {#each FLOORS as [icon, name, text] (name)}
        <span class="flex items-center gap-3">
          <span class="{icon} size-5 shrink-0 text-amber-300" aria-hidden="true"></span>
          <span><span class="font-semibold text-white">{name}</span> · {text}</span>
        </span>
      {/each}
    </span>
  {/if}
  {#if isNewYearSoon(Date.now())}
    <span class="mb-2 text-sm font-semibold text-amber-200">
      🎆 New Year's Eve here: a countdown and fireworks for every midnight, from Paris to Los
      Angeles
    </span>
  {/if}
  {#if isSlopOffSoon(Date.now())}
    <span class="mb-2 text-sm font-semibold text-fuchsia-200">
      🏆 Slop-Off, our vibe coding game jam: {SLOP_OFF_DATE}
    </span>
  {/if}
  <span
    class="flex items-center gap-2 rounded bg-amber-400 px-5 py-2 text-sm font-semibold text-amber-950 transition-colors group-hover:bg-amber-300"
  >
    <span class="icon-[mdi--door-open] size-5" aria-hidden="true"></span>
    Come in
  </span>
  {#if members.length > 0}
    <span class="mt-1 flex items-center gap-2 text-sm text-amber-100">
      <span class="flex -space-x-2">
        {#each members.slice(0, 5) as { user_id, avatar_url } (user_id)}
          <img
            src={avatar_url ?? DEFAULT_AVATAR}
            alt=""
            class="size-6 rounded-full ring-2 ring-[#1b1440]"
          />
        {/each}
      </span>
      {members.length === 1 ? '1 person is' : `${members.length} people are`} here right now
    </span>
  {/if}
{/snippet}

{#if onenter}
  <button onclick={onenter} class="house group cursor-pointer" class:compact={isCompact}
    >{@render content()}</button
  >
{:else}
  <a href={resolve('/house')} class="house group" class:compact={isCompact}>{@render content()}</a>
{/if}

<style>
  @reference "../../../layout.css";

  /* The sky over the terrace, with the lit floor of the living room */
  .house {
    @apply flex w-full flex-col items-center gap-1 rounded-lg px-5 pt-9 pb-12 text-center;
    background:
      linear-gradient(#0000 calc(100% - 1rem), #6f4a2f 0),
      radial-gradient(ellipse at 50% 115%, #ffa76566, #0000 55%),
      linear-gradient(#0b0f2a, #2a1f55 65%, #6d3a68);
  }

  .compact {
    @apply pt-5 pb-8;
  }

  .neon {
    color: #ffe3f1;
    text-shadow:
      0 0 0.1em #ff3d9a,
      0 0 0.35em #ff3d9a,
      0 0 0.8em #ff3d9a;
  }
</style>
