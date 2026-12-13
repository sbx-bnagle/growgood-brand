---
id: verbal.names-and-dates
title: Names, places and dates
owner: leah-fagan
maintainer: brad-nagle
status: draft
version: 0.3.0
last_reviewed: 2026-12-11
lane: fixed
applies_to: [web, flyer, postcard, social]
rule_prefix: NAMES
depends_on: [verbal.mechanics, claims]
decisions: [D-023, D-065, D-066]
---

# Names, places and dates

One form for each name, place, date and time, so every format and every tool writes them the same way.

## Rules

**NAMES-001.** ‘Grow Good Gardens’ on first mention in a piece. ‘Grow Good’ after that.
*Why:* the full name once makes the business findable; the short form reads as how neighbors say it.
*Check:* reviewer now; `lint-copy` from Phase 6.

**NAMES-002.** ‘Upper Midwest’, capitalized. ‘Chicagoland’ for the metro area.
*Check:* `lint-copy`.

**NAMES-003.** Event dates: weekday, month, day, written out, with a one-digit day zero-padded. ‘Saturday, May 16’, ‘Saturday, May 05’. Hours are not padded (NAMES-004). Add the year only when the event is more than six months away.
*Why:* the weekday is what people check against their week.
*Check:* reviewer now; `lint-copy` from Phase 6.

**NAMES-004.** Times: hour and minutes, lowercase am or pm, no space: ‘10:00am’. Use ‘noon’ and ‘midnight’. A range takes an en dash with no spaces: ‘10:00am–noon’, ‘6:00–8:00pm’.
*Check:* `lint-copy`.

**NAMES-005.** A date and time together: ‘Saturday, May 16, 10:00am–noon’.
*Check:* reviewer now; `lint-copy` from Phase 6.

**NAMES-006.** Places as people say them (the park, the library branch), followed once by the street address. Neighborhood names as the City of Chicago spells them. Addresses come from the request, never from memory. In a street address, the street type and the direction are shortened, with no periods: ‘450 N Maple Ave, Chicago’, not ‘450 North Maple Avenue’. St, Ave, Blvd, Rd, Dr, Pl, Ct, Pkwy, Ln, Hwy, Ter; N, S, E, W.
*Check:* reviewer; the brand judge checks addresses against the request (CLAIM-002).

**NAMES-007.** A free event’s cost is ‘Free event’, never ‘Free’ alone. A price says what it is for: ‘$10 admission’, ‘$5 suggested donation’, ‘Plants $5–$15’. A condition follows a semicolon: ‘Free event; registration required’.
*Check:* the flyer render report; reviewer elsewhere.

## Open lane

When an event has a rain date, give it its own line with the same format.
