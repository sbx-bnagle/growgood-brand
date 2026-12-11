---
id: formats.flyer
title: Flyers
owner: leah-fagan
maintainer: brad-nagle
status: draft
version: 0.1.0
last_reviewed: 2026-12-11
lane: fixed
applies_to: [flyer]
rule_prefix: FLY
depends_on: [verbal.mechanics, verbal.names-and-dates, verbal.voice, claims, visual.logo, visual.spots-and-icons]
decisions: [D-006, D-007, D-063, D-064, D-065]
---

# Flyers

Two flyers, both printed black on pastel office paper: the full flyer (Letter) and the 4-up flyer (quarter Letter, four to a Letter sheet). The template sets the grid, type and spacing. You fill in a spec: the text with its line breaks, the spot, and where the logo goes. The template draws it and reports anything that does not fit.

## What the template fixes

You never set these. They are listed so you know what the spec feeds.

- Black only, no grays (D-065). The page color is the paper.
- Alegreya Sans. Title 30pt bold on 27pt leading. Everything else 8pt on 9pt leading: the What line bold, the rest regular. All baselines sit on a 3pt grid.
- Full flyer: 0.25in margin, four equal columns with 0.25in gutters. A 2pt rule across the page, its top 156pt (about 2.2in) above the bottom edge. The text hangs from it.
- 4-up flyer: 0.25in margin, two equal columns with 0.25in gutters. The text sits at the bottom of the card and the rule rides above the title, so shorter text moves down and the space between blocks stays the same.
- A 0.4pt hairline above the note, when it follows the details.
- The plain primary logo (`A-0032`, no spot inside) and one spot, both from their SVG files. Nothing else is an image on a flyer.

## Rules

**FLY-001.** Fill the spec from the request only. A missing field stays empty: `[]` or `""`. Never write a field to fill space.
*Why:* the template closes up around missing fields (see ‘Missing fields’); invented text breaks CLAIM-002.
*Check:* the brand judge.

**FLY-002.** `title`: the event’s name, in as few lines as fit, at most 3. Try one line first; break only when the render reports the line too wide (about 20 characters fit). When it breaks, break where the phrase breaks (‘Soil & compost / workshop / for everyone’), never inside a name or between a number and its word, and of the breaks that fit, choose the one with the closest line lengths. An ampersand may replace ‘and’ in a title, to keep a line short.
*Check:* the template reports a line wider than the title column.

**FLY-003.** `what`: one plain phrase, the what of VOICE-010, no period. Full flyer: two lines of about 40 characters, broken at a phrase. 4-up: one line, up to about 80 characters; break into two only when it is longer.
*Check:* the template reports a line wider than its column.

**FLY-004.** `when`: the weekday and date with the day zero-padded (‘Thursday, April 29’, ‘Saturday, May 05’), and the time as NAMES-004 (‘6:00–7:30pm’). Hours are not padded. At most 3 lines.
- One date: the date on line 1, the time on line 2.
- Two or more times on one date: the date on line 1, then the times together on line 2, joined by ‘and’: ‘9:00–11:00am and 1:00–3:00pm’.
- Two or more dates: one line each, the date and its time together: ‘Saturday, May 01, 9:00–11:00am’.
*Check:* the brand judge.

**FLY-005.** `where`: up to three lines, no commas at the ends. The place as people say it; then, if the request gives one, which part of it, lowercase (‘community room’, ‘meeting at the corner of Larkin and Oak’); then the street address and city with no periods in abbreviations (‘450 N Maple Ave, Chicago’).
*Check:* the brand judge.

**FLY-006.** `cost`: one line. A free event is ‘Free event’; add a condition after a semicolon: ‘Free event; registration required’. A price comes from the request with its figures unchanged; the house mechanics still apply, so a range takes an en dash: ‘Plants $5–$15; cash only’.
*Check:* the brand judge.

