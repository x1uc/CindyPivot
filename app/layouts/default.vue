<template>
  <div class="wb-shell">
    <WorkbenchRail />
    <main class="wb-stage">
      <slot />
    </main>
  </div>
</template>

<style scoped>
.wb-shell {
  display: flex;
  height: 100%;
  width: 100%;
  overflow: hidden;
  background: var(--wb-canvas);
}

.wb-stage {
  flex: 1;
  min-width: 0;
  margin: 0;
  background: var(--wb-surface);
  border-radius: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

@media (max-width: 720px) {
  .wb-shell {
    flex-direction: column;
  }

  .wb-stage {
    order: 1;
  }
}
</style>
