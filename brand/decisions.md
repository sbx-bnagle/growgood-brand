---
id: decisions
title: Decisions
owner: leah-fagan
maintainer: brad-nagle
status: draft
version: 0.1.0
last_reviewed: 2026-11-13
lane: fixed
applies_to: [web, flyer, postcard, social]
rule_prefix: none
depends_on: []
decisions: []
---

# Decisions

Every brand and system decision, with its date, its reason and the files it affects. A replaced decision stays here, marked as replaced. Anything under ‘Open’ is undecided, and nothing gets built on it.

## Open

### O-06 On-brand images from text (future iteration)
Raised 2026-11-13. Needed after Phase 9.
A model that makes on-brand images from a text request: a text-to-image LoRA trained on approved illustrations, reference-image generation, or the rzwc edit LoRA with automatic orange screening of supplied photos.
Affects: `brand/visual/imagery.md`, MCP tools, request ladder.

### O-12 Audiences
Raised 2026-11-13 in the Phase 1 audit. Needed by Phase 1 sign-off.
The Customer Profiles doc names four audiences with no detail yet: new homeowner, retiree with a hobby, gardener looking to up their game, eco-conscious. The site names homeowners, renters and community groups. Agree the list, and one line each on what they need from Grow Good.
Affects: `verbal/audiences.yml`.
Brad is taking this to Leah. Claude can draft from the site and the Drive docs when asked.

### O-18 A label text style
Raised 2026-11-13 in Phase 3; narrowed 2026-11-14 by D-049. Needed by the Phase 3 design review.
Buttons, nav and form labels use Heading 4 (D-049). What remains are the site’s small bold labels: small at the bold weight, which has no text style. Either add a label role to the type tokens (size and line height of small, weight bold), or keep the bold override.
Affects: `tokens/type.json`, `visual/typography.md`, the site’s xs bold labels.

### O-19 Image channels
Raised 2026-11-16 in Phase 5. Needed before `visual/imagery.md` is approved.
Grow Good’s images will come through several channels, such as rendered gardens, photography, illustration and hand-cut illustration, each likely with its own style and rules. The channels are still being worked out. Until they are settled, the register’s `type` keeps its current values, `style` stays blank, and no rule chooses an image by channel.
Affects: the asset register (`type`, `style`), `visual/imagery.md`, D-038.

### O-20 Which checks block at launch
Raised 2026-11-17 in Phase 6. Needed by launch (Phase 9).
Until launch every check warns (D-054). Each rule carries a proposed level for launch: block for MECH, NAMES, component contracts, assets, accessibility failures, contrast, and print size and margin; warn for VOICE patterns and the brand judge’s style notes. Confirm or change the split, and decide whether failing checks become required on `main`.
Affects: `checks/`, branch protection in both repos, D-047.

### Closed
- O-21 Black and white print: decided as D-064 and D-065.
- O-01 Figma plan: decided as D-017.
- O-02 Figma-to-repo export method: decided as D-018.
- O-05 Typeface: decided as D-020.
- O-07 Wordmark: decided as D-025.
- O-08 Palette roles and names, O-09 Accessible accent pairs: decided as D-021.
- O-10 Voice in promotional copy: decided as D-022.
- O-11 Names, places and dates: decided as D-023.
- O-13 Art direction: decided as D-024.
- O-14 Type scale: decided as D-026.
- O-15 Type sizes on small screens: decided as D-027.
- O-16 Color roles: decided as D-030.
- O-17 Art direction for print and social templates: decided as D-035.
- O-03 How Leah approves changes: decided as D-047.
- O-04 Where the playbook and the request interface are hosted: decided as D-052.

## Active

### D-001 Web pages are built for the existing Jekyll site
2026-11-13, Brad Nagle.
Web output is pages for growgoodgardens.com, a Jekyll site on GitHub Pages (sbx-bnagle/growgood). Components are Jekyll includes, not React.
Why: the site already runs on Jekyll, with 22 includes and a Sass token system. Changing framework adds work without improving the output.
Affects: `formats/web-page.md`, `system/components.md`, theme.

### D-002 The brand system has its own repo and ships as a Jekyll theme
2026-11-13, Brad Nagle.
This public repo (sbx-bnagle/growgood-brand) holds the brand files, tokens, components, checks, MCP server and request app. The site uses it as a Jekyll theme pinned to a release tag. Theme includes sit under `gg/` so they do not collide with the site’s own.
Why: the live site changes only when a release is adopted, tooling stays out of the site, and releases give a visible history.
Cost: two repos. A component must be released before a page that uses it can merge.
Affects: `README.md`, `tokens/README.md`, Phase 4.

### D-003 The site builds with GitHub Actions
2026-11-13, Brad Nagle.
The site moves from the legacy GitHub Pages build to a GitHub Actions build.
Why: the legacy build ignores the Gemfile’s Jekyll 4.4.1, so local and live builds can differ. An Actions build can also run the checks before it deploys.
Affects: sbx-bnagle/growgood, Phase 4.

### D-004 No Storybook: the playbook site is the catalog
2026-11-13, Brad Nagle.
A Jekyll playbook site in this repo renders every include from its contract, beside the brand files.
Why: Storybook’s agent manifest supports React only. Jekyll renders the includes natively, and people and agents read the same source.
Affects: Phase 4.

### D-005 One render engine for every format
2026-11-13, Brad Nagle.
Jekyll builds web pages, print sheets and social frames from the same includes. A headless browser saves print as PDF and social as PNG.
Why: one set of components to keep on brand and to check.
Affects: `formats/`, checks, MCP render tool.

### D-006 Flyers print on an office printer
2026-11-13, Brad Nagle.
US Letter, RGB PDF, no bleed, all content inside a printer-safe margin.
Why: Grow Good prints in house.
Affects: `formats/flyer.md`, print preflight.

### D-007 Postcards are quarter Letter, four to a sheet
2026-11-13, Brad Nagle.
4.25×5.5in, printed four to a Letter sheet with cut marks. Not mailed, so no address or postage area.
Why: in-house printing. Four cards per sheet, two cuts.
Affects: `formats/postcard.md`, print preflight.

### D-008 Social formats
2026-11-13, Brad Nagle.
Instagram and Facebook. 1080×1350px feed post (both), 1080×1920px story (both), 1920×1005px Facebook event cover.
Why: the two platforms Grow Good uses. Feed and story sizes are shared between them.
Affects: `formats/social.md`.

### D-009 The illustration LoRA is set aside; images come from an asset library
2026-11-13, Brad Nagle.
The rzwc edit LoRA is not part of this iteration. Images come from the Brand Assets folder in Google Drive and are listed in the asset register. Agents use approved rows only.
Why: the LoRA restyles an orange-screened montage, so it cannot make an image from event details alone. Its dataset also has four duplicate pairs and no caption files. A text-based approach is O-06.
Affects: `visual/imagery.md`, `asset-library/README.md`, Phase 5.

### D-010 The request app uses Google sign-in
2026-11-13, Brad Nagle.
Requesters sign in with their Google accounts.
Why: Grow Good already works in Google Drive. Two users get no new passwords.
Affects: Phase 8.

### D-011 Roles: one keeper, one maintainer
2026-11-13, Brad Nagle.
Leah Fagan is keeper: she approves changes to brand files and reviews assets before they go out. Brad Nagle is maintainer: he drafts changes, builds the system, sorts flags and takes ‘brief a person’ requests.
Why: one keeper stops the brand drifting one opinion at a time. Anyone can flag; changes go through the keeper.
Affects: front matter of every file, `.github/CODEOWNERS`, review gates.

### D-012 Tokens: the site’s Sass seeds Figma, then Figma decides
2026-11-13, Brad Nagle.
The site’s current Sass values (color, type, spacing, grid) are extracted and loaded into Figma Variables once. After that, values are edited and refined in Figma, and changes reach the site through the pipeline in `tokens/README.md`, with checks at each step.
Why: design decisions are made in Figma. The checks stop a Figma change reaching the site unreviewed.
Affects: `tokens/`, Phases 2 to 4.

