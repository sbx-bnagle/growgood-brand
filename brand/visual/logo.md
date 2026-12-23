---
id: visual.logo
title: Logo
owner: leah-fagan
maintainer: brad-nagle
status: draft
version: 0.3.0
last_reviewed: 2026-12-22
lane: fixed
applies_to: [web, flyer, postcard, social]
rule_prefix: LOGO
depends_on: [asset-library, system.components]
decisions: [D-025, D-037, D-053, D-062, D-063, D-078, D-082]
---

# Logo

The Grow Good wordmark, and which version goes where. The current mark is provisional: a refined logo is a later branding project (D-025). The file in use is a placeholder.

## Rules

**LOGO-001.** Place the mark only with the wordmark include, `gg/wordmark.html`. Never place a logo file directly.
*Why:* the include finds the approved logo row by variant, so a new mark reaches every format by changing the register, not the templates (D-037).
*Check:* `components:check`; reviewer.

**LOGO-002.** Use the `primary` variant everywhere until another variant is approved and listed here. `hor-1`, the one-line mark, is for the playbook masthead, followed by ‘| playbook’; under 640px the masthead uses `tri` instead (D-073). `hor-1` is also the logo on social images: 960px wide above the rule and title on a post (D-082), and 416px wide, about 150px on a phone, above the title on a story (D-078). When the `primary` mark is the picture, `hor-1` is left out.
*Why:* at a small size the primary mark’s curved letters can’t be read, and the one-line mark’s can. More variants are expected for different contexts, each added as a register row, a component variant and a rule here.
*Check:* `components:check` rejects a variant the contract does not list.

**LOGO-003.** The mark is one color, set by its context: the color theme’s logo role, the ink of a social image’s color pair (D-082), or the shared ink `#231f20` in black and white. Nobody picks it by hand. Never redraw, stretch, outline or add effects to the mark, and never set the name in type as a substitute, except as the include’s own text fallback.
*Why:* a theme sets the logo color so it holds against the surface (D-062, D-063); a color picked on the spot, or a version made on the spot, multiplies.
*Check:* reviewer.

**LOGO-004.** Partner and sponsor logos come from the register’s `partner-logo` rows, at the size the partner asks for, and never larger than the Grow Good mark.
*Why:* partners are credited, and the piece stays Grow Good’s.
*Check:* reviewer.

**LOGO-005.** A logo with a spot never appears beside the same spot, as the illustration or as an image mask. Beside a different spot, a spot mask or a collage with a spot, prefer the plain logo: suggestions weigh against the pairing, but it is allowed (D-063).
*Why:* the same spot twice reads as a mistake; two different spots compete, but sometimes work.
*Check:* the request drafter’s suggestions; reviewer.

## Open lane

Clear space and minimum sizes are set with the final mark. Until then, keep the wordmark at the size its include and the templates give it.
