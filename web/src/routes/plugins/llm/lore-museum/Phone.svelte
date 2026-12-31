<script lang="ts" module>
  export type PhoneApp =
    | 'map'
    | 'people'
    | 'wallet'
    | 'food'
    | 'music'
    | 'lights'
    | 'tv'
    | 'tickets'
    | 'chores'
    | 'secrets';
</script>

<script lang="ts">
  // Our phone, on the page. Others see one in our hand: it's an accessory (`PHONE`). It never takes
  // the keyboard: we go on walking with it. A new app goes in `APPS`, and in what's shown below
  import { untrack } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { fly } from 'svelte/transition';
  import { authStore } from '../../../../lib/stores/auth.svelte';
  import { layoutCity } from './city';
  import { floorAt } from './floors';
  import type { Door } from './furniture';
  import { MALL_ZONES } from './mall';
  import { closestFirst, type Rooms } from './minimap';
  import ChoreList from './ChoreList.svelte';
  import EventCards from './EventCards.svelte';
  import MoodPicker from './MoodPicker.svelte';
  import MusicNow from './MusicNow.svelte';
  import MusicPicker from './MusicPicker.svelte';
  import { FLOOR_NAMES } from './floors';
  import OrderPanel from './OrderPanel.svelte';
  import { COOKS, statusLine } from './orders';
  import { PHONE_CASES } from './phone-cases';
  import PhoneMap from './PhoneMap.svelte';
  import PhonePeople from './PhonePeople.svelte';
  import PhoneSecrets from './PhoneSecrets.svelte';
  import PhoneTickets from './PhoneTickets.svelte';
  import PhoneTv from './PhoneTv.svelte';
  import PhoneWallet from './PhoneWallet.svelte';
  import type { createLoreMuseum, Destination } from './scene';
  import type { Settings } from './settings';
  import type { PageRect } from './tv';
  import type { VisitorConnection } from './visitors.svelte';

  type Props = {
    /** Null for the home screen */
    app: PhoneApp | null;
    /** In one of its fields */
    isTyping: boolean;
    settings: Settings;
    visitors: VisitorConnection;
    museum: ReturnType<typeof createLoreMuseum>;
    /** Of what's on the TV, when its app plays it: the phone is on its side then */
    tvPicture: { width: number; height: number } | null;
    /** On the page while we watch a TV, whose app isn't there then. Null for its usual one */
    place: PageRect | null;
    doors: Door[];
    /** By index in `PHONE_CASES` */
    phoneCase: number;
    hasRadioProblem: boolean;
    ontravel: (to: Destination) => void;
    onmap: () => void;
    onmention: (username: string) => void;
    /** To plan a movie night */
    onmarquee: () => void;
    onputaway: () => void;
    /** The keyboard goes back to the house */
    onaction: () => void;
  };
  let {
    app = $bindable(),
    isTyping = $bindable(),
    settings = $bindable(),
    visitors,
    museum,
    tvPicture,
    place,
    doors,
    phoneCase,
    hasRadioProblem,
    ontravel,
    onmap,
    onmention,
    onmarquee,
    onputaway,
    onaction
  }: Props = $props();

  const APPS: { id: PhoneApp; name: string; icon: string; color: string }[] = [
    { id: 'map', name: 'Map', icon: 'icon-[mdi--map-marker]', color: 'bg-emerald-600' },
    { id: 'people', name: 'People', icon: 'icon-[mdi--account-group]', color: 'bg-sky-600' },
    { id: 'wallet', name: 'Wallet', icon: 'icon-[mdi--wallet]', color: 'bg-amber-600' },
    { id: 'food', name: 'Food', icon: 'icon-[mdi--food]', color: 'bg-red-600' },
    { id: 'music', name: 'Music', icon: 'icon-[mdi--music]', color: 'bg-violet-600' },
    { id: 'lights', name: 'Lights', icon: 'icon-[mdi--lava-lamp]', color: 'bg-fuchsia-600' },
    { id: 'tv', name: 'TV', icon: 'icon-[mdi--television]', color: 'bg-rose-600' },
    { id: 'tickets', name: 'Tickets', icon: 'icon-[mdi--ticket]', color: 'bg-yellow-700' },
    { id: 'chores', name: 'Chores', icon: 'icon-[mdi--broom]', color: 'bg-teal-600' },
    { id: 'secrets', name: '???', icon: 'icon-[mdi--help]', color: 'bg-neutral-800' }
  ];
  // Older plugins have no movie nights nor moods
  let apps = $derived(
    APPS.filter(
      ({ id }) =>
        (id !== 'tv' || !place) &&
        (id !== 'secrets' || visitors.hasSecrets) &&
        (id !== 'tickets' || visitors.movieNights) &&
        (id !== 'chores' || visitors.chores) &&
        (id !== 'lights' || visitors.mood !== null)
    )
  );
  $effect(() => {
    if (app === 'secrets') untrack(visitors.showSecrets);
  });
  let opened = $derived(APPS.find(({ id }) => id === app));

  // Where everyone is, for the apps that say so
  const POSITIONS_MS = 250;
  let needsPositions = $derived(app === 'map' || app === 'people' || app === 'food');
  const look = () => ({
    people: museum.positions(),
    staff: museum.staff(),
    errand: museum.errandDoing(),
    loungers: visitors.loungers().map(({ member }) => member)
  });
  let seen = $state.raw(untrack(look));
  $effect(() => {
    if (!needsPositions) return;
    const update = () => (seen = look());
    untrack(update);
    const interval = setInterval(update, POSITIONS_MS);
    return () => clearInterval(interval);
  });
  let city = $derived(layoutCity(doors));
  let rooms = $derived<Rooms>({ doors, city, bedrooms: visitors.bedrooms });

  let now = $state.raw(new Date());
  $effect(() => {
    const interval = setInterval(() => (now = new Date()), 5000);
    return () => clearInterval(interval);
  });
  let time = $derived(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

  let casing = $derived.by(() => {
    const { background, color } = PHONE_CASES[phoneCase] ?? PHONE_CASES[0];
    return background ?? color;
  });
  const bank = MALL_ZONES.find(({ name }) => name === 'Bank');
  let ownCapsules = $derived(visitors.mall?.capsules[authStore.user?.user_id ?? ''] ?? {});

  /** What's clicked gives the keyboard back, except its fields. And we hear about these */
  function watchKeyboard(phone: HTMLElement) {
    const onclick = ({ target }: Event) => {
      if (!(target as Element).closest('input, label')) onaction();
    };
    const onfocusin = ({ target }: Event) =>
      (isTyping = target instanceof HTMLInputElement && target.type !== 'range');
    const onfocusout = () => (isTyping = false);
    phone.addEventListener('click', onclick);
    phone.addEventListener('focusin', onfocusin);
    phone.addEventListener('focusout', onfocusout);
    return () => {
      phone.removeEventListener('click', onclick);
      phone.removeEventListener('focusin', onfocusin);
      phone.removeEventListener('focusout', onfocusout);
      isTyping = false;
    };
  }
</script>

<!-- On small pages it covers the bottom, and leaves room above it for the player of YouTube. On its
side, `phonePlayer` knows how big all of this is. The TV app leaves at once, or we'd hear it twice -->
<section
  aria-label="Phone"
  {@attach watchKeyboard}
  transition:fly={{ y: 600, duration: prefersReducedMotion.current || app === 'tv' ? 0 : 250 }}
  style:background={casing}
  style:left={place && `${place.left}px`}
  style:top={place && `${place.top}px`}
  style:width={place && `${place.width}px`}
  style:height={place && `${place.height}px`}
  class="absolute p-1.5 text-xs text-white shadow-2xl ring-1 ring-white/25 {place
    ? 'rounded-[2.5rem]'
    : 'mx-auto pb-0 sm:right-3 sm:bottom-[calc(var(--bottom)+0.5rem)] sm:left-auto sm:mx-0 sm:pb-1.5'} {place
    ? ''
    : tvPicture
      ? 'sideways inset-x-0 bottom-0 w-fit rounded-t-2xl min-[1750px]:bottom-3 sm:rounded-2xl'
      : 'inset-x-3 bottom-0 h-[min(50dvh,calc(100dvh-25rem))] min-h-60 max-w-90 rounded-t-[2.5rem] sm:h-[min(540px,calc(100dvh-var(--bottom)-5.5rem))] sm:w-67.5 sm:rounded-[2.5rem] xl:bottom-3 xl:h-[min(540px,calc(100dvh-5.5rem))]'}"
