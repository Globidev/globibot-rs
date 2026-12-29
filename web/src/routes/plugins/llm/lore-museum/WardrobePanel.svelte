<script lang="ts">
  import { untrack } from 'svelte';
  import { ACCESSORIES, isSnack, isWorn, toggleAccessory } from './accessories';
  import { colorsOf } from './character';
  import {
    emojisIn,
    MAX_EMOJIS,
    OUTFIT_CHOICES,
    outfitChoice,
    PLAIN_OUTFIT,
    type Outfit,
    type OutfitKey,
    type OutfitOption
  } from './outfits';
  import { accessoryGood, outfitGood, type Good, type Lock } from './shop';
  import type { StarboardPost } from './starboard';
  import StarboardPicker from './StarboardPicker.svelte';

  type Props = {
    userId: string;
    outfit: Outfit;
    // Null when the plugin doesn't keep outfits yet: there are only accessories then
    onwear: ((outfit: Outfit) => void) | null;
    accessories: number;
    onaccessories: (worn: number) => void;
    // What the mall sells can only be worn once it's theirs
    lockOf: (good: Good | undefined) => Lock;
    // The latest first
    starboard: StarboardPost[];
    // Of their lore
    loreEmojis: string[];
    // Shows them, when there's no mirror
    mountPreview: ((canvas: HTMLCanvasElement) => void) | null;
    onclose: () => void;
  };
  const {
    userId,
    outfit,
    onwear,
    accessories,
    onaccessories,
    lockOf,
    starboard,
    loreEmojis,
    mountPreview,
    onclose
  }: Props = $props();

  // Ours from now on: what comes back from the server is always a bit late
  let choices = $state(untrack(() => OUTFIT_CHOICES.map(({ key }) => outfitChoice(outfit, key))));
  let emojis = $state.raw(untrack(() => outfit.emojis));
  let picture = $state(untrack(() => outfit.picture));
  let isPickingPicture = $state(false);
  let pictures = $derived(starboard.filter(({ image }) => image));

  const wear = () => onwear?.({ choices: [...choices], emojis, picture });
  function pin(wanted: string[]) {
    emojis = wanted.slice(0, MAX_EMOJIS);
    wear();
  }
  function reset() {
    choices = OUTFIT_CHOICES.map(() => 0);
    ({ emojis, picture } = PLAIN_OUTFIT);
    isPickingPicture = false;
    wear();
  }

  // Each kind of clothes with its color
  type Section = { title: string; keys: OutfitKey[] };
  const TABS: { name: string; sections: Section[] }[] = [
    {
      name: 'Clothes',
      sections: [
        { title: 'Dress', keys: ['dress', 'dressColor'] },
        { title: 'Shirt', keys: ['shirt', 'shirtColor'] },
        { title: 'Jacket', keys: ['jacket', 'jacketColor'] },
        { title: 'Trousers and skirts', keys: ['trousers', 'trousersColor'] }
      ]
    },
    {
      name: 'Hair',
      sections: [
        { title: 'Hairstyle', keys: ['hairstyle', 'hair'] },
        { title: 'In your hair', keys: ['inHair', 'inHairColor'] },
        { title: 'Skin', keys: ['skin'] }
      ]
    },
    {
      name: 'Shoes',
      sections: [
        { title: 'Shoes', keys: ['shoes', 'shoesColor'] },
        { title: 'Tights and socks, on bare legs', keys: ['tights'] }
      ]
    },
    {
      name: 'Extras',
      sections: [
        { title: 'Earrings', keys: ['earrings'] },
        { title: 'Necklace', keys: ['necklace'] },
        { title: 'Bag', keys: ['bag', 'bagColor'] },
        { title: 'Phone case', keys: ['phoneCase'] }
      ]
    }
  ];
  const EXTRAS = TABS.length - 1;
  // Older plugins only have accessories
  let tab = $state(untrack(() => (onwear ? 0 : EXTRAS)));
  const indexOf = (key: OutfitKey) => OUTFIT_CHOICES.findIndex((choice) => choice.key === key);
  const nameOf = (key: OutfitKey) =>
    OUTFIT_CHOICES[indexOf(key)].options[choices[indexOf(key)]].name;
  // Colors of nothing, or of what's under a dress
  const isShown = (key: OutfitKey) => {
    const hasDress = nameOf('dress') !== 'No dress';
    switch (key) {
      case 'dressColor':
        return hasDress;
      case 'shirtColor':
        return !hasDress || nameOf('dress') === 'Pinafore';
      case 'trousersColor':
        return !hasDress;
      case 'jacketColor':
        return nameOf('jacket') !== 'No jacket';
      case 'shoesColor':
        return nameOf('shoes') !== 'Barefoot';
      case 'inHairColor':
        // The ties of these too
        return (
          nameOf('inHair') === 'Bow' ||
          ['Ponytail', 'Space buns', 'Braids'].includes(nameOf('hairstyle'))
        );
      case 'bagColor':
        return nameOf('bag') !== 'No bag';
      default:
        return true;
    }
  };
  function choose(key: OutfitKey, option: number) {
    choices[indexOf(key)] = option;
    // It would hide them
    if (key === 'shirt' || key === 'trousers') choices[indexOf('dress')] = 0;
    wear();
  }
  const own = $derived(colorsOf(userId));
  const ownColor = (key: OutfitKey) =>
    ({
      skin: own.skin,
      hair: own.hair,
      shirtColor: own.shirt,
      jacketColor: own.jacket,
      trousersColor: own.trousers,
      shoesColor: own.shoes,
      dressColor: own.dress,
      inHairColor: own.inHair,
      bagColor: own.bag
    })[key as 'skin'];
  const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;
