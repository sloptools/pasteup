<script lang="ts">
  import Icon from './Icon.svelte'
  import Slider from './Slider.svelte'
  import ContextMenu, { type Item } from './ContextMenu.svelte'
  import { activeLayer, app, channels, masking, removeLayer, type Channel, type Layer } from './state.svelte'
  import LayerSettings from './LayerSettings.svelte'
  import { addAdjust, duplicate, newGrunge, newLayer } from './layerOps'
  import { fxKinds, isOff, removeFx } from './layerFx'
  import { thumbs } from './thumbs.svelte'
  import { copyTo, present, remove as removeChannel, short, show } from './channels'

  let { onmerge }: { onmerge: () => void } = $props()
  const active = $derived(activeLayer())

  let armed = $state<string | null>(null)
  let menu = $state<{ x: number; y: number; items: Item[] } | null>(null)

  // On a row the menu acts on that layer, which becomes active; elsewhere only new layers.
  function openMenu(e: MouseEvent) {
    e.preventDefault()
    const row = (e.target as HTMLElement).closest<HTMLElement>('.row')
    if (row?.dataset.id) app.active = row.dataset.id
    const items: Item[] = [
      { label: 'new layer', key: '⌘⇧N', action: newLayer },
      { label: 'new adjustment', key: '⌘⇧A', action: addAdjust },
      { label: 'new grunge layer', action: newGrunge },
    ]
    const l = row && activeLayer()
    if (l) {
      const at = app.layers.indexOf(l)
      items.push(
        { label: 'rename', key: '↵', action: () => (app.renaming = l.id) },
        { label: 'duplicate', key: '⌘J', action: duplicate },
        { label: 'merge down', key: '⌘E', action: onmerge, disabled: at < 1 },
        ...fxKinds.filter((k) => l[k]).map((k) => ({ label: `remove ${k}`, action: () => removeFx(l, k) })),
        ...channels.filter((ch) => ch !== app.channel).map((ch) => ({ label: `copy to ${ch}`, action: () => copyTo(l, ch) })),
        { label: 'delete', action: () => removeLayer(l.id), danger: true },
      )
    }
    menu = { x: e.clientX, y: e.clientY, items }
  }
  let list: HTMLDivElement
  // While a row is dragged: its id and the gap it would drop into, counted from the top.
  let drag = $state<{ id: string; slot: number } | null>(null)
  let lineY = $state(0)

  function grab(e: PointerEvent, l: Layer) {
    app.active = l.id
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input')) return
    const row = e.currentTarget as HTMLElement
    const startY = e.clientY
    row.setPointerCapture(e.pointerId)

    const move = (m: PointerEvent) => {
      if (!drag && Math.abs(m.clientY - startY) < 4) return
      const rows = [...list.querySelectorAll<HTMLElement>('.row')]
      const top = list.getBoundingClientRect().top
      let slot = rows.findIndex((r) => m.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2)
      if (slot < 0) slot = rows.length
      const edge = slot < rows.length ? rows[slot].getBoundingClientRect().top : rows[rows.length - 1].getBoundingClientRect().bottom
      lineY = edge - top + list.scrollTop
      drag = { id: l.id, slot }
    }
    const up = () => {
      row.removeEventListener('pointermove', move)
      row.removeEventListener('pointerup', up)
      row.removeEventListener('pointercancel', up)
      if (drag) drop(drag.id, drag.slot)
      drag = null
    }
    row.addEventListener('pointermove', move)
    row.addEventListener('pointerup', up)
    row.addEventListener('pointercancel', up)
  }

  // The list shows the top layer first, so slot s lies above array index n - s.
  function drop(id: string, slot: number) {
    const from = app.layers.findIndex((l) => l.id === id)
    let to = app.layers.length - slot
    if (from < to) to--
    if (from < 0 || to === from) return
    const [taken] = app.layers.splice(from, 1)
    app.layers.splice(to, 0, taken)
  }
  let disarm = 0

  // Two clicks delete, the first arms for a moment.
  function remove(id: string) {
    if (armed !== id) {
      armed = id
      clearTimeout(disarm)
      disarm = setTimeout(() => (armed = null), 2500)
      return
    }
    removeLayer(id)
    armed = null
  }

  function channelMenu(e: MouseEvent, ch: Channel) {
    e.preventDefault()
    e.stopPropagation()
    const items: Item[] = [{ label: 'show faintly over others', action: () => (app.onion.channel = ch), disabled: ch === app.channel }]
    if (ch !== 'color') items.push({ label: `remove ${ch}`, action: () => removeChannel(ch), danger: true })
    menu = { x: e.clientX, y: e.clientY, items }
  }

  // Effects that show, the mask aside: it has its own button.
  const effects = (l: Layer) => fxKinds.filter((k) => k !== 'mask' && l[k] && !isOff(l, k))

  function rename(l: Layer, name: string) {
    if (app.renaming !== l.id) return
    if (name.trim()) l.name = name.trim()
    app.renaming = null
  }

  function nameKey(e: KeyboardEvent, l: Layer) {
    const input = e.currentTarget as HTMLInputElement
    if (e.key === 'Enter') rename(l, input.value)
    else if (e.key === 'Escape') app.renaming = null
    else return
    e.preventDefault()
  }

  function focus(input: HTMLInputElement) {
    input.focus()
    input.select()
  }
