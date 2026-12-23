<script lang="ts">
  import Icon from './Icon.svelte'
  import Slider from './Slider.svelte'
  import ContextMenu, { type Item } from './ContextMenu.svelte'
  import { app, blends, masking, neutral, type Adjust, type Layer } from './state.svelte'
  import { invertMask, toggleMaskMode } from './layerOps'
  import { addFx, allowed, fxKinds, isOff, removeFx, toggleFx, type Fx } from './layerFx'
  import { generated, grunge, loadNames, scaleFor, type Mask } from './grunge.svelte'
  import { OpenGrungeFolder } from '../../wailsjs/go/main/App'

  let { layer }: { layer: Layer } = $props()

  // Slider ranges and the scale each value reads in.
  const controls: [keyof Adjust, string, number, number, number, number, number][] = [
    ['hue', 'hue', -180, 180, 1, 1, 0],
    ['saturation', 'sat', -1, 1, 0.01, 100, 0],
    ['brightness', 'bright', -1, 1, 0.01, 100, 0],
    ['black', 'black', 0, 1, 1 / 255, 255, 0],
    ['gamma', 'gamma', 0.1, 3, 0.01, 1, 2],
    ['white', 'white', 0, 1, 1 / 255, 255, 0],
  ]

  const hints: Record<Fx, string> = {
    repeat: 'The piece repeats over the texture',
    blur: 'Gaussian blur, before the masks',
    grunge: 'The layer shows only where the grunge does',
    mask: 'Painted: the layer shows only where the mask does (Q)',
    outline: 'An outline around what shows',
    shadow: 'A hard shadow behind what shows',
  }

  // One effect is open at a time; another layer opens the same one.
  let open = $state<Fx | null>(null)
  let menu = $state<{ x: number; y: number; items: Item[] } | null>(null)

  const present = $derived(fxKinds.filter((k) => layer[k]))
  const missing = $derived(fxKinds.filter((k) => !layer[k] && allowed(layer, k)))

  function summary(k: Fx): string {
    const { repeat, blur, grunge, outline, shadow } = layer
    if (k === 'repeat' && repeat) return `${repeat.x}, ${repeat.y}`
    if (k === 'blur' && blur) return blur.x === blur.y ? `${blur.x}` : `${blur.x} × ${blur.y}`
    if (k === 'grunge' && grunge) return mapName(grunge.map)
    if (k === 'outline' && outline) return `${outline.width}`
    if (k === 'shadow' && shadow) return `${shadow.x}, ${shadow.y}`
    return k === 'mask' && masking() ? 'painting' : ''
  }

  const mapName = (map: string) => map.replace('_', ' ')

  // Above the button, which sits near the bottom of the window.
  function addMenu(e: MouseEvent) {
    const at = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const items = missing.map((k) => ({
      label: k,
      key: k === 'mask' ? 'Q' : undefined,
      action: () => {
        addFx(layer, k)
        open = k
      },
    }))
    menu = { x: at.left, y: at.top - items.length * 26 - 14, items }
  }

  // The folder entry shows the grunge folder; the list then shows the map again.
  function chooseMap(g: Mask, select: HTMLSelectElement) {
    const map = select.value
    if (map !== ':folder') return void Object.assign(g, { map, scale: scaleFor(map) })
    select.value = g.map
    OpenGrungeFolder()
  }

  function blurTo(b: NonNullable<Layer['blur']>, axis: 'x' | 'y', v: number) {
    b[axis] = v
    if (b.linked) b[axis === 'x' ? 'y' : 'x'] = v
  }
</script>