**FLY-007.** `description` (full flyer only; the 4-up has none) and `note`: the request’s sentences, edited only for house mechanics. No line breaks; the template wraps them. The note is the practical line: parking, what to bring, access.
*Check:* the template reports text that runs past the bottom margin. Shorten nothing yourself: if it overflows, stop and ask the requester which sentence to drop (LADDER-004).

**FLY-008.** `spot`: suggest the spot that fits the event, using the table below; the requester may name another, and their choice wins. Name up to two alternates.
*Check:* reviewer.

**FLY-009.** `logo.corner`: `tl`, `tr`, `bl` or `br`, the corner of the image area the logo sits in. The template puts the spot in the space that is left and keeps the two apart. Vary the corner across a set of flyers. `logo.size` in points: full flyer 96–126, 4-up 42–60. A 4-up sheet may show variations: give `cards`, 1–4 entries of `spot` and `logo`, and the four cards use them in order. The text is the same on every card.
*Check:* the template reports a size out of range.

**FLY-010.** 4-up only: `spot.overlap`, 0–12pt, how far the spot may come down over the rule. The template knocks the rule out around it. Use 0 for spots with a flat base (watercan, glove cuff) and up to 12 for one that should look as if it stands in front of the rule.
*Check:* the template reports a value out of range.

**FLY-011.** Check your spec: run `node tools/flyer/render.mjs <spec.json> --out <dir>` and fix every error it reports, then run it again. Warnings are advice. Do not change a fact to clear an error.
*Check:* the render report.

**FLY-012.** Stop and ask (LADDER-004), returning `{"ask": "…"}` instead of a spec, when: the name will not fit in 3 title lines without changing it; the What line will not fit its lines without dropping words; the description or note runs past the bottom margin; the request’s weekday and date disagree; or a fact the event needs is unclear. If the request gives a date without a weekday or year, the year is the next time that date comes after today; work the weekday out from it.
*Why:* each of these needs the requester’s decision, not a smaller font or a shorter sentence.
*Check:* the brand judge.

## Missing fields

The template handles these; nothing changes in the spec except the empty field.

- No `what`: the title stands alone.
- No `description` (full flyer): `what` and the details move to column 3; the note moves to the top of column 4 without its hairline.
- No `what` and no `description`: the details move to column 3, the note to column 4.
- A missing detail (`when`, `where` or `cost`): its block is dropped and the blocks below close up.
- No `note`: no hairline.
- 4-up: everything above a missing field moves down, rule included.

## Spots

| Spot | Fits |
|---|---|
| aster | fall; native plants, pollinators, flowers |
| bird | spring; wildlife, birds, habitat |
| fern | spring; shade gardens, woodland |
| glove | any season; volunteering, community planting, tools |
| oak | fall; trees, leaves, woodland |
| pruner | winter or fall; pruning, care |
| rabbit | spring; wildlife, small spaces |
| watercan | summer; watering, rain, new plantings |
| worm | any season; soil, compost |

## The spec

Return only this JSON. Units are points (72 per inch).

```json
{
  "format": "full",
  "title": ["Soil & compost", "workshop", "for everyone"],
  "what": ["An evening workshop on reading your soil", "and starting a compost pile"],
  "description": "Most garden problems start below the surface, …",
  "when": ["Thursday, April 29", "6:00–7:30pm"],
  "where": ["The Maple branch library", "community room", "450 N Maple Ave, Chicago"],
  "cost": "Free event; registration required",
  "note": "The room holds 30 people, so register ahead. …",
  "spot": { "name": "worm", "alternates": ["glove"], "overlap": 0 },
  "logo": { "corner": "tl", "size": 108 }
}
```

`format` is `full` or `4up`. For `4up`, leave `description` empty, and add `cards` for variations:

```json
"cards": [
  { "spot": { "name": "worm", "overlap": 8 }, "logo": { "corner": "tr", "size": 48 } },
  { "spot": { "name": "aster", "overlap": 0 }, "logo": { "corner": "tl", "size": 48 } }
]
```