</script>

<div class="layers" role="presentation" oncontextmenu={openMenu} onpointerdown={() => (app.focus = 'layers')}>
  <div class="head" class:focus={app.focus === 'layers'}>
    {#each channels as ch, i}
      {@const there = present().includes(ch)}
      <button
        class="tab caps"
        class:on={app.channel === ch}
        class:absent={!there}
        title={there ? `${ch} (⌘${i + 1}); right-click for more` : `add ${ch} (⌘⇧${i + 1})`}
        onclick={() => show(ch)}
        oncontextmenu={(e) => there && channelMenu(e, ch)}>{short[ch]}</button
      >
    {/each}
  </div>
  {#if present().length > 1}
    <div class="channel-row">
      <span class="kind mono">onion</span>
      <select class="mono" title="Another channel faintly over the canvas, for reference" value={app.onion.channel ?? ''} onchange={(e) => (app.onion.channel = (e.currentTarget.value || null) as Channel | null)}>
        <option value="">none</option>
        {#each present().filter((ch) => ch !== app.channel) as ch}<option value={ch}>{ch}</option>{/each}
      </select>
      {#if app.onion.channel}
        <div class="onion-opacity"><Slider bind:value={app.onion.opacity} min={0.05} max={1} step={0.05} scale={100} title="Onion opacity" /></div>
      {/if}
    </div>
    {#if present().includes('emission')}
      <div class="channel-row">
        <span class="kind mono">glow</span>
        <div class="onion-opacity"><Slider bind:value={app.emissionStrength} min={0} max={10} step={0.1} decimals={1} reset={1} title="Emission strength, in Blender and the 3D view; double-click resets" /></div>
      </div>
    {/if}
    {#if present().includes('ao')}
      <div class="channel-row">
        <button class="check" class:on={app.bakeAO} title="Export and Blender get the color with the AO multiplied in; off writes the AO as its own file" onclick={() => (app.bakeAO = !app.bakeAO)}>
          <span class="box"></span>ao into color
        </button>
      </div>
    {/if}
  {/if}
  <div class="list" bind:this={list}>
    {#each app.layers.toReversed() as l (l.id)}
      <div
        class="row"
        data-id={l.id}
        class:active={l.id === app.active}
        class:dragged={drag?.id === l.id}
        role="button"
        tabindex="-1"
        onpointerdown={(e) => grab(e, l)}
        ondblclick={() => (app.renaming = l.id)}
      >
        {#if l.clip}<span class="clipped" title="clipped to the layer below">↳</span>{/if}
        <button class="icon" class:off={!l.visible} title="visible" onclick={() => (l.visible = !l.visible)}>
          <Icon name="eye" size={11} />
        </button>
        <span class="thumb" class:off={!l.visible}>
          {#if l.adjust}<Icon name="adjust" size={11} />{:else if thumbs[l.id]}<img src={thumbs[l.id]} alt="" />{/if}
        </span>
        {#if app.renaming === l.id}
          <input class="name" value={l.name} use:focus onkeydown={(e) => nameKey(e, l)} onblur={(e) => rename(l, e.currentTarget.value)} />
        {:else}
          <span class="name">{l.name}</span>
        {/if}
        <span class="info mono">
          {[l.blend === 'normal' ? '' : l.blend, l.opacity < 1 ? Math.round(l.opacity * 100) : '', l.island === null ? '' : `island ${l.island}`]
            .filter(Boolean)
            .join(' ')}
        </span>
        {#if effects(l).length}<span class="fx mono" title={effects(l).join(', ')}>{effects(l).length} fx</span>{/if}
        {#if l.mask}
          <button
            class="badge mask"
            class:on={masking() && l.id === app.active}
            class:off={l.maskOff}
            title="Paint the mask (Q)"
            onclick={() => {
              const on = masking() && l.id === app.active
              app.active = l.id
              if (!on) l.maskOff = undefined
              app.maskOf = on ? null : l.id
            }}><Icon name="invert" size={11} /></button
          >
        {/if}
        <button class="icon remove" class:armed={armed === l.id} title="delete (Backspace in the canvas)" onclick={() => remove(l.id)}>
          {#if armed === l.id}delete?{:else}<Icon name="x" size={11} />{/if}
        </button>
      </div>
    {:else}
      <div class="empty">cut a piece in the refs, paint, or paste</div>
    {/each}
    {#if drag}<div class="line" style:top="{lineY - 1}px"></div>{/if}
  </div>
  {#if active}<LayerSettings layer={active} />{/if}
  <div class="actions">
    <button class="icon" title="New layer to paint on (⌘⇧N)" onclick={newLayer}><Icon name="layer" /></button>
    <button class="icon" title="Adjustment layer (⌘⇧A)" onclick={addAdjust}><Icon name="adjust" /></button>
    <button class="icon" title="Grunge layer in the primary color" onclick={newGrunge}><Icon name="grunge" /></button>
    <button class="icon" title="Duplicate (⌘J)" disabled={!active} onclick={duplicate}><Icon name="duplicate" /></button>
    <button class="icon" title="Merge down (⌘E)" disabled={!active} onclick={onmerge}><Icon name="merge" /></button>
    <div class="spacer"></div>
    <button class="icon remove-active" class:armed={active && armed === active.id} title="Delete (Backspace in the canvas)" disabled={!active} onclick={() => active && remove(active.id)}>
      {#if active && armed === active.id}<span class="mono">delete?</span>{:else}<Icon name="trash" />{/if}
    </button>
  </div>
</div>

{#if menu}
  <ContextMenu {...menu} onclose={() => (menu = null)} />
{/if}

<style>
  .layers {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0 8px;
  }
  .head {
    height: 30px;
    flex: none;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 2px;
  }
  .kind {
    width: 60px;
    flex: none;
    font: 12px var(--mono);
    color: var(--dim);
  }
  .thumb {
    width: 22px;
    height: 22px;
    flex: none;
    display: grid;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 3px;
    color: var(--dim);
    background: repeating-conic-gradient(var(--checker-a) 0 25%, var(--checker-b) 0 50%) 0 0 / 8px 8px;
    overflow: hidden;
  }
  .thumb img {
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }
  .thumb.off {
    opacity: 0.4;
  }
  .badge {
    display: grid;
    place-items: center;
    padding: 2px;
    border: 0;
    border-radius: 4px;
    background: none;
    color: var(--dim);
  }
  .badge.mask:hover {
    color: var(--strong);
    background: var(--hover);
  }
  .badge.off {
    color: var(--faint);
  }
  .badge.on {
    color: var(--accent);
  }
  .spacer {
    flex: 1;
  }
  select {
    height: 24px;
    padding: 0 6px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--fg);
    font: 12px var(--mono);
    outline: none;
  }
  .clipped {
    margin-right: -2px;
    font: 11px var(--mono);
    color: var(--dim);
  }
  .tab {
    height: 22px;
    padding: 0 6px;
    border: 0;
    border-radius: 5px;
    background: none;
  }
  .tab:hover {
    color: var(--fg);
  }
  .tab.on {
    background: var(--active);
    color: var(--strong);
  }
  .tab.absent {
    color: var(--faint);
  }
  .tab.absent:hover {
    color: var(--dim);
  }
  .channel-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 6px 6px;
  }
  .onion-opacity {
    flex: 1;
    --value-width: 30px;
  }
  .head.focus {
    color: var(--fg);
  }
  .list {
    position: relative;
    /* Five rows stay, however long the settings get. */
    flex: 1 0 146px;
    overflow-y: auto;
    padding-bottom: 6px;
  }
  .row:focus {
    outline: none;
  }
  .actions {
    height: 34px;
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 2px;
    border-top: 1px solid var(--line);
  }
  .actions .icon {
    padding: 3px;
    border-radius: 5px;
  }
  .actions .icon:hover:not(:disabled) {
    color: var(--strong);
    background: var(--hover);
  }
  .actions .icon:disabled {
    color: var(--faint);
  }
  .remove-active.armed {
    color: var(--error);
    font: 11px var(--mono);
  }
  .line {
    position: absolute;
    left: 6px;
    right: 6px;
    height: 2px;
    border-radius: 1px;
    background: var(--accent);
    pointer-events: none;
  }
  .row.dragged {
    opacity: 0.5;
  }
  .row {
    height: 28px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 6px;
    border-radius: 6px;
  }
  .row:hover {
    background: var(--hover);
  }
  .row.active {
    background: var(--active);
    color: var(--strong);
  }
  .name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  input.name {
    height: 22px;
    margin: 0 -4px;
    padding: 0 4px;
    border: 1px solid var(--dim);
    border-radius: 5px;
    background: var(--bg);
    color: var(--strong);
    font: inherit;
    outline: none;
  }
  .info,
  .fx {
    flex: none;
    font: 11px var(--mono);
    color: var(--dim);
  }
  /* Gives way before the name does. */
  .info {
    flex: 0 1000 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .icon {
    border: 0;
    padding: 2px;
    background: none;
    color: var(--dim);
  }
  .icon.off {
    color: var(--faint);
  }
  .remove {
    visibility: hidden;
    font: 11px var(--mono);
  }
  .row:hover .remove,
  .remove.armed {
    visibility: visible;
  }
  .remove.armed {
    color: var(--error);
  }
  .empty {
    padding: 6px;
    color: var(--dim);
  }
</style>