>
  <!-- The buttons on its sides -->
  {#each tvPicture ? ['-top-0.75 right-20 h-0.75 w-7', '-top-0.75 right-30 h-0.75 w-7'] : ['-left-0.75 top-20 h-7 w-0.75', '-left-0.75 top-30 h-7 w-0.75', '-right-0.75 top-24 h-12 w-0.75'] as place (place)}
    <span
      class="absolute rounded brightness-75 {place}"
      style:background={casing}
      aria-hidden="true"
    ></span>
  {/each}

  <div
    class="flex size-full flex-col overflow-hidden border-4 border-b-0 border-black bg-linear-to-b from-[#2a1a0c] to-[#0d0906] sm:border-b-4 {tvPicture
      ? 'rounded-t-xl sm:rounded-xl' // Nearly nothing of the player is cut
      : 'rounded-t-[2.1rem] sm:rounded-[2.1rem]'}"
  >
    {#if !tvPicture}
      <div class="flex shrink-0 items-center justify-between px-5 pt-1.5 pb-1 font-semibold">
        <time class="tabular-nums">{time}</time>
        <span class="h-3.5 w-14 rounded-full bg-black" aria-hidden="true"></span>
        <span title="People in the house" class="flex items-center gap-1 tabular-nums">
          <span class="icon-[mdi--account] size-3.5" aria-hidden="true"></span>
          {visitors.members.length}
          <span class="sr-only">in the house</span>
        </span>
      </div>

      {#if opened}
        <h2 class="shrink-0 px-4 py-1.5 text-base font-semibold text-amber-200">{opened.name}</h2>
      {/if}
    {/if}
    {#if tvPicture}
      <PhoneTv
        {visitors}
        {museum}
        picture={tvPicture}
        bind:volume={settings.streamVolume}
        {ontravel}
        {onaction}
      />
    {:else if app === 'map'}
      <PhoneMap people={seen.people} staff={seen.staff} own={museum.own} {rooms} {onmap} />
    {:else}
      <div class="flex min-h-0 grow flex-col gap-3 overflow-y-auto px-3 py-1 *:shrink-0">
        {#if app === 'people'}
          <PhonePeople
            people={seen.people}
            loungers={seen.loungers}
            {rooms}
            {ontravel}
            {onmention}
          />
        {:else if app === 'wallet'}
          <PhoneWallet
            wallet={visitors.wallet}
            hasMall={visitors.mall !== null}
            capsuleCount={Object.keys(ownCapsules).length}
            onbank={() => bank && ontravel({ zone: bank })}
          />
        {:else if app === 'food'}
          {#if visitors.orders}
            {@const { queue } = visitors.orders}
            {@const isTooFar = floorAt(seen.people[0]) !== 'house'}
            <p role="status" class="rounded-lg bg-white/5 p-2">
              {statusLine(seen.errand, queue[0] ?? null, visitors.ownId)}
              {#if queue.length > 1}{queue.length} orders in the queue.{/if}
            </p>
            {#if isTooFar}
              <p class="text-amber-200">
                They only deliver on the ground floor and the terrace.
                {visitors.orders.hasPresents
                  ? 'From here, you can order for people who are there.'
                  : 'Order from there.'}
              </p>
            {/if}
            <OrderPanel
              cooks={COOKS}
              {queue}
              ownId={visitors.ownId}
              {isTooFar}
              others={visitors.orders.hasPresents
                ? closestFirst(seen.people[0], seen.people.slice(1))
                : []}
              onorder={visitors.orderFood}
              oncancel={visitors.cancelOrder}
              ongiveback={null}
              onclose={null}
            />
          {:else}
            <p class="p-4 text-center text-gray-300">Nobody picks up. Try again later.</p>
          {/if}
        {:else if app === 'music'}
          {#if visitors.music}
            <div class="flex flex-col gap-1.5 rounded-lg bg-white/5 p-2">
              {#if visitors.music.playing || visitors.radio?.playing}
                <MusicNow
                  {visitors}
                  music={visitors.music}
                  bind:volume={settings.musicVolume}
                  bind:isOn={settings.hasMusic}
                  bind:isRadioOn={settings.hasRadio}
                  {hasRadioProblem}
                  {onaction}
                />
              {:else}
                <p class="text-gray-300">
                  Nothing is on. Pick something for everyone on this floor.
                </p>
              {/if}
            </div>
            <MusicPicker {visitors} music={visitors.music} takesFocus={false} {onaction} />
            {#if visitors.musicElsewhere.length > 0}
              <section class="flex flex-col gap-0.5 rounded-lg bg-white/5 p-2">
                <h3 class="font-semibold">On other floors</h3>
                {#each visitors.musicElsewhere as { floor, title } (floor)}
                  <p class="truncate text-gray-300" {title}>{FLOOR_NAMES[floor]}: {title}</p>
                {/each}
              </section>
            {/if}
          {:else}
            <p class="p-4 text-center text-gray-300">The jukebox doesn't answer.</p>
          {/if}
        {:else if app === 'lights'}
          <MoodPicker {visitors} {onaction} />
        {:else if app === 'tickets'}
          <PhoneTickets
            nights={visitors.movieNights ?? []}
            ownUserId={authStore.user?.user_id}
            onhold={visitors.holdTicket}
            {onmarquee}
          />
          {#if visitors.events}
            <h3 class="font-semibold">Discord events</h3>
            <EventCards events={visitors.events} />
          {/if}
        {:else if app === 'chores' && visitors.chores}
          <ChoreList
            chores={visitors.chores}
            bedrooms={visitors.bedrooms}
            ownUserId={authStore.user?.user_id}
            {ontravel}
          />
        {:else if app === 'secrets'}
          <PhoneSecrets card={visitors.secrets} />
        {:else if app === 'tv'}
          <PhoneTv
            {visitors}
            {museum}
            picture={null}
            bind:volume={settings.streamVolume}
            {ontravel}
            {onaction}
          />
        {:else}
          <p class="text-center text-4xl font-light tabular-nums" aria-hidden="true">{time}</p>
          <p class="text-center text-gray-300">
            {now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <ul class="grid grid-cols-3 gap-x-2 gap-y-2.5 pt-1">
            {#each apps as { id, name, icon, color } (id)}
              <li>
                <button
                  onclick={() => (app = id)}
                  class="group flex w-full cursor-pointer flex-col items-center gap-1"
                >
                  <span
                    class="relative grid size-13 place-items-center rounded-2xl shadow-lg group-hover:brightness-125 {color}"
                  >
                    <span class="{icon} size-7" aria-hidden="true"></span>
                    {#if id === 'secrets' && visitors.hasNewSecret}
                      <span class="absolute -top-1 -right-1 size-3 rounded-full bg-red-500">
                        <span class="sr-only">Something new</span>
                      </span>
                    {/if}
                  </span>
                  {name}
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}

    <!-- The bar at the bottom, easier to click than it looks -->
    <button
      onclick={() => {
        if (app) app = null;
        else onputaway();
      }}
      aria-label={app ? 'Home screen' : 'Put the phone away'}
      title={app ? 'Home screen (Esc)' : 'Put it away (P)'}
      class="group grid h-6 w-full shrink-0 cursor-pointer place-items-center"
    >
      <span class="h-1 w-24 rounded-full bg-white/60 group-hover:bg-amber-300" aria-hidden="true"
      ></span>
    </button>
  </div>
</section>

<style>
  @media (prefers-reduced-motion: no-preference) {
    .sideways {
      animation: turn 0.25s ease-out;
    }
  }

  @keyframes turn {
    from {
      rotate: 90deg;
      scale: 0.6;
    }
  }
</style>
