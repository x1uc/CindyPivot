<script setup lang="ts">
import { DISCOVERED_TOOLS } from '~/utils/discoverTools'

const defaultTool = DISCOVERED_TOOLS[0]

if (defaultTool) {
  await navigateTo(defaultTool.route, { replace: true })
}
</script>

<template>
  <div class="wb-empty-root">
    <p>工作台尚未安装任何工具插件（请在 tools/ 目录下添加工具）。</p>
  </div>
</template>

<style scoped>
.wb-empty-root {
  flex: 1;
  display: grid;
  place-items: center;
  color: var(--wb-muted);
}
</style>
