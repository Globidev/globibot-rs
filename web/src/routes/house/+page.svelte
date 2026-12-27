<script lang="ts">
  import DiscordLogin from '$lib/components/DiscordLogin.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import LoreBookTab from '../plugins/llm/tabs/LoreBookTab.svelte';
</script>

<svelte:head><title>The Movie Night Gaming House</title></svelte:head>

<div class="mx-auto max-w-5xl">
  {#if !authStore.initialized}
    <p class="text-center text-sm">Loading authentication status...</p>
  {:else if authStore.user == null}
    <div class="flex flex-col items-center gap-4 text-center text-sm">
      <p>You must be logged in to enter the Movie Night Gaming House.</p>
      <DiscordLogin />
    </div>
  {:else}
    <!-- The museum in the basement is the lore book: it has everything that takes -->
    <LoreBookTab isHouse />
  {/if}
</div>
