# BAI design notes

The guide keeps navigation, the heading and the footer in place. Only the five topics change order. The reader holds that order steady until it closes, so Previous and Next follow the list the reader opened. The simulator uses the same typography, accent color and theme preference.

DM Sans and Newsreader Italic are served locally. The corresponding SIL Open Font Licenses are in [web/fonts](web/fonts).

## Illustration

The [layered interface illustration](web/layers.webp) was generated with the built-in imagegen tool on a transparent background. The project serves it as a 1536 × 1024 WebP with transparency. The icon in the header and the topic icons are SVGs.

### Generation prompt

```text
Use case: stylized-concept. A single premium editorial 3D illustration for an adaptive interface design handbook. Isolated cutout with real transparent background, horizontal composition 3:2.
Subject: a beautiful levitating exploded stack of three wide, thin precision-machined website wireframe panels like translucent acrylic model parts. Isometric three-quarter view from above, the long left edge slopes down to the right. The panels hover parallel, separated vertically by equal generous gaps and subtly offset. The top panel is warm white porcelain, with a small solid charcoal circle, a raised thin charcoal dash, a pair of light grey inset horizontal content bars, and one tiny orange rectangular control. The middle panel is luminous, transparent vivid vermilion-orange cast acrylic with beautiful polished orange glowing beveled edges. It slides visibly to the right. The bottom panel is clear, softly frosted glass with small grey modular tiles. Distinct thin industrial designer chamfers, soft realistic self-shadows on the layers, controlled studio highlights and refraction. A small sculptural jet-black glossy arrow cursor, the shape of a standard mouse pointer, floats just off the right edge of the top panel, pointed at the orange control.
Visual taste: Swiss graphic design meets a tactile Dieter Rams industrial design object, premium restrained materials, art-directed product render, neutral white and cool grey accented by intense orange and charcoal, high contrast. Object centered, fills the image with narrow breathing room on all sides, all parts fully visible. Soft studio light from top left. No floor plane. No backdrop. No text or numerals, no logos, no letters, no illegible text lines, no explanatory callouts, no extra objects, no gradients in background, no blue or purple. This is one isolated piece of art, no webpage or surrounding UI.
```