<div class="settings">
  <div class="line top">
    <select class="mono" title="Blend mode (⇧+ ⇧−)" bind:value={layer.blend}>
      {#each blends as b}<option value={b}>{b}</option>{/each}
    </select>
    <Slider compact bind:value={layer.opacity} min={0} max={1} step={0.01} scale={100} title="Opacity in percent (1–9, 0): drag sideways, or click to type" />
    <div class="spacer"></div>
    <button class="check" class:on={layer.clip} title="Clip to the layer below (⌘⌥G)" onclick={() => (layer.clip = !layer.clip)}>
      <span class="box"></span>clip
    </button>
  </div>

  <div class="body">
    {#if layer.adjust}
      {@const adjust = layer.adjust}
      <div class="sliders adjust">
        {#each controls as [key, label, min, max, step, scale, decimals]}
          <Slider bind:value={adjust[key]} {label} {min} {max} {step} {scale} {decimals} reset={neutral[key]} title="double-click resets" />
        {/each}
      </div>
    {/if}
    {#if layer.color}
      <div class="line">
        <label class="swatch" title="The layer's color" style:background={layer.color}>
          <input type="color" bind:value={layer.color} />
        </label>
        <span class="mono">{layer.color}</span>
        <div class="spacer"></div>
        <button class="text-button" title="Take the primary color" onclick={() => (layer.color = app.colors[0])}>primary</button>
      </div>
    {/if}

    {#each present as k (k)}
      <div class="fx" class:open={open === k} class:off={isOff(layer, k)}>
        <button class="icon" title={isOff(layer, k) ? 'Switch on' : 'Switch off, keeping its settings'} onclick={() => toggleFx(layer, k)}><Icon name="eye" size={11} /></button>
        <button class="fold mono" title={hints[k]} onclick={() => (open = open === k ? null : k)}>
          <span>{k}</span>
          <span class="summary">{summary(k)}</span>
        </button>
        <button class="icon remove" title="Remove" onclick={() => removeFx(layer, k)}><Icon name="x" size={11} /></button>
      </div>
      {#if open === k}
        <div class="sliders">
          {#if k === 'repeat' && layer.repeat}
            {@const r = layer.repeat}
            <Slider bind:value={r.x} label="gap x" min={0} max={64} step={1} title="Texels between the copies, across" />
            <Slider bind:value={r.y} label="gap y" min={0} max={64} step={1} title="Texels between the copies, down" />
            <Slider bind:value={r.shiftX} label="shift x" min={0} max={1} step={0.05} scale={100} title="Every other row moves across: 50 for bricks" />
            <Slider bind:value={r.shiftY} label="shift y" min={0} max={1} step={0.05} scale={100} title="Every other column moves down: 50 for a half-drop wallpaper" />
          {:else if k === 'blur' && layer.blur}
            {@const b = layer.blur}
            <Slider bind:value={() => b.x, (v) => blurTo(b, 'x', v)} label="across" min={0} max={32} step={0.5} decimals={1} title="Standard deviation in texels" />
            <Slider bind:value={() => b.y, (v) => blurTo(b, 'y', v)} label="down" min={0} max={32} step={0.5} decimals={1} title="Standard deviation in texels" />
            <button class="check" class:on={b.linked} title="Across and down together" onclick={() => (b.linked = !b.linked)}><span class="box"></span>linked</button>
          {:else if k === 'grunge' && layer.grunge}
            {@const g = layer.grunge}
            <div class="line">
              <select class="mono map" title="Grunge map" value={g.map} onfocus={loadNames} onchange={(e) => chooseMap(g, e.currentTarget)}>
                {#each [...generated, ...grunge.names] as name}<option value={name}>{mapName(name)}</option>{/each}
                {#if !generated.includes(g.map) && !grunge.names.includes(g.map)}<option value={g.map}>{mapName(g.map)} (missing)</option>{/if}
                <option disabled>──</option>
                <option value=":folder">maps folder…</option>
              </select>
              <button class="check" class:on={g.invert} title="Show where the grunge hides" onclick={() => (g.invert = !g.invert)}><span class="box"></span>invert</button>
            </div>
            <Slider bind:value={g.level} label="level" min={-1} max={1} step={0.01} scale={100} reset={0} title="How much shows; double-click resets" />
            <Slider bind:value={g.contrast} label="contrast" min={0} max={1} step={0.01} scale={100} title="Soft to hard edges" />
            <Slider bind:value={g.scale} label={g.map === 'noise' ? 'block' : 'scale'} min={1} max={16} step={1} title={g.map === 'noise' ? 'Block size in texels' : 'Repeats across the texture'} />
            <Slider bind:value={g.stretch} label="stretch" min={-8} max={8} step={1} reset={1} title="Pulls the map down (up to 8) or across (down to -8); double-click resets" />
            <Slider bind:value={g.seed} label="seed" min={1} max={99} step={1} title="Another variant" />
          {:else if k === 'mask' && layer.mask}
            <div class="line">
              <button class="check" class:on={masking()} title="Paint the mask: brush shows, eraser hides (Q)" onclick={toggleMaskMode}><span class="box"></span>paint</button>
              <div class="spacer"></div>
              <button class="text-button" title="Swap shown and hidden" onclick={() => invertMask(layer)}>invert</button>
            </div>
          {:else if k === 'outline' && layer.outline}
            {@const o = layer.outline}
            <div class="line">
              <label class="swatch" title="Outline color" style:background={o.color}><input type="color" bind:value={o.color} /></label>
              <span class="mono">{o.color}</span>
            </div>
            <Slider bind:value={o.width} label="width" min={1} max={8} step={1} title="Width in texels" />
          {:else if k === 'shadow' && layer.shadow}
            {@const s = layer.shadow}
            <div class="line">
              <label class="swatch" title="Shadow color; a light one up and left makes an edge highlight" style:background={s.color}><input type="color" bind:value={s.color} /></label>
              <span class="mono">{s.color}</span>
            </div>
            <Slider bind:value={s.x} label="across" min={-16} max={16} step={1} title="Offset in texels, right is positive" />
            <Slider bind:value={s.y} label="down" min={-16} max={16} step={1} title="Offset in texels, down is positive" />
            <Slider bind:value={s.opacity} label="opacity" min={0} max={1} step={0.01} scale={100} />
          {/if}
        </div>
      {/if}
    {/each}
  </div>

  {#if missing.length}
    <div class="line add"><button class="text-button" title="Add an effect to the layer" onclick={addMenu}>+ effect</button></div>
  {/if}
</div>

{#if menu}
  <ContextMenu {...menu} onclose={() => (menu = null)} />
{/if}

<style>
  .settings {
    flex: 0 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
  }
  .body {
    min-height: 0;
    overflow-y: auto;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    font: 12px var(--mono);
  }
  .top,
  .add,
  .body > .line {
    flex: none;
    padding: 0 6px;
  }
  .top {
    height: 38px;
  }
  .add {
    height: 34px;
  }
  .spacer {
    flex: 1;
  }
  .fx {
    height: 26px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 6px;
    border-radius: 6px;
    color: var(--fg);
  }
  .fx:hover {
    background: var(--hover);
  }
  .fx.open {
    color: var(--strong);
  }
  .fx.off,
  .fx.off .icon {
    color: var(--faint);
  }
  .fold {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0;
    border: 0;
    background: none;
    font: 12px var(--mono);
    text-align: left;
  }
  .summary {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--dim);
  }
  .fx.off .summary {
    color: var(--faint);
  }
  .sliders {
    --label-width: 60px;
    display: grid;
    gap: 2px;
    padding: 2px 6px 8px 23px;
  }
  .sliders.adjust {
    padding-left: 6px;
  }
  .icon {
    border: 0;
    padding: 2px;
    background: none;
    color: var(--dim);
  }
  .icon:hover {
    color: var(--strong);
  }
  .remove {
    visibility: hidden;
  }
  .fx:hover .remove {
    visibility: visible;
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
  .map {
    flex: 1;
    min-width: 0;
  }
  .swatch {
    position: relative;
    width: 22px;
    height: 22px;
    border: 1px solid var(--faint);
    border-radius: 4px;
    overflow: hidden;
  }
  .swatch input {
    position: absolute;
    inset: 0;
    opacity: 0;
  }
</style>
