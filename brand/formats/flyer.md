---
id: formats.flyer
title: Flyers
owner: leah-fagan
maintainer: brad-nagle
status: draft
version: 0.6.0
last_reviewed: 2026-12-21
lane: fixed
applies_to: [flyer]
rule_prefix: FLY
depends_on: [verbal.mechanics, verbal.names-and-dates, verbal.voice, claims, visual.logo, visual.spots-and-icons]
decisions: [D-006, D-007, D-063, D-064, D-065, D-066, D-067, D-068, D-069, D-075]
---

# Flyers

Two flyers, both printed black on pastel office paper: the full flyer (Letter) and the 4-up flyer (quarter Letter, four to a Letter sheet). The template sets the grid, type and spacing. You fill in a spec: the text with its line breaks, the spot and which side it sits on, and any questions for the requester. The template draws it and reports anything that does not fit.

## What the template fixes

You never set these. They are listed so you know what the spec feeds.

- Black only, no grays (D-065). The page color is the paper.
- Alegreya Sans. Title 30pt bold on 27pt leading. Everything else 8pt on 9pt leading: the What line bold, the rest regular. All baselines sit on a 3pt grid.
- Full flyer: 0.25in margin, four equal columns with 0.25in gutters. A 2pt rule across the page, its top 162pt (2.25in) above the bottom edge. The text hangs from it.
- 4-up flyer: 0.25in margin, two equal columns with 0.25in gutters. The text sits at the bottom of the card and the rule rides above the title, so shorter text moves down and the space between blocks stays the same.
- A 0.4pt hairline above the note, when it follows the details. The note starts with ‘Note:’, which the template adds.
- The website line, bold, last on every flyer: ‘For more info: growgoodgardens.com’ (C-019). On the full flyer it goes under the note, or in the note’s place when there is none, with a hairline above it when something is above it. On the 4-up it sits on the card’s last baseline, under a hairline.
- The plain primary logo (`A-0032`, no spot inside) and one spot to a flyer, both from their SVG files. A 4-up sheet may hold up to four spots, one to a card. Nothing else is an image on a flyer.
- The spot’s size and the logo’s place and size. The spot sits to one side, never centered, and is as large as it can be while the open space left holds the logo with room around it. Where the spot pinches the open space, the pinch divides it into separate areas; the logo goes in the middle of the widest part of the largest area, off the page’s center line. On the 4-up the spot stands on the rule, and the rule is cut through its full height wherever the spot comes near it. The four cards of a sheet vary in size and in the logo’s place (FLY-014).

## Rules

**FLY-001.** Fill the spec from the request only. A missing field stays empty: `[]` or `""`. Never write a field to fill space. Never write the website line; the template prints ‘growgoodgardens.com’ on every flyer, so leave that bare address out. A web address the request gives for a page of its own (signing up, reserving, a list) stays, in the note, without ‘https://’: ‘Sign up at growgoodgardens.com/events.’
*Why:* the template closes up around missing fields (see ‘Missing fields’); invented text breaks CLAIM-002.
*Check:* the brand judge.

**FLY-002.** `title`: the event’s name, at most 50 characters, in as few lines as fit, at most 3. Try one line first; break only when the render reports the line too wide (about 20 characters fit). When it breaks, break where the phrase breaks (‘Soil & compost / workshop / for everyone’), never inside a name or between a number and its word, and of the breaks that fit, choose the one with the closest line lengths. An ampersand may replace ‘and’ in a title, to keep a line short. If the name runs over 50 characters, the title is its main phrase and the rest becomes the What line, as a subtitle; add a question (FLY-013).
*Check:* the template reports a title over 50 characters or a line wider than the title column.

**FLY-003.** `what`: one plain phrase, the what of VOICE-010, no period. Full flyer: at most 70 characters, two lines of about 40, broken at a phrase. 4-up: at most 80 characters on one line. If the request’s phrase is longer, shorten it to its point and add a question with the request’s wording (FLY-013).
*Check:* the template reports a phrase over the limit or a line wider than its column.

**FLY-004.** `when`: the weekday and date with the day zero-padded (‘Thursday, April 29’, ‘Saturday, May 05’), and the time as NAMES-004 (‘6:00–7:30pm’). Hours are not padded. At most 3 lines.
- One date: the date on line 1, the time on line 2.
- Two or more times on one date: the date on line 1, then the times together on line 2, joined by ‘and’: ‘9:00–11:00am and 1:00–3:00pm’.
- Two or more dates: one line each, the date and its time together: ‘Saturday, May 01, 9:00–11:00am’.
*Check:* the template reports padded hours, an unpadded day and times joined by a comma.

**FLY-005.** `where`: up to three lines, no commas at the ends, each line starting with a capital. The place as people say it; then, if the request gives one, which part of it (‘Community room’, ‘Meet at the corner of Larkin and Oak’); then the street address and city with no periods in abbreviations (‘450 N Maple Ave, Chicago’).
*Check:* the template reports a lowercase start and periods in abbreviations.

**FLY-006.** `cost`: one line that says what the money is for. A free event is ‘Free event’; add a condition after a semicolon: ‘Free event; registration required’. A price keeps the request’s figures, with what they pay for: ‘$10 admission’, ‘$5 suggested donation’, ‘Plants $5–$15; cash only’ (NAMES-007). If the request gives only a figure for coming to the event, write ‘admission’ after it and add a question (FLY-013).
*Check:* the template reports a bare figure.