</script>

{#snippet locked(name: string, price: number)}
  <button
    disabled
    title="{name}: {price} chips, at the mall"
    class="rounded bg-white/5 px-2 py-1 text-gray-400"
  >
    🔒 {name} <span class="text-xs text-amber-200/80">{price}</span>
    <span class="sr-only">chips, at the mall</span>
  </button>
{/snippet}

{#snippet option(key: OutfitKey)}
  {@const i = indexOf(key)}
  {@const { name: title, options } = OUTFIT_CHOICES[i]}
  <div class="flex flex-wrap gap-1.5" role="group" aria-label={title}>
    {#each options as OutfitOption[] as { name, color }, index (name)}
      {@const swatch = color ?? ownColor(key)}
      {@const lock = lockOf(outfitGood(key, index))}
      {#if typeof lock === 'object'}
        {@render locked(name, lock.price)}
      {:else if lock === 'open'}
        <button
          onclick={() => choose(key, index)}
          title={name}
          aria-label={name}
          aria-pressed={choices[i] === index}
          style:background-color={swatch === undefined ? undefined : css(swatch)}
          class="cursor-pointer rounded {swatch === undefined
            ? choices[i] === index
              ? 'bg-amber-400 px-2 py-1 font-semibold text-amber-950'
              : 'bg-white/10 px-2 py-1 hover:bg-white/20'
            : `size-6 ring-offset-2 ring-offset-gray-900 hover:brightness-125 ${
                choices[i] === index ? 'ring-2 ring-amber-400' : ''
              }`}"
        >
          {swatch === undefined ? name : ''}
        </button>
      {/if}
    {/each}
  </div>
{/snippet}

{#snippet emojisAndPicture()}
  <div class="flex flex-col gap-2">
    <label class="flex flex-col gap-1.5">
      <span class="text-gray-400">Emojis on your chest, {MAX_EMOJIS} at most</span>
      <input
        value={emojis.join('')}
        oninput={(event) => {
          if ((event as Event as InputEvent).isComposing) return;
          pin(emojisIn(event.currentTarget.value));
          event.currentTarget.value = emojis.join('');
        }}
        placeholder="Paste or type some"
        autocomplete="off"
        class="rounded border border-gray-600 bg-black/60 px-3 py-2 text-lg outline-none placeholder:text-sm focus:border-amber-400"
      />
    </label>
    {#if loreEmojis.length > 0}
      <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="From your lore">
        <span class="text-xs text-gray-400">From your lore:</span>
        {#each new Set(loreEmojis) as emoji (emoji)}
          {@const isOn = emojis.includes(emoji)}
          <button
            onclick={() => pin(isOn ? emojis.filter((e) => e !== emoji) : [...emojis, emoji])}
            disabled={!isOn && emojis.length >= MAX_EMOJIS}
            aria-pressed={isOn}
            class="grid size-7 cursor-pointer place-items-center rounded text-base disabled:cursor-default disabled:opacity-40 {isOn
              ? 'bg-amber-400'
              : 'bg-white/10 enabled:hover:bg-white/20'}"
          >
            {emoji}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <div class="flex flex-col gap-2">
    <h3 class="text-gray-400">Picture of the starboard</h3>
    <div class="flex gap-1.5">
      <button
        onclick={() => (isPickingPicture = !isPickingPicture)}
        aria-expanded={isPickingPicture}
        class="cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
      >
        {picture ? 'Pick another' : 'Pick one'}
      </button>
      {#if picture}
        <button
          onclick={() => {
            picture = null;
            wear();
          }}
          class="cursor-pointer rounded bg-white/10 px-2 py-1 hover:bg-white/20"
        >
          Take it off
        </button>
      {/if}
    </div>
    {#if isPickingPicture}
      <StarboardPicker
        posts={pictures}
        picked={picture}
        onpick={(id) => {
          picture = id;
          wear();
        }}
      />
    {/if}
    {#if picture}{@render option('print')}{/if}
  </div>
{/snippet}

{#snippet worn()}
  <div class="flex flex-col gap-2">
    <h3 class="text-gray-400">Accessories</h3>
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Accessories">
      {#each ACCESSORIES as { name }, i (name)}
        {@const lock = lockOf(accessoryGood(i))}
        {#if typeof lock === 'object'}
          {@render locked(name, lock.price)}
        {:else if lock === 'open' && !isSnack(i)}
          {@const isOn = isWorn(accessories, i)}
          <button
            onclick={() => onaccessories(toggleAccessory(accessories, i))}
            aria-pressed={isOn}
            class="cursor-pointer rounded px-2 py-1 {isOn
              ? 'bg-amber-400 font-semibold text-amber-950'
              : 'bg-white/10 hover:bg-white/20'}"
          >
            {name}
          </button>
        {/if}
      {/each}
    </div>
  </div>
{/snippet}

<section
  aria-label="What you wear"
  class="absolute inset-x-3 bottom-[calc(var(--bottom)+0.5rem)] flex max-h-[60dvh] flex-col rounded-lg bg-gray-900/95 text-sm shadow-2xl ring-1 ring-[#b8862f] sm:top-16 sm:right-3 sm:bottom-[calc(var(--bottom)+0.5rem)] sm:left-auto sm:max-h-none sm:w-80 xl:bottom-3"
>
  <header class="flex items-center justify-between border-b border-gray-700 px-4 py-3">
    <h2 class="font-semibold">Your wardrobe</h2>
    <button onclick={onclose} class="cursor-pointer text-xs text-gray-400 hover:text-white">
      Done
    </button>
  </header>
  {#if mountPreview}
    <canvas
      {@attach mountPreview}
      aria-label="Your character, as others see it"
      class="mx-auto shrink-0 max-sm:h-28! max-sm:w-auto!"
    ></canvas>
  {/if}
  {#if onwear}
    <div class="flex border-b border-gray-700" role="group" aria-label="Parts of your wardrobe">
      {#each TABS as { name }, i (name)}
        <button
          onclick={() => (tab = i)}
          aria-pressed={tab === i}
          class="-mb-px flex-1 cursor-pointer border-b-2 px-2 py-2 {tab === i
            ? 'border-amber-400 font-semibold'
            : 'border-transparent text-gray-400 hover:text-white'}"
        >
          {name}
        </button>
      {/each}
    </div>
  {/if}
  <div class="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
    {#if onwear}
      {#each TABS[tab].sections as { title, keys } (title)}
        <div class="flex flex-col gap-2">
          <h3 class="text-gray-400">{title}</h3>
          {#each keys as key (key)}
            {#if isShown(key)}{@render option(key)}{/if}
          {/each}
        </div>
      {/each}

      {#if tab === EXTRAS}{@render emojisAndPicture()}{/if}
    {/if}

    {#if tab === EXTRAS}{@render worn()}{/if}

    {#if onwear}
      <button
        onclick={reset}
        class="cursor-pointer self-start text-xs text-gray-400 hover:text-white"
      >
        Back to plain clothes
      </button>
    {/if}
  </div>
</section>
