# Optional artwork prompts — 004 Wolf, Sheep, and Carrot

Shared art direction: friendly original illustrated wooden river scene, flat hand-painted shapes, warm greens and muted blues, soft daylight, clean silhouettes. All objects designed for touch-scale legibility, not based on commercial game art. Gameplay renders fully with original inline SVG characters and CSS riverbanks without requiring any raster files.

## wolf.png
- Asset ID: `004-wolf`
- Target path: `assets/images/004-river-crossing/wolf.png`
- Function: Optional character token illustration for the Wolf
- Priority: Medium (optional backlog)
- Dimensions: `512x512` (1:1), RGBA transparent PNG, size budget `<= 120 KB`
- Composition: Centered full-body side view facing right, 12% empty safe margin on all sides.
- Standalone English prompt:
  "Create an original single friendly gray wolf, full body, side view facing right, warm muted gray with forest-green accent, clean flat hand-painted shapes, soft daylight, centered with 12 percent empty padding, crisp chunky silhouette readable at 64 pixels, transparent background, no text, no scenery, no additional animals, no border, no logo or watermark."
- Negative constraints: No copied commercial art, no text, no scenery, no additional animals, no border, no logo or watermark.
- Fallback rendering: Labeled original inline SVG wolf token in `games/004-river-crossing/game.js`.
- Acceptance criteria: Clean transparent alpha edges, readable at 64px, matches scale and palette of sheep/carrot/farmer.
- Status: `pending`

## sheep.png
- Asset ID: `004-sheep`
- Target path: `assets/images/004-river-crossing/sheep.png`
- Function: Optional character token illustration for the Sheep
- Priority: Medium (optional backlog)
- Dimensions: `512x512` (1:1), RGBA transparent PNG, size budget `<= 120 KB`
- Composition: Centered full-body side view facing right, 12% empty safe margin.
- Standalone English prompt:
  "Create an original single friendly cream-colored sheep, full body, side view facing right, clean flat hand-painted shapes, soft daylight, muted cream and warm gray, centered with 12 percent empty padding, crisp chunky silhouette readable at 64 pixels, transparent background, no text, no scenery, no additional animals, no border, no logo or watermark."
- Negative constraints: No copied commercial art, no text, no scenery, no additional animals, no border, no logo or watermark.
- Fallback rendering: Labeled original inline SVG sheep token.
- Acceptance criteria: Clean transparent alpha edges, readable at 64px, consistent proportions with wolf.
- Status: `pending`

## carrot.png
- Asset ID: `004-carrot`
- Target path: `assets/images/004-river-crossing/carrot.png`
- Function: Optional token illustration for the Carrot
- Priority: Medium (optional backlog)
- Dimensions: `512x512` (1:1), RGBA transparent PNG, size budget `<= 90 KB`
- Composition: Centered diagonal side view, 12% empty safe margin.
- Standalone English prompt:
  "Create an original single orange carrot with a short green leafy top, simple diagonal side view, clean flat hand-painted shapes, soft daylight, muted orange and forest green, centered with 12 percent empty padding, crisp silhouette readable at 64 pixels, transparent background, no text, no scenery, no other objects, no border, no logo or watermark."
- Negative constraints: No text, no scenery, no other objects, no logo or watermark.
- Fallback rendering: Labeled original inline SVG carrot token.
- Acceptance criteria: Clean transparent alpha edges, crisp silhouette at 64px.
- Status: `pending`

## farmer.png
- Asset ID: `004-farmer`
- Target path: `assets/images/004-river-crossing/farmer.png`
- Function: Optional character token illustration for the Farmer
- Priority: Medium (optional backlog)
- Dimensions: `512x512` (1:1), RGBA transparent PNG, size budget `<= 120 KB`
- Composition: Centered friendly farmer with straw sun hat holding a wooden oar, facing right, 12% empty safe margin.
- Standalone English prompt:
  "Create an original single friendly farmer wearing a warm straw hat and teal tunic holding a small wooden oar, full body, side view facing right, clean flat hand-painted shapes, soft daylight, muted earth tones and forest green accents, centered with 12 percent empty padding, crisp chunky silhouette readable at 64 pixels, transparent background, no text, no scenery, no animals, no border, no logo or watermark."
- Negative constraints: No text, no scenery, no animals, no logo or watermark.
- Fallback rendering: Labeled original inline SVG farmer token.
- Acceptance criteria: Clean transparent alpha edges, readable at 64px, cohesive palette with animal tokens.
- Status: `pending`

## boat.png
- Asset ID: `004-boat`
- Target path: `assets/images/004-river-crossing/boat.png`
- Function: Optional wooden rowboat illustration
- Priority: Medium (optional backlog)
- Dimensions: `768x384` (2:1), RGBA transparent PNG, size budget `<= 120 KB`
- Composition: Side view empty wooden rowboat with two visual seats, 12% safe margin.
- Standalone English prompt:
  "Create an original small empty wooden rowboat, side view with room for a farmer plus one item, warm brown clean flat hand-painted shapes, soft daylight, centered with 12 percent empty padding, crisp silhouette readable at small scale, transparent background, no people, no animals, no cargo, no text, no logo or watermark."
- Negative constraints: No people, no animals, no cargo, no text, no logo or watermark.
- Fallback rendering: CSS/SVG wooden boat hull with two labeled slots.
- Acceptance criteria: Clean transparent alpha edges, aligns under two token slots.
- Status: `pending`

## river.webp
- Asset ID: `004-river`
- Target path: `assets/images/004-river-crossing/river.webp`
- Function: Optional decorative river and banks backdrop
- Priority: Low (optional backlog)
- Dimensions: `1280x720` (16:9), opaque WebP, size budget `<= 100 KB`
- Composition: Wide horizontal river separating open grassy left and right banks with low clutter so UI tokens stay high-contrast.
- Standalone English prompt:
  "Create an original calm river landscape for a wide horizontal thinking puzzle background, bird's-eye slightly angled view, distinct grassy left and right banks with open unobstructed spaces for pieces, broad muted blue river in the center, soft daylight, warm forest-green flat hand-painted shapes, low visual clutter, no boat, no characters, no text, no game interface, no logo or watermark."
- Negative constraints: No boat, no characters, no text, no game interface, no logo or watermark.
- Fallback rendering: CSS grassy banks and calm blue river gradient.
- Acceptance criteria: Low contrast clutter under token cards, smooth compression.
- Status: `pending`

## card.webp
- Asset ID: `004-card`
- Target path: `assets/images/004-river-crossing/card.webp`
- Function: Optional homepage catalog card cover illustration
- Priority: Low (optional backlog)
- Dimensions: `640x360` (16:9), opaque WebP, size budget `<= 60 KB`
- Composition: Scenic river crossing vignette showing a small wooden boat on a calm blue river between grassy banks with a friendly wolf, sheep, and carrot visible as chunky flat-painted wooden figures.
- Standalone English prompt:
  "Create an original warm editorial tabletop puzzle illustration for a 16:9 game card showing a calm muted blue river between two sunlit grassy banks with a small wooden rowboat and chunky flat hand-painted wooden figurines of a friendly gray wolf, cream sheep, and orange carrot, soft daylight, clean uncluttered composition, 10 percent safe margin, legible at thumbnail size, no text, no logos, no watermark, no border."
- Negative constraints: No text, no logos, no watermark, no commercial branding.
- Fallback rendering: Shared geometric SVG badge in `shared/js/catalog.js`.
- Acceptance criteria: Legible at 260px card width, original verified artwork.
- Status: `pending`