### D-013 Voice and mechanics come from the house writing style
2026-11-13, Brad Nagle.
The garden writing style is the basis of `verbal/voice.md` and `verbal/mechanics.md`: a flat voice after Robin Kinross and Robert Wearing, second person, no em dashes, curly single quotes, US spelling, no space between a number and its unit. A copy linter checks the mechanics.
Why: the style already exists and is in use. Mechanical rules are a tool’s job, not a reviewer’s.
Affects: `verbal/`, checks.

### D-014 Brand files are short Markdown chunks with front matter
2026-11-13, Brad Nagle.
About 400 tokens per file. Front matter per `_template.md`. YAML only for lists. Rules carry a prefix and number. Each file has a fixed lane (checked) and an open lane (examples and plays). The files follow the house mechanics. Before each release, a fresh agent with no context builds from the files, and every wrong call becomes a line in a file.
Why: short files let an agent open only what a job needs (Little Plains). Rule IDs connect a failed check to the file and its owner. The fresh-agent test finds gaps before a requester does.
Affects: every file in `brand/`.

### D-015 A claims register
2026-11-13, Brad Nagle.
`claims.md` lists every public fact in exact wording. A fact not in the file does not go out. (TON Studio practice.)
Why: a wrong fact in print cannot be recalled.
Affects: `claims.md`, brand judge.

### D-016 A request ladder
2026-11-13, Brad Nagle.
Every request lands on one step: make it, adapt it, brief a person, or stop and ask. (TON Studio practice.)
Why: the system says no when the files do not cover a request, and that is how it grows.
Affects: `system/request-ladder.md`, MCP, request app.

