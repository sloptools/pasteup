# Tools

The tools run down the strip right of the canvas; their settings (tip, size, opacity) are in the options bar under the header. A small arrow in a button's corner means variants: hold the button or right-click it.

| Key | Effect |
|---|---|
| V | move: drag or arrows (⇧ 8 texels) |
| T | transform: handles scale, inside moves; with a selection, lifts it first |
| W | island: click an island to clip the active layer to it |
| F | move, transform, island: the active piece covers the island under the cursor, aspect kept, and is clipped to it |
| B, ⇧B | brush, next tip (round, square) |
| E, ⇧E | eraser, next tip |
| S, ⇧S | clone, next tip |
| ⌥ click | clone: the spot to clone from, in the canvas or in a photo |
| D, ⇧D | shade, next tip: lightens the layer's own colors, the right button darkens |
| G, ⇧G | fill, next kind (bucket, gradient) |
| G | bucket: like texels touching the clicked one, or all alike (contiguous off); tolerance 0–255 |
| drag | gradient: set one up, primary to secondary (right button: the other way), linear or radial around the start |
| drag an end, the line | gradient: change length and direction, move it; it snaps level, plumb and diagonal near them (⌥ while dragging: free, ⇧: 45° steps) |
| Enter, Esc | gradient: apply, discard; another tool or layer applies it too |
| ⇧T | tile mode: off, x, y, xy |
| O | tile mode: shift the view by half a texture, to bring a seam to the middle |
| U, ⇧U | shape, next kind (rect, rect filled, ellipse, ellipse filled, line) |
| Y | text: click to type a new text layer, or into the one there; ⏎ ends, ⇧⏎ a new line |
| L | line: drag from end to end, as wide as the outline; ⇧ keeps it level, plumb or diagonal |
| ⇧ drag, ⌥ drag | shape: square or circle, from the center |
| [, ] | brush or eraser size, shape outline width, in texels |
| hard | brush, eraser: 100 is hard and texel exact, lower fades the tip toward its edge; a stroke keeps each texel's strongest dab |
| density | brush, eraser, clone, shade: under 100 only that share of the texels takes paint, each at full strength; hard then thins them toward the edge |
| ⇧W | island clip: brush, eraser, shade, fill and shapes keep to the UV island they start in |
| 1–9, 0 | opacity of brush, eraser, fill or shape: 10–90 %, 100 %; a stroke never builds up past it |
| ⇧ click | brush or eraser: straight line from where the last stroke ended |
| right button | brush, fill, shape: the secondary color |
| ⌥ click, ⌥ right click | brush, eraser, fill: pick into the primary, secondary color |
| X | swap primary and secondary |
| I | pick a color from the canvas once (Esc cancels) |
| ⇧ click | move: select the layer under the cursor |
| [, ] | transform: smaller, bigger, aspect kept |
| R, ⇧R | transform: rotate 90° clockwise, counter-clockwise |
| H, ⇧H | transform: flip horizontally, vertically |
| ⇧ drag a corner | transform: the other aspect mode (keep, free) |
| ⌘⇧N | new empty layer |

The color panel: the picker button picks once from the canvas (Esc cancels). The list above the colors picks what they are: your swatches or a palette. Click sets the primary, right-click the secondary; in the swatches ⌥ click removes, + adds the primary.

Layers always show one pixel per texel, drawn from their source pixels; transforms redraw from the source, so shrinking and growing again stays sharp. The brush is hard and texel exact on the whole image. Painting makes a scaled layer's texels its new source: growing it later is blocky. With no layer, brush, fill and shapes make one. Fill compares the active layer's colors, or all visible layers with all on; clear texels count as alike whatever color they keep. Fill and shapes stay inside a selection like the brush. Each stroke and each transform drag is one undo step.

## Pen tablet

Brush, eraser, clone and shade follow the pen's pressure; a mouse paints at full pressure. **pen size** and **pen opacity** appear in the options bar once a pen has touched the canvas.

| Pen | Effect |
|---|---|
| pressure | size up to the tip size (pen size), opacity up to the set one (pen opacity); with density under 100 it thins the texels instead |
| eraser end | erases with the eraser's settings, in brush and clone too |
| side button as right click | the secondary color |

The tablet's own driver sets the pressure curve and the buttons.

## Transform and sliders

Transform: corners keep the aspect or not (keep, free in the bar), edges stretch one side. Sizes snap to whole texels; the bar takes a typed width and height. Pieces grown past their pixel size show crisp, shrunk ones smooth.

With the tip list open, ↑ and ↓ pick the tip, Enter or Esc close it.

Every slider: click its value to type one, Enter sets it, Esc cancels. Values read as shown (opacity in %, levels in 0–255). In the options bar the values stand alone: drag them sideways to change them.

Island clip needs a model. It counts every texel an island touches, even partly, so paint reaches the seams; the island under the cursor shows faintly. Unlike the island tool, which clips a whole layer for good, it only limits where a stroke lands.

Gradient: a click without a drag sets up nothing; angle and length can also be typed in the bar. Dither makes each texel one color or the other in a 4×4 Bayer pattern; to clear fades the primary out instead. It fills everything the selection and island clip leave.

Clone paints what lies at the source, moved by the same offset for every stroke until a new source is picked; a cross marks the spot under the brush. From the canvas it copies everything visible, from a photo it scales by scale (texels per photo pixel). It takes size, hardness, opacity, selection and island clip like the brush.

Shade moves each texel by step, once per stroke; go over it again for more. With a palette on it lands on the palette's colors, at least one lighter or darker. Clear texels stay clear.

Density scatters the same texels all stroke long; the next stroke picks others, so going over it again fills up.

Text: font, color, size and spacing in texels, vertical (letters stacked, lines become columns from the right), hard (each texel full or empty). They set the active text layer, or the next one. A text layer is a piece like any other: transform it, fit it to an island (F), give it an outline and a shadow; painting on it turns it into pixels for good. Pixel fonts are crisp at multiples of their size: Silkscreen 8, Fusion Pixel 12; picking one sets that size. Heavy fonts like Dela Gothic One need 32 texels and more.

| Font | For |
|---|---|
| Black Ops One, Big Shoulders Stencil | military, stencils |
| Bebas Neue, Anton, Archivo Black | buildings, industry, signs |
| Silkscreen, Fusion Pixel | small text; Fusion Pixel has Chinese and Japanese |
| ZCOOL QingKe HuangYou | Chinese signs, simplified and traditional |
| Dela Gothic One | Japanese signs |

Your own fonts (.ttf, .otf, .woff, .woff2) go into the fonts folder (**fonts folder…** at the end of the font list); installed Chinese and Japanese system fonts (PingFang, Hiragino, YaHei, Yu Gothic) are listed too. A project keeps the drawn text, so it shows without the font; editing it needs the font again. The built-in fonts are under the SIL Open Font License.

Tile mode (in the header) shows the texture's neighbors. Brush, eraser, shapes and fill wrap at the edges, and layers pushed past an edge come back in on the other side, so pieces make seamless textures.
