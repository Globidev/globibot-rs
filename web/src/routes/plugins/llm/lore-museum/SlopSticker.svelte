<script lang="ts">
  // One of the stickers around the TV, in the middle of the page for as long as the airhorn and its
  // voice. What it says is also in the news, for screen readers
  // ponytail: only for one day, delete it afterwards, see `slop-off.ts`
  import type { Shout } from './slop-off';

  const { shout }: { shout: Shout } = $props();

  const COPIES = Array.from({ length: 12 }, (_, i) => ({
    angle: (i / 12) * 360 + 15 * Math.random(),
    // From the middle, in hundredths of the smallest side of the page
    reach: 38 + 14 * Math.random(),
    turn: Math.random() * 720 - 360,
    late: 0.05 + 0.1 * Math.random()
  }));
  const tilt = (Math.random() < 0.5 ? -1 : 1) * (5 + 5 * Math.random());
</script>

<div
  aria-hidden="true"
  style:--color={shout.color}
  style:--ink={shout.ink}
  style:--tilt="{tilt}deg"
  class="stage pointer-events-none absolute inset-0 grid place-items-center overflow-hidden"
>
  <div class="rays"></div>
  <div class="ring"></div>
  {#each COPIES as { angle, reach, turn, late }, i (i)}
    <span
      class="sticker copy"
      style:--angle="{angle}deg"
      style:--reach="{reach}vmin"
      style:--turn="{turn}deg"
      style:animation-delay="{late}s">{shout.text}</span
    >
  {/each}
  <div class="slam"><span class="sticker big">{shout.text}</span></div>
</div>

<style>
  .stage > * {
    grid-area: 1 / 1;
  }
  .stage {
    /* The rays are larger than the page */
    grid-template: 100% / 100%;
    animation: leave 0.35s 3.9s ease-in forwards;
  }
  @keyframes leave {
    to {
      opacity: 0;
      transform: scale(1.25);
    }
  }

  .sticker {
    border: 0.12em solid white;
    border-radius: 0.35em;
    background: var(--color);
    color: var(--ink);
    padding: 0.1em 0.45em 0.14em;
    font:
      italic 900 1em/1.15 Impact,
      'Arial Black',
      system-ui,
      sans-serif;
    white-space: nowrap;
  }
  .big {
    display: block;
    max-width: 92vw;
    font-size: clamp(2rem, 8vw, 7.5rem);
    text-align: center;
    text-wrap: balance;
    white-space: normal;
    box-shadow: 0 0.12em 0.5em rgb(0 0 0 / 0.6);
    /* With the three blasts, then with the voice */
    animation:
      shake 0.12s 0.25s 14 linear,
      beat 0.3s 2.05s 3 ease-out;
  }
  .slam {
    rotate: var(--tilt);
    animation: slam 0.28s cubic-bezier(0.5, 0, 0.9, 0.6) backwards;
  }
  @keyframes slam {
    from {
      transform: scale(5) rotate(-25deg);
      opacity: 0;
    }
  }
  @keyframes shake {
    25% {
      transform: translate(0.05em, -0.04em) rotate(0.8deg);
    }
    75% {
      transform: translate(-0.05em, 0.04em) rotate(-0.8deg);
    }
  }
  @keyframes beat {
    30% {
      transform: scale(1.12);
    }
  }

  .rays {
    width: 130vmin;
    height: 130vmin;
    opacity: 0.55;
    background: repeating-conic-gradient(var(--color) 0 9deg, transparent 9deg 24deg);
    mask-image: radial-gradient(closest-side, black 25%, transparent);
    animation:
      turn 12s linear infinite,
      open 0.5s 0.2s ease-out backwards;
  }
  @keyframes turn {
    to {
      rotate: 360deg;
    }
  }
  @keyframes open {
    from {
      transform: scale(0);
    }
  }

  .ring {
    width: 100vmin;
    height: 100vmin;
    border: 3vmin solid white;
    border-radius: 50%;
    opacity: 0;
    animation: spread 0.6s 0.25s ease-out;
  }
  @keyframes spread {
    from {
      transform: scale(0.1);
      opacity: 0.9;
    }
  }

  .copy {
    font-size: clamp(0.7rem, 2.2vmin, 1.4rem);
    opacity: 0;
    animation: fly 1.7s cubic-bezier(0.1, 0.7, 0.4, 1) backwards;
  }
  @keyframes fly {
    from {
      transform: rotate(var(--angle)) translateX(0) rotate(calc(-1 * var(--angle)));
      opacity: 1;
    }
    60% {
      opacity: 1;
    }
    to {
      transform: rotate(var(--angle)) translateX(var(--reach))
        rotate(calc(var(--turn) - var(--angle)));
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .rays,
    .big,
    .slam {
      animation: none;
    }
    .ring,
    .copy {
      display: none;
    }
    @keyframes leave {
      to {
        opacity: 0;
      }
    }
  }
</style>