### D-017 Figma on the Starter plan
2026-11-13, Brad Nagle. Closes O-01.
The design system lives in one Figma file on the Starter plan: [GG Design System](https://www.figma.com/design/V548R0Rl87JJKoZOtJzRDk/GG-Design-System), file key V548R0Rl87JJKoZOtJzRDk, team ‘Brad Nagle’s team’.
Why: cost. The system is a test case for two users.
Consequences: agents can read Figma through the connector only a few times a month and cannot write to it. Variables have one mode. Libraries are not published, so foundations, components and templates share one file. Revisit if agent-built Figma work becomes a goal.
Affects: Phases 2 and 3.

### D-018 Figma sync runs through a custom development plugin
2026-11-13, Brad Nagle. Closes O-02.
A small Figma plugin kept in this repo imports the seed tokens into Variables, and exports Variables as DTCG JSON in a pull request.
Why: on Starter the connector cannot write, and the Variables REST API needs Enterprise. A development plugin has no call quota, and its export button is a natural review point. Plan support confirmed in Phase 2.
Affects: `tokens/`, Phase 2.

### D-019 Brand assets live in Leah’s Grow Good Drive folder
2026-11-13, Brad Nagle.
Grow Good / Brand Assets holds 00 Inbox, Photography, Illustrations, Spots and icons, Logos, Partners, Retired, and the Asset register sheet.
Why: beside the team’s existing folders, so Leah sees it without a new share.
Affects: `asset-library/README.md`, Phase 5.

### D-020 Alegreya Sans is the only typeface
2026-11-13, Brad Nagle. Closes O-05.
Every format uses Alegreya Sans. The unused Proxima Nova load comes off the site in Phase 4. The type scale is still open (O-14).
Why: the site is built on it, it is free, and it is available in Figma, print and social.
Affects: `visual/typography.md`, tokens.

### D-021 Color ramps: four levels per hue
2026-11-13, Brad Nagle. Closes O-08 and O-09.
Each color family has four levels, named family-100 to family-400. 100 is the lightest. 200 is a bright accent of the hue. 300 and 400 are dark. Every 100 must reach 4.5:1 on every family’s 300 and 400, so light text works on any dark surface. Existing values are kept where they meet the rule, and adjusted in lightness only where they do not. Neutral has no hue to accent, so neutral-200 is proposed as the existing light gray. Purple-200 is #947cff (option A on the color ramps page), replacing #6f63b0, which read as a mid-tone.
Why: the hues are right; the gaps were in the range. A fixed contrast rule makes the accent card problem (O-09) a property of the palette rather than a case-by-case fix.
Affects: tokens, `visual/color.md`, Phase 2.

### D-022 One voice: flat, a little warmer, no exclamation marks or emoji
2026-11-13, Brad Nagle. Closes O-10.
The flat voice applies to every format, written as a neighbor who knows plants. No emoji. No exclamation marks. An event headline is the event’s name.
Why: one voice is easier to hold than two. Warmth comes from ‘we’, from local detail and from facts about plants, not from punctuation.
Affects: `verbal/voice.md`, `verbal/mechanics.md`, `lint-copy`.

### D-023 Names, places and dates
2026-11-13, Brad Nagle. Closes O-11.
‘Grow Good Gardens’ on first mention, ‘Grow Good’ after. ‘Upper Midwest’, capitalized. Event dates and times as ‘Saturday, May 16, 10:00am–noon’.
Why: one form of each, so every format and every tool writes them the same way.
Affects: `verbal/names-and-dates.md`, `claims.md` (C-002).

### D-024 Imagery: spots, photographs and LoRA renders supplied as assets
2026-11-13, Brad Nagle. Closes O-13. Refines D-009.
The 13 spot illustrations stay as the illustration system, alongside photographs and garden renders made with the rzwc LoRA. Brad makes the renders outside the request flow. They enter the asset library like any other image: registered, with alt text, and approved before use. Requesters cannot generate images (O-06 stays open).
Why: the renders are among the strongest images Grow Good has. Making them by hand keeps the montage step, and the check that plants stay true, with a person.
Affects: `visual/imagery.md`, `asset-library/README.md`, Phase 5.

### D-025 The existing logo is the provisional mark
2026-11-13, Brad Nagle. Closes O-07.
Grow Good has a logo that is not yet on the site. It is the starting point, and the mark in use until a branding project refines it. Its files go in Brand Assets / Logos.
Why: every format needs a mark now. Refining it is design work for a person (LADDER-003), not a system decision.
Affects: `visual/logo.md`, every format, roadmap backlog.

### D-026 Type scale: an edited augmented fourth on a 21px body
2026-11-13, Brad Nagle. Closes O-14.
Ratio 1.414 (augmented fourth) from a 21px body. Heading 1 to heading 4 sit one step lower than on the plain scale. The lead is the heading 1 size in regular weight. The display line height is 8px under its size. Every line height is a multiple of 4px.
Size/line height in px: display 119/112, heading 1 59/68, lead 59/68, heading 2 42/48, heading 3 30/40, heading 4 21/32, body 21/32, small 15/24, caption 11/16.
Weights as reviewed: display and heading 1 at 800, heading 2 to 4 at 700, lead, body, small and caption at 400.
Why: chosen by Brad after comparing 36 common scales on a 4px grid, then a shortlist of three, then three adjustments.
Affects: `visual/typography.md`, tokens, Phase 2. Sizes under 768px: D-027.

### D-027 Type under 768px: the same roles on a major third from a 19px body
2026-11-13, Brad Nagle. Closes O-15.
Below 768px, the current site’s breakpoint, a second, smaller set replaces D-026. Same role positions and weights, on a major third (ratio 1.25) from a 19px body. The lead stays the heading 1 size in regular weight. The display keeps the wide set’s line height to size proportion, rounded up to the grid. Every line height is a multiple of 4px.
Size/line height in px: display 58/56, heading 1 37/48, lead 37/48, heading 2 30/40, heading 3 24/36, heading 4 19/28, body 19/28, small 15/24, caption 12/20.
Why: the wide display (119px) and heading 1 (59px) cannot fit a phone column. Confirmed by Brad after reviewing the set at phone width on the type scale reference.
Affects: `visual/typography.md`, tokens, Phase 2.

### D-028 Token outputs come from a small build script in this repo
2026-11-13, made in Phase 2 by Claude for Brad Nagle. Replace this entry to change it.
`tools/build-tokens.mjs` writes `tokens/build`: CSS custom properties, Sass variables and maps, and flat JSON. Style Dictionary is not used.
Why: 112 tokens, and the type sets need a media query that Style Dictionary would need a custom format for anyway. The same token library is bundled into the Figma plugin, so the build and the plugin cannot read the files differently.
Affects: `tokens/build`, `tokens/README.md`.

### D-029 How tokens map to Figma, and back
2026-11-13, made in Phase 2 by Claude for Brad Nagle. Replace this entry to change it.
Five variable collections (Color, Color roles, Type, Space, Layout), one mode each, named Value. Variable names drop the file’s root (color.green.300 becomes Color / green/300). References become aliases, so roles follow primitives and the lead follows heading 1. Eighteen text styles, Wide and Narrow, bound to the size and line height variables. Load tokens updates in place and deletes nothing. Send changes merges values only into the repo files and opens a pull request from a `figma/tokens-<time>` branch; the Tokens workflow checks it and commits rebuilt outputs. Names and structure change in the repo.
Why: Starter allows one mode per collection. Sending values only keeps descriptions, extensions and structure in the reviewed repo, and keeps each pull request to the values that moved.
Affects: `figma-plugin/`, `tools/lib/tokens.mjs`, `.github/workflows/tokens.yml`.


### D-030 Color roles
2026-11-13, Brad Nagle. Closes O-16. Confirmed for now; expect adjustments once Phase 3 components use the roles.
Roles point at primitives (`tokens/color-roles.json`). Surface: default neutral-100, tint green-100, inverse green-400. Text: default neutral-400, muted neutral-300, inverse neutral-100, link green-300. Border: neutral-200. Action: default green-300 with neutral-100 text; bright green-200 with neutral-400 text, for dark surfaces. Accent: each family’s 300, with neutral-100 text.
Why: every pairing passes the `tokens:check` contrast checks, and components can name a role instead of a primitive, so a change to the mapping reaches every component at once.
Affects: `tokens/color-roles.json`, `visual/color.md`, Phase 3.

### D-031 The Figma library is built by the plugin, then by hand
2026-11-13, Brad Nagle.
GG Tokens builds the Foundations page and a bare frame for each component from the tokens: structure, text styles, color roles and spacing bound to variables, and properties named after the include parameters. Brad designs the components from there, and the templates are built from the components. The plugin rebuilds Foundations whenever asked, and never replaces a component that already exists.
Why: Starter has no libraries and a small Figma connector quota, so building through the connector would use up the month. The plugin has no limit and keeps the foundations in step with the tokens. Design stays with a person.
Affects: `figma-plugin/`, the GG Design System file.

### D-032 Three pages: Foundations, Components, Templates
2026-11-13, Brad Nagle.
Everything lives in the GG Design System file, on three pages.
Why: Starter allows three pages per file in a team folder, and components can only be used in the file they live in.
Affects: the GG Design System file.

### D-033 First component set
2026-11-13, Brad Nagle.
Button, Card, CTA block, Hero, Header, Footer, FAQ item, Subscribe, Event details, Wordmark, and Image with spot. Each web component mirrors a Jekyll include, with Figma properties named after its parameters. Event details is new: name, what, when, where, cost and link, in VOICE-010 order, for every format. Unused and app-like includes wait.
Why: these cover the four request formats. One contract per component serves Figma, the theme (Phase 4) and agents alike.
Affects: Components page, `system/components.md`, Phase 4.

### D-034 Type sizes in print and social
2026-11-13, Brad Nagle.
Flyers use the Wide set, with 1px as 1pt on a 612×792pt Letter page. Postcards use the Narrow set on a 306×396pt card. Social posts use the Wide set on their 1080px canvases (D-008).
Why: one type scale everywhere. A Letter flyer reads at a distance like a wide screen; a postcard is held close, like a phone.
Affects: `formats/flyer.md`, `formats/postcard.md`, `formats/social.md`, Templates page.

### D-035 Art direction: English craft, hippie modernism, hand drawn
2026-11-13, Brad Nagle. Closes O-17.
Print and social templates blend three Branding Ref headings: English craft, hippie modernism, and hand drawn. Until the references are in, every template holds the Art placeholder component in their place. Brad collects the references in Brand Assets / Art direction.
Why: the direction is set; the references that define it in practice come next.
Affects: Templates page, the Art placeholder component, `visual/imagery.md`, `formats/flyer.md`, `formats/postcard.md`, `formats/social.md`.

### D-036 The plugin scaffolds the templates
2026-11-13, made in Phase 3 by Claude for Brad Nagle. Refines D-031. Replace this entry to change it.
Build pages and components also adds one frame per format: web event page (1440px), flyer (612×792pt), postcard front and back (306×396pt), the sheet of four, and social feed, story and event cover (D-007, D-008, D-034). Each is made of component instances and the Art placeholder, so design work on a component reaches every template. A template that exists is never changed.
Why: the sizes and parts come straight from decisions, so a person need not set them up by hand; the design of each template stays with a person.
Affects: `figma-plugin/`, Templates page.

### D-037 The wordmark has variants, found through the asset register
2026-11-14, Brad Nagle. Refines D-025.
The wordmark include takes a `variant` parameter, `primary` by default, and finds its file through the approved logo row whose `style` matches, not a fixed path. The Wordmark component gets a matching Variant property. `visual/logo.md` will say which variant goes where. Adding a logo means a register row, a component variant and a rule; no template changes.
Why: logos for different contexts are expected. A slot now costs one parameter; a retrofit later would touch every template.
Affects: the wordmark include and component, `asset-library/README.md`, `visual/logo.md`, Phases 4 and 5.

### D-038 Illustration style is a column in the asset register
2026-11-14, Brad Nagle. Refines D-024.
The register gets a `style` column. For illustrations, spots and icons it names the illustration style; for logos it names the wordmark variant (D-037). Values are open for now; `visual/imagery.md` and `visual/logo.md` will list them and say which to use where.
Why: several illustration styles are expected. Adding the column while the register is empty avoids backfilling rows later.
Affects: the asset register, `asset-library/README.md`, `visual/imagery.md`, Phase 5.

### D-039 Agents read the brand files when each request runs
2026-11-14, Brad Nagle.
The Brand MCP server (Phase 7) and the request app (Phase 8) read the brand files, claims, tokens and component contracts from `main` when each request runs, never from a copy made when they were built or deployed.
Why: instructions, voice, rules and designs will keep being refined after the phases. A change merged to `main` reaches the next request with no rebuild.
Affects: Phases 7 and 8.

### D-040 The site uses the theme as a remote theme, pinned to a release
2026-11-14, Brad Nagle. Refines D-002.
The site loads this repo with `remote_theme`, pinned to a release tag such as `v0.4.0`. A theme change reaches the site only when a site pull request moves the tag. For local work, a script links this checkout into the site, so the site can be viewed locally with the theme as it is on disk.
Why: the live site changes only by reviewed pull request, and changes to the theme can still be seen applied before release.
Affects: the site’s `_config.yml` and Gemfile, release tags, local preview.

### D-041 Theme includes live under gg/
2026-11-14, Brad Nagle.
Every theme include is `_includes/gg/<name>.html`, with its styles in `_sass/gg/`.
Why: a site file overrides a theme file of the same name. A separate folder lets the old and new includes coexist, so pages move over one at a time.
Affects: the theme, the site migration.

### D-042 Each component has a contract
2026-11-14, Brad Nagle.
`_data/components/<name>.yml` describes each include: its parameters with type, whether required, default, where the value must come from (the request, `claims.md`, the asset register or the site’s data), the rules it follows, and worked examples. The playbook renders the examples; the checks, the Brand MCP server and the request interface read the same file.
Why: one description of each component, read by people, checks and agents alike.
Affects: `_data/components/`, `system/components.md`, the playbook, Phases 6 to 8.

### D-043 Web, print and social share one set of includes and layouts
2026-11-14, Brad Nagle. Carries out D-005.
The theme has layouts for web pages, the Letter flyer, the postcard (front, back and the sheet of four) and the three social sizes. Print and social are pages captured to PDF or PNG. Their structure follows the Figma templates now; their styling follows the designs as they are made.
Why: one render engine for every format, so a component fix reaches every format.
Affects: `_layouts/`, Phase 8 rendering.

### D-044 The playbook is a published site, and the request interface lives in it
2026-11-14, Brad Nagle. Refines D-004 and D-010.
This repo is also the playbook site: it renders the brand files, the tokens and every component from its contract. It is published. The request interface (Phase 8) is part of it, behind Google sign-in; where it is hosted is O-04.
Why: one place to read the brand and to ask for work. Sign-in protects requests, not the brand itself.
Affects: the playbook, the deploy, Phase 8.

### D-045 Fonts: Alegreya Sans 400, 400 italic, 700 and 800
2026-11-14, Brad Nagle. Carries out D-020.
The theme loads the four styles the type tokens use. The site stops loading Proxima Nova.
Why: display and heading 1 are 800 and captions are italic; the site loads only 400 and 700, so the browser fakes the rest.
Affects: the theme’s head include, the site.

### D-046 The site moves to the theme in four pull requests
2026-11-14, Brad Nagle.
On the site repo, each with before and after screenshots: the GitHub Actions build with Enforce HTTPS turned on and no visual change; the site’s Sass pointed at the tokens; includes swapped one at a time; the remaining live-site fixes. `/dashboard/` and `/preplanned/` stay reachable but are hidden from search engines. The four `fpo.png` placeholders are replaced in Phase 5 with registered images.
Why: the site is live; each step can be checked and rolled back on its own.
Affects: the site repo, Phase 5.

### D-047 Approvals: none while building; Leah approves in the playbook after launch
2026-11-14, Brad Nagle. Closes O-03.
Until launch, Brad merges without a separate approval. After launch, Leah approves in the request interface in the playbook, which records her approval. `.github/CODEOWNERS` stays as it is.
Why: one person is building the system; the gate matters once real requests flow.
Affects: review gates, Phase 8.

### D-048 The asset library notes move to asset-library/
2026-11-14, made in Phase 4 by Claude for Brad Nagle. Replace this entry to change it.
`assets/README.md` is now `asset-library/README.md`. The theme’s `assets/` folder holds only files the site and the playbook serve.
Why: everything in a theme’s `assets/` folder is copied into the site, so the notes and their Drive links would have appeared on growgoodgardens.com.
Affects: `asset-library/README.md`, `brand/readme.md`.

### D-049 The site’s type styles map onto the type roles
2026-11-14, Brad Nagle. Carries out D-026 and D-027 on the site.
Each site style takes a role’s size, line height and weight, as the type scale defines them: xl to display, lg bold to h1, lg regular to lead, md to h2, md2 to h3, sm bold to h4, sm regular to body, xs regular to small, and xs bold to small in bold (O-18). Buttons, nav and form labels are sm bold, so they are Heading 4, body size in bold; the theme’s button and card link, and the Figma Button and Event details, follow. The site keeps its baseline offsets; the values switch through custom properties, which removes the Dart Sass pin.
Why: the site’s styles are steps, and the type roles are steps; mapping step to step keeps every page’s hierarchy. Weights come from the type scale exploration, as Brad chose.
Affects: the site’s `_sass/config/_type.scss`, the theme’s button, card and subscribe styles, the Figma Button and Event details, O-18.

### D-050 The site moves in five steps, and HTTPS is enforced at Cloudflare
2026-11-14, made in Phase 4 by Claude for Brad Nagle. Refines D-046. Replace this entry to change it.
Type is its own step, after color, spacing and layout: the build, the Sass on the tokens, the type, the include swaps, and the live-site fixes. growgoodgardens.com runs through Cloudflare, which holds its HTTPS certificate, so GitHub cannot enforce HTTPS; Cloudflare’s Always Use HTTPS does instead.
Why: the type change touches every page and reviews best on its own. GitHub refused to enforce HTTPS without its own certificate.
Affects: the site migration, Cloudflare settings.

### D-051 The theme carries the site’s own components and their Sass
2026-11-15, Brad Nagle. Refines D-041 and D-043.
The site’s Sass foundation (plumber, mixins, functions, the token-based config, reset, typography and base) and six of its components (CTA, card, FAQ and FAQ item, subscribe, header, footer) move into the theme as they are: Sass in `_sass/gg/site/`, markup in `_includes/gg/`. The site imports the same partials from the theme in the same order, so its CSS is unchanged. These includes keep the site’s classes and the ids its scripts use, read the site’s data (navigation, FAQ, social links, copyright, reCAPTCHA key), and replace the stand-ins from Phase 4. The playbook shows them in frames that load the site’s styles. The theme’s own `gg-` styles stay for the print and social formats and the components the site does not have yet.
Why: porting the site’s look into new CSS risked drift; moving the real Sass makes the swap provably free of visual change, and the theme now holds the brand as the site shows it.
Affects: `_sass/gg/site/`, `_includes/gg/`, `_data/components/`, the playbook, the site’s `main.scss` and layouts.

### D-052 The playbook is hosted on Cloudflare Pages; Cloudflare Access puts the request pages behind Google sign-in
2026-11-16, Brad Nagle. Closes O-04. Refines D-044.
The playbook builds in GitHub Actions, as the Playbook check already does, and deploys to the Cloudflare Pages project `growgood-playbook`, served at growgood-playbook.pages.dev: `main` to production, each pull request to a preview address of its own. The brand pages stay public. The request pages (Phase 8) live under `/request/`, behind a Cloudflare Access application that signs people in with their Google account. Who may sign in is settled in Phase 8. A custom domain, such as playbook.growgoodgardens.com, can be added on the Pages project later without a code change; Access can protect the `pages.dev` address as well.
Why: growgoodgardens.com, its order Worker and its newsletter Worker already run on Cloudflare, and Access gives Google sign-in with no server of our own. GitHub Pages cannot require sign-in.
Affects: `.github/workflows/playbook.yml`, Cloudflare (the Pages project, its custom domain, Access), Phase 8.

### D-053 The asset library is seeded from the site and synced into the theme by a service account
2026-11-16, Brad Nagle. Refines D-009, D-019, D-024 and D-038.
The site’s brand images are the first rows of the register, A-0001 to A-0021: 13 spots, seven illustrations and one photograph, all draft. Interface icons, the `fpo.png` placeholder and the journal’s post images stay out. Brad moves the files into the Drive folders. Claude drafts each row’s alt text and Leah edits it; credit and usage rights come from Leah, and a row stays draft until she approves it. A Google service account with read-only access to Brand Assets reads the register, and a GitHub workflow copies every approved row with known rights into `assets/library/` and lists them in `_data/assets.yml`. A file over web size, 2400px on its longest edge or 2MB, is left out and named in the pull request, to be resized in Drive. Changes arrive as a pull request. Includes and agents read `_data/assets.yml`, never Drive.
Why: the images already on the site are the brand’s best-known ones. A read-only account lets the sync, and later the brand server, run without a person in the loop, and the pull request keeps a review step between the register and the site.
Affects: the asset register, `asset-library/README.md`, `assets/library/`, `_data/assets.yml`, `.github/workflows/`, Phases 5 and 7.

### D-054 Checks warn until launch, and each one is described in `checks/`
2026-11-17, Brad Nagle. Phase 6 answers 40 to 46.
Phase 6 builds, in order: the `checks/` folder, the copy linter v1, stylelint for the theme Sass, accessibility checks (axe-core in a headless browser, and token contrast), print and social preflight, the brand judge, then the checks in both repos’ pull requests. Until launch every check warns: it reports on the pull request and never fails it, because the branding is still being edited. Each rule keeps a proposed level for launch (O-20). The copy linter v1 reads only visible text, and leaves words in curly quotes to the quote rules, so brand files put the words they warn against in curly quotes. Once it runs on the site, one site pull request fixes the real findings. Accessibility targets WCAG 2.2 AA, with logo text exempt from contrast as WCAG allows: axe ‘serious’ and ‘critical’ findings, and contrast below 4.5:1 for text or 3:1 for large text and non-text, are block-level; keyboard and screen reader checks stay with the reviewer. Preflight checks each format’s exact size, keeps content inside the template’s padding, checks that fonts are embedded, and flags raster images below 150ppi at their placed size. The brand judge runs on the Claude API with a key Brad saves as a GitHub secret. A fact found in neither the request nor `claims.md` is block-level for request drafts; site pull requests get the judge’s report only, until Leah approves `claims.md`. Checks run on every pull request in both repos, with no required checks until launch (D-047). Stylelint covers the theme’s `_sass/gg`; the site’s own Sass is reported only.
Why: rules still change while the brand is edited, and a failing check would hold up work over a rule that may not last. Reports keep every finding in view.
Affects: `checks/`, `tools/`, `.github/workflows/` in both repos, `verbal/mechanics.md`, `system/accessibility.md`, Phases 6 to 8.

### D-055 Quoted words keep their punctuation outside the quote; the brand judge checks MECH-007
2026-11-17, made in Phase 6 by Claude for Brad Nagle. Amends MECH-007. Replace this entry to change it.
A comma or period sits outside the closing quote around a word, a phrase or an example, as in ‘fall’, not ‘autumn’, and inside it when it ends a sentence someone said or wrote. House style marks both with single quotes (MECH-003), so the copy linter cannot tell them apart: it drops MECH-007, and the brand judge checks it.
Why: moving the comma inside an example changes the example. The brand files already follow this; every one of the linter’s 34 MECH-007 findings on them was an example.
Affects: `verbal/mechanics.md`, `tools/lib/copy-rules.mjs`, `checks/lint-copy.md`, `checks/brand-judge.md`.

### D-056 The brand server reads main on GitHub and renders from a worktree of main
2026-11-17, made in Phase 7 by Claude for Brad Nagle. Carries out D-039. Replace this entry to change it.
The brand server (`mcp/`) is an MCP server that runs where the agent runs, over stdio. Its tools read the brand files, contracts and asset manifest from `main` on GitHub, at the commit `main` points to when the tool runs; the repo is public, so no key is needed. Rendering needs Jekyll and Chrome, so it builds from a git worktree of `origin/main`, fetched fresh on each call, and saves PDF or PNG with preflight’s report. Eight tools: `brand_guide`, `get_rule`, `list_components`, `get_component`, `find_assets`, `render_format`, `check_copy`, `judge_draft`. A local folder can stand in for `main` to test a change before it merges.
Why: an agent always gets the brand as merged, with no deploy step, and the server reuses the checks the pull requests run.
Affects: `mcp/`, `.mcp.json`, Phase 8.

### D-057 The request app: forms in the playbook, requests in Cloudflare KV, drafts made in GitHub Actions
2026-11-17, made in Phase 8 by Claude for Brad Nagle. Carries out D-010, D-044, D-047 and D-052. Replace this entry to change it.
Brad and Leah can sign in; Leah approves. The request pages live at `/request/` in the playbook: a form for each format, built from `_data/request-formats.yml` and the component contracts; a read-back of the brief that the requester confirms (G1); the queue; and each request with its draft, check report, approval (G2) and download (G3). Cloudflare Access signs people in with Google, and the API (Pages Functions in `functions/api/`) checks each Access token. Requests and draft files are kept in a Cloudflare KV namespace, never in GitHub, because this repo is public. A new request, or a note sent back, starts the Draft a request workflow with the request’s id only. The drafter reads the brief through its own address, signed with a shared secret, drafts each field with Claude from the brand files on `main`, places the request on the ladder, renders with Jekyll and preflight, runs the copy linter and the brand judge, and posts the draft back. A web page request goes to Brad (LADDER-003); a missing fact comes back as one question (LADDER-004).
Why: Cloudflare already hosts the playbook and gives sign-in with no server of our own; GitHub Actions already has Jekyll, Chrome and the checks; KV keeps the requesters’ details and unreleased drafts out of the public repo.
Affects: `request/`, `request-app/`, `functions/`, `_data/request-formats.yml`, `tools/draft-request.mjs`, `.github/workflows/draft-request.yml`, Cloudflare (KV, Access, settings), GitHub secrets.

### D-058 A request can name an approved image, which takes the art placeholder’s place
2026-11-19, made in the pilot by Claude for Brad Nagle. Refines D-035 and D-057. Replace this entry to change it.
The request form offers every approved image in the asset library, except logos, with ‘no image yet’ as the default. A chosen image replaces the art placeholder in each output that has one, through the `image` component and the register’s alt text. Preflight reports one too small for print at its placed size (D-054), and Leah sees it in review. No rule picks an image for the requester, so nothing here depends on O-19.
Why: the pilot’s first test flyer had no way to carry an image, and the placeholder stays until the art direction is in (D-035).
Affects: `request/`, `_data/request-formats.yml`, `tools/draft-request.mjs`.

### D-059 A journal post can be requested; the site pull request opens only once Leah approves
2026-11-19, made by Claude for Brad Nagle, who asked for it. Refines D-057 and D-058. Replace this entry to change it.
The request form offers a journal post: a title, one of the journal’s eight categories, the points it makes, the links it may use, and an optional approved image, set at the top with its alt text. The drafter writes it in Markdown under the copy rules, with a title in sentence case and a description for search, checks every link against the ones the request gave, and runs the copy linter and the brand judge. The draft stays in the request app, because the site’s repo is public. When Leah approves it (G2), the workflow opens a pull request on the site that adds the post under `_posts/<category>/`, with the brand judge running on it, and merging that pull request publishes it (G3). Brad or Leah merges. Post images from the site’s own uploads stay out of the asset register (D-053); only approved assets are offered.
Why: posts are the site’s most frequent new content, and the post layout is already a template. Opening the pull request only after approval keeps unapproved drafts out of public view.
Affects: `_data/request-formats.yml`, `request/`, `request-app/`, `tools/draft-request.mjs`, `.github/workflows/draft-request.yml`, the `SITE_PR_TOKEN` secret.

### D-060 The color ramp is updated
2026-12-10, Brad Nagle. Refines D-021; the roles (D-030) are unchanged. Keeper approval pending.
Twelve of the twenty primitives change, from Brad’s Illustrator update: green 100 and 400; red 200, 300 and 400; all four golds; purple 200, 300 and 400. The neutrals are unchanged. Every color two levels apart, in a family and across families (100 with 300, 200 with 400), reaches at least 4.5:1; the closest is red 200 on purple 400, at 4.56:1. The role pairs (D-030) pass `tokens:check`, and cream on every card color stays at 4.9:1 or more on hover. Green 400 is `surface.inverse`, so the footer and contact band turn from near-neutral to deep green. On 2026-12-10 Brad set green 100 to `#d2e1d4`, a softer mint than the `#d8f0db` first given; with every 300 it stays at 4.9:1 or more, and text on the tinted sections passes. The new values reach Figma through the GG Tokens plugin’s Load tokens once this merges.
Why: the ramp to go with the new logo system and its spot illustrations.
Affects: `tokens/color.json`, `tokens/build/`, the theme’s token Sass, Figma variables, the site with the next release.

### D-061 SVG assets are measured by file size only
2026-12-10, made by Claude for Brad Nagle. Refines D-053. Replace this entry to change it.
The sync and `assets:check` keep the 2400px limit for bitmaps (JPEG, PNG, GIF, WebP) and drop it for SVG files, which have no pixels: their width and height give shape, not resolution. The 2MB file limit still applies to every file.
Why: the new logos are SVG, and the one-line wordmark is 3164 units wide; a pixel limit would have kept it out for no reason.
Affects: `tools/lib/assets.mjs`, the asset sync and check.

### D-062 The color ramp has six levels in three pairs
2026-12-10, Brad Nagle. Replaces the four levels of D-021 and keeps its contrast rule; refines D-060. Keeper approval pending.
Each family has three pairs: 100 and 200 light, 300 and 400 middle, 500 and 600 dark. Within a pair the second color is a small step darker, enough to read as a change of background. 400 reaches 4.5:1 with 100, and 300 with 600, so text from either end of the ramp works on the middle pair. Every 100 still reaches 4.5:1 on every family’s 500 and 600. Green has no 400: green 300, `#4ff062`, is the highlight and stands alone. The old 400s are now 600s and the old 300s are 500s; every old 200 but neutral’s is now 300. New colors: neutral 300 `#81857f` and 400 `#696c67`; green 200 `#bfe3c4`; red 200 `#ffc8c1` and 400 `#cd0f01`; gold 200 `#fffb92` and 400 `#8d6f08`; purple 200 `#d8d1fa` and 400 `#7653b9`. Green 100 goes back to `#d8f0db`, which green 200 needs to show as a step; purple 300 is `#9c7dff`. The roles (D-030) and the site’s color levels point at the new numbers, so the site changes only where green 100 shows. The GG Tokens plugin renames a file’s old color variables before it loads, so whatever is bound to them keeps its color.
Fifteen themes, three per family, are recorded in `tokens/themes.json` as a draft: a surface, ink, muted ink, a logo color, a rule, a subtle and a strong panel with their inks, and the green highlight. The neutral themes are the main ones; the others are for highlights and event graphics. Two differ from Brad’s mockups so their text passes: purple middle’s muted ink is red 100 (4.57:1 on purple 400), and red middle sits on red 400 like purple middle, with cream ink (4.98:1), purple 100 muted ink (4.66:1), a red 600 subtle panel and a red 200 strong panel. `tokens:check` checks every theme’s text roles at 4.5:1. Later the same day Brad revised two gold themes: gold middle sits on gold 300 with gold 600 ink (12.70:1) and gold 500 muted ink (5.44:1), the one middle theme with dark ink, as the ramp’s rule allows; gold light takes gold 500 muted ink (6.58:1), a gold 400 rule and gold 600 on its subtle panel (14.69:1). On 2026-12-11 the themes went into the theme’s styles: `tools/build-tokens.mjs` writes one `gg-theme-<name>` class per theme, which sets the theme’s colors and points the color roles at them, so components inside follow the theme; `gg-theme-subtle`, `gg-theme-strong` and `gg-theme-highlight` make panels, and `gg-theme-muted`, `gg-theme-rule` and `gg-theme-logo` color text, lines and the logo. The actions keep their own roles. The playbook’s Themes page is drawn with these classes. The same day the GG Tokens plugin took the themes into Figma: Load tokens makes a Themes collection with one variable per theme and role, such as `gold-middle/surface`, each an alias to a Color variable, and the Foundations frame draws a card per theme with the logo in the theme’s logo color and the contrast of each text role. One variable per role, not one mode per theme, because Starter allows one mode per collection (D-017). Send changes now covers `themes.json` too.
Why: two accents per family, one for backgrounds that takes light or dark text and one for graphics and large type, with pairs that give each theme a panel color without leaving its family.
Affects: `tokens/color.json`, `tokens/color-roles.json`, `tokens/themes.json`, `tokens/build/`, the theme’s token Sass and color map, `tools/check-tokens.mjs`, the GG Tokens plugin and Figma variables, the playbook tokens and themes pages, `_sass/gg/_themes.scss`, the site with the next release.

### D-063 The logo takes its color from the theme, and spots are weighed, not banned, beside a spot logo
2026-12-11, Brad Nagle. Amends LOGO-003 and SPOT-002; Leah reviews it with the other development decisions.
The mark is drawn in one color, and nobody picks it: the color theme’s logo role sets it (D-062), and black and white work uses the shared ink `#231f20`. Recoloring the mark by hand stays forbidden. A logo with a spot is never suggested beside the same spot as the illustration or as an image mask, since the spot would appear twice. Beside any other spot, a spot mask or a collage with a spot, the suggestions weigh against the spot logo rather than rule it out. Spots may now be the main image of a design, on their own or as a mask for a photograph, because they are vector files and keep their line at any size; they are still never stretched or redrawn. Weights, smallest sizes, clear space and logo locations are drafted in the sheet ‘Logo and spot suggestions (draft)’ in Brand Assets, for Brad to correct before they move into the repo.
Why: requests will be answered with about three designs, each a choice of image type, logo, theme and logo location. A fixed logo color would clash with most themes, and a ban on spot pairs would remove good options where a weight is enough.
Affects: `brand/visual/logo.md`, `brand/visual/spots-and-icons.md`, the request drafter’s suggestions when they are built.

### D-064 Posters and bench ads join the formats; only postcards print in black and white
2026-12-11, Brad Nagle. Narrows O-21; Leah reviews it with the other development decisions.
Two formats join the system: an 11×17in poster and a Chicago bus bench ad. Every format is in color except the postcards, printed four to a Letter sheet (D-007), which print in black and white. Posters print on a print shop’s laser printer, such as FedEx Office, so they follow the flyer’s rules: no bleed, everything inside a printer-safe margin (D-006). Bench ads are printed by the bench operator, such as Wright Advertising. The usual bench is 7×2ft (84×24in) with a safe copy area of about 82.5×22.5in, but it varies by bench, so each run is checked against that operator’s spec. Brad will mock up each format in Figma, marking what can change, and the suggestion tables follow from the mock-ups.
Why: Brad’s direction on 2026-12-11, ahead of the mock-ups; the reasons are his to add.
Affects: the Figma Templates page (Poster / Tabloid and Bench / Ad frames), `_data/request-formats.yml` and the renderers once the mock-ups exist, O-21.

### D-065 Flyer rules: black on pastel paper, a 3pt baseline grid, and a spec the template draws
2026-12-11, Brad Nagle, from his flyer mock-ups (`flyer-examples.pdf`, 14 pages). Closes O-21 and narrows D-064; Leah reviews it with the other development decisions.
Both flyers, the full Letter flyer and the 4-up (four quarter-Letter flyers to a Letter sheet), print in pure black on pastel office paper: no grays, no photographs; the only images are the plain primary logo and one spot. Type sits on a 3pt baseline grid (print only; the web keeps its 4px grid). The template in `tools/flyer/render.mjs` owns the grid, type, spacing and how the layout closes up around missing fields; a model or a person fills a short spec with the words, line breaks, spot and logo corner, and the render report checks it. New mechanics from the mock-ups: an ampersand only in titles (MECH-014), no comma at a line end (MECH-015), a one-digit day zero-padded (NAMES-003), no periods in abbreviations (NAMES-006), and ‘Free event’ (NAMES-007).
Why: Brad’s mock-ups and direction on 2026-12-11. A template that does the measuring lets a lower-effort model match a higher-effort one, since its only choices are words, breaks and placement.
Affects: `brand/formats/flyer.md` (new), `verbal/mechanics.md`, `verbal/names-and-dates.md`, `tools/flyer/`, O-21, closed: flyers print pure black. The 4-up flyer replaces the D-007 postcard: one side, and a sheet may hold up to four variations of spot and logo.

### D-066 Flyers after the first review: limits instead of stops, and the template places the art
2026-12-11, Brad Nagle, from his ratings of the round-2 test flyers (the ‘Flyer tests’ tab of the logo and spot sheet). Amends D-065; Leah reviews it with the other development decisions.
The template now sizes the spot and puts the logo near the middle of the largest open space left, instead of a corner the spec names; on the 4-up it cuts the rule through its full height wherever the spot comes near, so no thin strip is left. The hairline prints at 0.4pt (it had been rounded up to 0.75pt). On the 4-up the What line sits 18pt under the title, as on the full flyer. Each line of the place starts with a capital, a note starts with ‘Note:’, and a price says what it is for (‘$10 admission’). The title, What line and description have character limits; a flyer that runs over them is shortened and rendered, with questions for the requester, instead of stopping. A 4-up sheet varies the spot only when another spot fits the subject as well.
Why: Brad’s ratings on 2026-12-11. Three of twelve test requests produced no flyer; logos sat in corners; the spot outline left thin strips of the rule.
Affects: `brand/formats/flyer.md`, `verbal/names-and-dates.md` (NAMES-007), `tools/flyer/render.mjs`.

### D-067 Flyers after the second review: no centered art, open space split at pinches, spots tallied
2026-12-11, Brad Nagle, from his ratings of the round-3 test flyers. Amends D-066; Leah reviews it with the other development decisions.
The spot sits left or right, never centered, and is at most 85% of the image width, so no flyer is symmetrical. The template splits the open space where the spot pinches it and puts the logo in the middle of the widest part of the largest area, off the center line, with room around it that grows with the space. A spot’s season is no reason to change it; the aster stands for any flower. When no spot fits, the spec names the subject in `spot.gap`, and `tools/flyer/spot-tally.mjs` counts spots and gaps, so the aster’s use and the missing spots can be watched over time.
Why: Brad’s ratings on 2026-12-11: centered flyers felt symmetrical, logos sat at pinch points or close to the spot, and the aster may be overused.
Affects: `brand/formats/flyer.md` (FLY-008, FLY-009, the spots table), `tools/flyer/`.

### D-068 Every flyer ends with the website line
2026-12-11, Brad Nagle, from his mock-ups of the full and 4-up flyers. Amends D-065; Leah reviews it with the other development decisions.
Every flyer’s last line is ‘For more info: growgoodgardens.com’, bold, under a 0.4pt hairline. On the full flyer it goes under the note in the details column, or in the note’s place when there is none. The full flyer’s rule moves up 6pt, to 162pt above the bottom edge, so that column holds the extra line; the image area ends 18pt above it as before. The template adds the line, so a spec never carries it, but a web address for a page of its own (signing up, reserving) stays in the note. A note that no longer fits drops whole sentences, keeping access, safety and web addresses first. The website joins the claims as C-019.
Why: Brad’s direction on 2026-12-11. A flyer should send readers somewhere for more.
Affects: `brand/formats/flyer.md`, `brand/claims.md` (C-019), `tools/flyer/render.mjs`.

### D-069 The flyer note has a length limit
2026-12-11, Brad Nagle, from round 6 of the flyer tests. Amends D-068; Leah reviews it with the other development decisions.
The note is at most 100 characters on a full flyer with a description, 300 on a full flyer with no description, and 210 on the 4-up. A longer note drops whole sentences, keeping access, safety and web addresses first, and the requester is asked about what was dropped. The renderer checks the count.
Why: with the website line under it, a long note no longer fits the full flyer’s details column, and in round 6 the cut was made at render time, one sentence per run. Measured: beside a description, with two date lines, three place lines and a price, a 109-character note fits and a 120-character one does not; alone in column 4, 289 characters fit.
Affects: `brand/formats/flyer.md` (FLY-007), `tools/flyer/render.mjs`.

### D-070 The requester approves a flyer; directions are logged
2026-12-11, Brad Nagle, from the request process revisions. Amends D-047 and D-057 for flyers only; Leah reviews it with the other development decisions.
A flyer request is made in steps: what you need, then only that format’s fields, then a spot, then the read-back (G1). Only the title is needed. Each field shows its count and limit, is checked when you leave it, and offers an in-house-style version. The form can draft the fields from a description, and asks for more when the text is thin. Spots are offered by the event’s words, and only spots from FLY-008. The drafter makes three options; the requester approves one and downloads it, so G2 is retired for flyers. A note asking for three more is kept in a direction log, which admins (`ADMINS`, and every approver) read to ask for rule refinements. Leah keeps the rules, and every rule change still comes through this file. Rule, decision and asset numbers stay out of the requester’s running text; where a number shows, as in a check list or a request’s number, it sits in a small black pill. Every field is checked before the image step, with a suggestion for each, and the requester may carry on as written; when the rules still refuse something after the drafter’s fixes, the drafter asks the requester in plain words instead of failing. Postcards are off the request menu for now. Amended 2026-12-11 from the first review of the form. The second review changed how edits reach the requester: the form leaves what is typed as typed, and house style is applied at the read-back, where every edit is listed, with a spelling check, and each can be undone. The form speaks up only about what looks like a mistake: text that can’t be read, or a date that has passed (FLY-012). Field instructions are placeholders, with no formatting rules; only the title is marked, with an asterisk. Amended again 2026-12-11. Drafting help writes the flyer’s text from the requester’s notes in the house voice, rather than repeating them: the title is the event’s name, each fact goes in one field, and what the notes don’t give is asked for, never guessed. The voice rules join the brand files it and the flyer drafter read. Amended 2026-12-12.
Why: a flyer set to the flyer rules needs no second reviewer for each copy, and the log shows Leah where the rules fall short, across every request, instead of one draft at a time.
Affects: `request/`, `request-app/`, `functions/api/requests/`, `tools/flyer/draft.mjs`, `tools/draft-request.mjs`, `_data/request-formats.yml`.

### D-071 Neutral 200 is lighter
2026-12-11, Brad Nagle. Amends D-062. Keeper approval pending.
Neutral 200 changes from `#dadbd9` to `#e4e6e3`. It stays a step darker than neutral 100, as D-062 asks of the light pair. Every theme’s text roles still pass `tokens:check`. The roles, themes and the site’s neutral XX point at neutral 200, so they follow it; the site changes with the next release. The record of the old site palette in `tokens/seed/` keeps the old value.
Why: the request form’s fields and hovers sit on neutral 200, and the lighter step reads as a panel without looking gray.
Affects: `tokens/color.json`, `tokens/build/`, `_sass/gg/`, the playbook tokens page, the GG Tokens plugin and Figma variables, the site with the next release.

### D-072 Street addresses shorten the street type and direction
2026-12-11, Brad Nagle, from the request form review. Amends NAMES-006. Keeper approval pending.
A street address writes its street type and direction short, with no periods: ‘450 N Maple St, Chicago’. The request form makes the change in the place field, and lists it with the other edits before the flyers are made.
Why: NAMES-006 showed the short form but did not say to use it, so ‘Street’ went through as written.
Affects: `brand/verbal/names-and-dates.md`, `request/flyer.js`, the flyer rules copy in `request-app/flyer-guide.mjs`.

### D-073 The playbook is laid out on eight columns, in three sections, and opens on the request form
2026-12-12, Brad Nagle. Refines D-052 and LOGO-002. Keeper approval pending.
Every playbook page sits on an eight-column grid. Text, headings, lists and code take columns 2 to 5; tables, examples, swatches, themes and cards take all eight. On the request pages the form takes columns 2 to 5 and its side panel 6 to 8. On a narrow screen everything takes the full width. The nav has three sections, in this order: Request; Assets (the asset library, and every request as the Archive); and Specs (Brand, the tokens and themes on one page; Materials, the components and formats on one page; the checks; the decisions; and the direction log). The brand files belong to Specs and are linked from its landing page. Each section has a landing page and a row of its own pages; the old addresses of the merged pages forward to the new ones. The playbook’s address opens the request form, which asks for sign-in as before; the brand pages stay public (D-052). The masthead is the one-line mark, `hor-1`, in the green-dark theme’s logo color, followed by ‘| playbook’; under 640px it is the `tri` mark. The row of a section’s pages spans the whole grid, starting under the mark. The masthead and the page have side margins of 32px (space md), the same as the gap between the nav’s items, so the mark and the grid start on the same line. Pages scroll smoothly with Lenis, at the site’s version and settings, except for anyone who asks for reduced motion.
Why: Brad’s direction on 2026-12-12. Most visits are requests, and a long rule page reads better at a set measure.
Affects: `_layouts/gg-playbook.html`, `_data/playbook_nav.yml`, `playbook/playbook.scss`, `tools/build-playbook.mjs`, `index.html`, `specs/`, `assets/index.md`, `_includes/gg/wordmark.html` and its contract and styles, `brand/visual/logo.md`.

### D-074 Small type has a 20px line
2026-12-12, Brad Nagle. Amends D-026 and D-027 for the small role. Keeper approval pending.
Small type is 15/20 in both sets, down from 15/24. 20px stays on the 4px grid (TYPE-003). Body, captions and the other roles are unchanged.
Why: Brad’s direction on 2026-12-12. At 24px, short notes in small type, such as the one beside the request menu, read as loose.
Affects: `tokens/type.json`, `tokens/build/`, `_sass/gg/`, `brand/visual/typography.md`, the playbook Brand page, the GG Tokens plugin and Figma variables, the site with the next release.

### D-075 A quarter flyer sheet takes up to four spots, its cards vary, and the glove tilts
2026-12-21, Brad Nagle. Amends D-066, D-067 and D-070, for the quarter flyer except where it says both. Keeper approval pending.
The requester may choose up to four spots for a quarter flyer; the full flyer keeps one. Every chosen spot is on the sheet, and one that repeats changes sides. The template varies the cards: each spot and each logo prints from 10% smaller to 10% larger than its base size, and the logo’s place beside the spot differs on every card where the spot leaves enough open places. The logo may now go in any open place that holds it with room around it, not only the largest. The logo’s base size on a card is 54pt, close to what the template set before, and it comes down only where long text leaves little height. The spot’s base size is a little smaller than before, so that its largest card still leaves room for the logo. On both flyers the glove is rotated 15°, clockwise or counterclockwise.
Why: Brad’s direction on 2026-12-21. The four cards of a sheet read as four flyers, not one flyer repeated.
Affects: `brand/formats/flyer.md` (FLY-008, FLY-009, FLY-014, FLY-015), `request/`, `request-app/`, `tools/flyer/`, `tools/request-dev.mjs`.

### D-076 Social images: larger type, story words clear of the app’s controls, no buttons
2026-12-21, Brad Nagle. Amends D-034 for social posts and D-036 for the social templates. Keeper approval pending.
In a social image the event’s name takes the display size (119px) and its details heading 2’s (42px), at regular weight with the date in bold. On an event cover, which a phone shows smaller, the details take the lead’s size (59px). A name over 32 characters steps down to heading 1’s size, and a cover’s details to 42px when they are over 130 characters or the name is over 24. In a story, the logo and words sit at the top and the art runs below them, so the words stay out of the top 14%, the bottom 35% and 6% of each side; Meta asks for that in story ads, and these templates use it for every story. The cover’s art is 800px wide, down from 1040px, to make room for the words. No social image has a button: nothing in an image can be tapped, so the caption carries the call to action.
Why: details were 21px, about 8px on a phone, and a story’s words sat where the app may cover them. Sizes stay on the type scale (TYPE-002).
Affects: `_sass/gg/_formats.scss`, `_includes/gg/event-details.html` and its contract, `_data/request-formats.yml`, the playbook’s format pages, `tools/preflight.mjs`, `checks/preflight.md`, `formats/social.md` when it is written. The Figma templates are not changed (D-036); a person updates them to match.

### D-077 Social media images are one request, with a title, details and one picture
2026-12-21, Brad Nagle. Amends D-058, D-070 and D-076 for social images. Keeper approval pending.
The request menu has one entry, social media images, in place of the feed post, story and event cover. It makes a post and a story, and a Facebook event banner when the requester ticks it, because not every post is about an event. The requester gives a title of up to 60 characters, and optional details of up to 160: for an event, the date and time, then the place. The post and the banner show only the title; the story shows the title and the details. The picture is an approved photo or illustration, renders included (D-024), whole or cut to the shape of a spot. With no image it is a spot, or else the logo. (The shapes changed in D-080.) No logo is added beside another picture. The older three formats stay for requests already made, off the menu. The layout, the type sizes and the plain neutral surface are provisional: Brad is supplying examples for layout, text, images and color.
Why: Brad’s direction on 2026-12-21. The post’s caption and Facebook’s event page carry the details; a story has no caption, so it carries them itself.
Affects: `_data/request-formats.yml`, `_data/components/social-image.yml`, `_includes/gg/social-image.html`, `_sass/gg/_formats.scss`, `tools/draft-request.mjs`, `tools/build-playbook.mjs`, `request/`, `request-app/app.mjs`, the playbook’s format pages, `brand/formats/social.md` when it is written.

### D-078 A post and a story carry a small one-line logo
2026-12-21, Brad Nagle. Amends D-077 and LOGO-002. Keeper approval pending.
A social post and a story show the one-line mark, `hor-1`, above the title, 416px wide, whenever the picture is an image or a spot. When the logo is the picture, it is not repeated. The event banner has no logo. The place is provisional, with the rest of the layout, until Brad’s examples are in.
Why: an image that is saved and posted again, or shared as a screenshot, loses the account’s name and picture, so the image has to say whose it is. An event is mostly shared as the event itself, with its own details. The one-line mark reads at about 150px wide on a phone; the primary mark, a circle, does not at a similar height.
Affects: `brand/visual/logo.md` (LOGO-002), `_data/request-formats.yml`, `_data/components/social-image.yml`, `_data/components/wordmark.yml`, `_includes/gg/social-image.html`, `_sass/gg/_formats.scss`, `tools/draft-request.mjs`.

### D-079 The requester chooses a post, a story or both
2026-12-21, Brad Nagle. Amends D-077. Keeper approval pending.
The social media images request opens with what to make: a post, a story and a Facebook event banner, each a checkbox with a line on what it is for. The post and the story start ticked, the banner does not, and at least one is needed. The details are asked for only with a story, the one image that shows them.
Why: a post and a story do different jobs. A post reaches further and stays on the profile, so it announces; a story reaches mostly followers and is gone after a day, so it reminds. Not every piece of content needs both.
Affects: `_data/request-formats.yml`, `request/`, `request-app/app.mjs`, `tools/draft-request.mjs`, `playbook/playbook.scss`.

### D-080 A spot’s own ink cuts the image, and the requester places the image in it
2026-12-21, Brad Nagle. Amends D-077. Keeper approval pending.
An image cut to a spot shows through the spot’s ink, and every gap in the drawing stays open: the bird’s eyes, the leaf’s veins, the aster’s center. This replaces the filled silhouettes of D-077, and their files are gone. Once an image and a shape are chosen, the form shows the image inside the shape. The requester drags it to move it, and drags a corner, pinches or uses a slider to resize it, from just filling the shape to four times that. Buttons and keys do the same. The image can’t be moved or shrunk so far that part of the shape is empty. One place serves the post, the story and the banner. An alert shows when the image would be shown larger than its real size on any of the images being made (D-054), with the largest size that stays sharp. It warns and does not block; preflight checks the finished files.
Why: Brad’s direction on 2026-12-21. The gaps are what make a drawing read as a bird and not a blob, and the middle of an image is not always its subject.
Affects: `request/crop.js`, `request/cropper.js`, `request/app.js`, `request/lib.js`, `request-app/app.mjs`, `_data/request-formats.yml`, `_data/components/social-image.yml`, `_includes/gg/social-image.html`, `_sass/gg/_formats.scss`, `playbook/playbook.scss`, `tools/draft-request.mjs`, `tools/preflight.mjs`.

### D-081 Three colors change: green 100, green 500 and gold 500
2026-12-22, Brad Nagle. Refines D-062. Keeper approval pending.
Green 500 goes from `#2d6431` to `#1f612e`. Gold 500 goes from `#70572f` to `#614b1b`. Green 100 goes from `#d8f0db` to `#d8eddd`. Nothing else in the ramp moves, and the roles and themes keep pointing at the same levels, so links, buttons, the green and gold accents, the pale green sections and the green and gold themes change with them. The seed files and the two reference pages keep the old values, as a record of where the ramp came from.
Why: Brad’s direction on 2026-12-22.
Affects: `tokens/color.json`, `tokens/build/`, the theme’s token Sass, the GG Tokens plugin and the Figma variables, the playbook brand page, the site with the next release.

### D-082 The social post has its layout: one ink, four shapes, eleven color pairs
2026-12-22, Brad Nagle. Amends D-077, D-078 and D-080. Keeper approval pending.
A post is 1080×1350px, with its text at the top or the bottom. The text block is 960px wide: the one-line logo, 30px of space, a 4px rule, then the title in Alegreya Sans Bold at 104px on 98px lines, its first baseline 97px below the rule. At the top, the logo starts 45px down. At the bottom, the last baseline is 60px from the edge. A title takes up to three lines, and the picture area is 990px, 890px or 790px tall for one, two or three of them. The picture is one of three things: a photo or render cut to a shape (step, wave, stack or pebble, each drawn at the three heights); a spot, filling 95% of the area’s width or height, whichever comes first; or the primary mark at 95% of the width, and then the one-line logo is left out and the rule moves to 45px. Logo, rule, title and spot share one ink on one ground, from eleven color pairs, each at least 4.5:1. The form shows three designs, drawn as they will come out, with three more at a time on request, and suggests a spot from the title. A story and an event banner keep their layout for now, and take the post’s color pair and shape. An image is no longer cut to a spot’s drawing, or shown whole.
Why: Brad’s specification on 2026-12-22, with the shapes and the color sheet. The heights run from tall to short as the title grows, because that is the only way they fit the frame. Red uses red 400 with red 100: red 300 on red 100 is 2.8:1, too low to read.
Affects: `tokens/pairs.json`, `tokens/build/`, `assets/shapes/`, `_includes/gg/social-image.html`, `_sass/gg/`, `_data/components/social-image.yml`, `_data/request-formats.yml`, `request/`, `request-app/app.mjs`, `tools/draft-request.mjs`, `tools/preflight.mjs`, `tools/build-tokens.mjs`, `tools/check-tokens.mjs`, `checks/preflight.md`, `brand/visual/logo.md` (LOGO-002, LOGO-003), `brand/visual/imagery.md` (IMG-004), `brand/visual/spots-and-icons.md` (SPOT-002).