**FLY-007.** `description` (full flyer only; the 4-up has none) and `note`: the request’s sentences, edited only for house mechanics. No line breaks; the template wraps them. The description is at most 470 characters. If it is longer, drop whole sentences, first those that repeat another field, then those that matter least, until it fits; never reword a fact. List what you dropped in a question (FLY-013). The note is the practical line: parking, what to bring, access. Do not start it with ‘Note:’; the template adds it. The note is at most 100 characters on a full flyer with a description, where it shares the details column with the dates, place and website line; 300 on a full flyer with no description, where it has column 4 to itself; and 210 on the 4-up. If it is longer, or still runs past the bottom margin, drop whole note sentences until it fits, keeping first anything about access, safety or a web address, then what to bring, then the rest. List what you dropped in a question (FLY-013).
*Check:* the template reports a description over 470 characters, or text past the bottom margin.

**FLY-008.** `spot`: the spot for what the event is about, using the table below, not for a word in its name. A watering can is for watering; a rain garden is about plants that need no watering. If the event is about a spot’s subject (a talk on birds), use that spot. A spot’s season is no reason to change it or to ask: the aster stands for any flower. The requester may name another, and their choice wins. On a 4-up the requester may choose up to four; use every one of them, and no other. Name up to two alternates. When no spot fits the subject well, use the closest and write the subject in `spot.gap` (‘rain gardens’, ‘seeds’); these are tallied to find which spots to draw next.
*Check:* reviewer; `node tools/flyer/spot-tally.mjs <dir>` counts the spots used and the gaps.

**FLY-009.** `spot.place`: `left` or `right`, the side of the image area the spot sits on. Never center it. The template sizes it and puts the logo in the space left. On a 4-up give `cards`, four entries of `spot`, one for each card in order across the sheet. Alternate `place` across the cards. Use every spot the requester chose: one spot goes on all four cards; two go on two cards each, once on each side; with three, one spot repeats on its other side; four go one to a card. The text is the same on every card.
*Check:* the template reports a place that is not left or right.

**FLY-010.** Retired by D-066: the template sets how far a 4-up spot comes over the rule.

**FLY-011.** Check your spec: run `node tools/flyer/render.mjs <spec.json> --out <dir>` and fix every error it reports, then run it again. Warnings are advice. Do not change a fact to clear an error.
*Check:* the render report.

**FLY-012.** Stop and ask (LADDER-004), returning `{"ask": "…"}` instead of a spec, only when the request’s weekday and date disagree, or a fact the event needs is unclear. If the request gives a date without a weekday or year, the year is the next time that date comes after today; work the weekday out from it. Everything else renders, with questions (FLY-013).
*Why:* a flyer with questions gives the requester something to react to; a stop gives them nothing.
*Check:* the brand judge.

**FLY-013.** `questions`: a list of short questions for the requester, one for each choice they should confirm: a title or What line you shortened, sentences you dropped, ‘admission’ you added, a spot that fits only loosely. If the flyer has neither a What line nor a description, ask for a one-line summary and a few sentences about the event; render it as it is meanwhile. Leave the list empty when there is nothing to confirm.
*Check:* the render report lists them.

**FLY-014.** The template varies the four cards of a 4-up sheet; the spec does not. Each card’s spot and logo print from 10% smaller to 10% larger than their base size. The logo sits in a different place beside the spot on each card, where the spot leaves enough open places with room around the logo; where it does not, two cards may share one. The logo stays off the card’s center line and clear of the spot.
*Why:* four cards cut from one sheet are posted near each other, and should not look like copies.
*Check:* the render report gives each card’s sizes and places.

**FLY-015.** The template rotates the glove 15°, clockwise or counterclockwise, on both flyers. On the full flyer it leans in over the page, away from its own side. On a 4-up sheet with more than one glove, the direction changes from one glove to the next. No other spot is rotated.
*Check:* the render report gives each 4-up card’s rotation.

## Missing fields

The template handles these; nothing changes in the spec except the empty field.

- No `what`: the title stands alone.
- No `description` (full flyer): `what` and the details move to column 3; the note moves to the top of column 4 without its hairline.
- No `what` and no `description`: the details move to column 3, the note to column 4.
- A missing detail (`when`, `where` or `cost`): its block is dropped and the blocks below close up.
- No `note`: no hairline above it; the website line takes its place.
- No `what` and no `description`: the flyer renders; ask for them (FLY-013).
- 4-up: everything above a missing field moves down, rule included.

## Spots

| Spot | Fits |
|---|---|
| aster | any flower or bloom; native plants, pollinators, plant sales |
| bird | wildlife, birds, habitat, pollinators |
| fern | shade gardens, woodland |
| glove | volunteering, community planting, tools |
| oak | trees, leaves, woodland |
| pruner | pruning, care |
| rabbit | wildlife, small spaces |
| watercan | watering, new plantings (not rain gardens) |
| worm | soil, compost |

## The spec

Return only this JSON. Units are points (72 per inch).

```json
{
  "format": "full",
  "title": ["Soil & compost", "workshop", "for everyone"],
  "what": ["An evening workshop on reading your soil", "and starting a compost pile"],
  "description": "Most garden problems start below the surface, …",
  "when": ["Thursday, April 29", "6:00–7:30pm"],
  "where": ["The Maple branch library", "Community room", "450 N Maple Ave, Chicago"],
  "cost": "Free event; registration required",
  "note": "The room holds 30 people, so register ahead. …",
  "spot": { "name": "worm", "alternates": ["glove"], "place": "right", "gap": "" },
  "questions": []
}
```

`format` is `full` or `4up`. For `4up`, leave `description` empty, and add `cards`:

```json
"cards": [
  { "spot": { "name": "bird", "place": "right" } },
  { "spot": { "name": "aster", "place": "left" } },
  { "spot": { "name": "aster", "place": "right" } },
  { "spot": { "name": "bird", "place": "left" } }
]
```
