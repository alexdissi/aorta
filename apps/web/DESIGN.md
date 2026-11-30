---
name: Aorta
description: Google Health data read as one morning decision, then depth by section, on a warm black ground.
colors:
  warm-black: "#0c0b0d"
  sidebar-black: "#100f11"
  card-black: "#141215"
  popover-black: "#1a181b"
  tabbar-black: "#151317"
  bone: "#f4efee"
  ash: "#9a949b"
  sidebar-ash: "#c9c3c8"
  hairline: "rgb(255 255 255 / 8%)"
  brand-coral: "#ff2e63"
  brand-peach: "#ff9a6b"
  action-coral: "#ff4f6d"
  ring-coral: "#ff6b6b"
  recovery-good: "#34d399"
  recovery-mid: "#f5b544"
  recovery-low: "#ff4d6d"
  sleep-periwinkle: "#8f9bff"
  stage-deep: "#4f46e5"
  stage-rem: "#b49cff"
  stage-light: "#5b6aa8"
  stage-awake: "#ffb38a"
  trend-hrv: "#2dd4bf"
  trend-rhr: "#f472b6"
  trend-resp: "#38bdf8"
  trend-spo2: "#a3e635"
  trend-temp: "#e7e2e1"
typography:
  display:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 250
    lineHeight: 0.9
    letterSpacing: "-0.04em"
    fontFeature: "\"tnum\", \"ss01\", \"cv11\""
  verdict:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "52px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 600
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  metric:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 500
    letterSpacing: "-0.02em"
    fontFeature: "\"tnum\""
  body:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  micro:
    fontFamily: "Geist Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 400
rounded:
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  full: "9999px"
spacing:
  row: "14px"
  block: "40px"
  section: "48px"
  column-gap: "64px"
  page-x-mobile: "20px"
  page-x-tablet: "32px"
  page-x-desktop: "48px"
components:
  nav-item:
    textColor: "{colors.sidebar-ash}"
    rounded: "{rounded.lg}"
    padding: "7px 10px"
    typography: "{typography.body}"
  nav-item-active:
    backgroundColor: "rgb(255 255 255 / 6%)"
    textColor: "{colors.bone}"
    rounded: "{rounded.lg}"
    padding: "7px 10px"
  button-primary:
    backgroundColor: "{colors.action-coral}"
    textColor: "#ffffff"
    rounded: "{rounded.lg}"
    height: "32px"
    padding: "0 11px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.bone}"
    rounded: "{rounded.lg}"
    height: "32px"
  tooltip:
    backgroundColor: "{colors.popover-black}"
    textColor: "{colors.bone}"
    rounded: "{rounded.lg}"
    padding: "6px 10px"
  day-strip-cell-selected:
    backgroundColor: "rgb(255 255 255 / 7%)"
    rounded: "{rounded.xl}"
    width: "36px"
  mobile-tab-bar:
    backgroundColor: "{colors.tabbar-black}"
    rounded: "{rounded.2xl}"
    padding: "6px 4px"
---

# Design System: Aorta

## Overview

**Creative North Star: "The Morning Verdict"**

Aorta is a dark, warm, quiet reading surface where each screen opens on one decision (push or rest, how much effort, when to sleep) and then explains it. The ground is a warm near-black, not a neutral grey; structure comes from 8% hairlines and generous vertical rhythm rather than boxes. There is no card grid: sections are stacked bands separated by a single top rule, and lists are divided rows.

Numbers carry the voice. Scores are set in thin (250) tabular Geist at very large sizes, colored by what they mean: recovery in its green / amber / coral semantic, sleep in periwinkle, effort in solid peach. Colour is information, never decoration; every hue on screen maps to one metric or one state. The craft bar is WHOOP, Oura and Bevel: dials, a day strip, contributor bars against the user's own normal range.

The brand gradient (coral to peach) belongs to the Aorta mark alone. Inside the product, brand colour shows up only as the selection signal: the peach active navigation icon, the coral selection highlight, focus ring and primary action.

**Key Characteristics:**
- Warm black ground (#0c0b0d) with a slightly darker sidebar (#100f11); hairlines, not boxes.
- Thin tabular display numerals for scores; semibold tight-tracked headings for words.
- One hue per metric; recovery uses a three-step green / amber / coral scale at 67 and 34.
- Sections stacked with a top hairline, never wrapped in cards.
- Target ranges drawn inside the track as a tinted segment with two ticks.

## Colors

A warm near-black canvas carrying a small, strictly assigned set of metric hues; brand colour is reserved for selection.

### Primary
- **Brand Coral** (brand-coral): the start of the Aorta mark gradient. Lives in the logo mark only.
- **Brand Peach** (brand-peach): end of the logo gradient and the effort hue. Solid peach fills the effort dial, effort bars in the load chart, the effort track, workout icons and the active navigation icon (sidebar and mobile tab bar).
- **Action Coral** (action-coral): the primary button fill and the selection colour family (text selection at 35% alpha). **Ring Coral** (ring-coral) is the focus outline.

### Secondary (semantic and metric hues)
- **Recovery Good / Mid / Low** (recovery-good, recovery-mid, recovery-low): recovery score at >= 67, >= 34, below 34. Also the status tones for contributors, signals, the training-load gauge zones, workout HR zone bars and longevity deltas. Mid doubles as the "Demo" badge tint (12% fill).
- **Sleep Periwinkle** (sleep-periwinkle): sleep score dial, bedtime numeral, moon icon, sleep goal line, day-strip bars on sleep metrics.
- **Sleep Stages** (stage-deep, stage-rem, stage-light, stage-awake): hypnogram blocks, stacked night bars and stage rows, always in this assignment.
- **Recovery Trends** (trend-hrv teal, trend-rhr pink, trend-resp sky, trend-spo2 lime, trend-temp warm white): one line colour per vital in the Recovery trend charts, with an 18% to 0% area fill under the line.

### Neutral
- **Warm Black** (warm-black): page background; also the ring that seats meter knobs and chart dots.
- **Sidebar Black** (sidebar-black): desktop sidebar ground, one step darker than the page.
- **Card / Popover / Tab-bar Black** (card-black, popover-black, tabbar-black): raised surfaces only (tooltips, menus, the floating mobile tab bar).
- **Bone** (bone): primary text. Secondary text steps down via 80% / 70% / 90% bone alpha.
- **Ash** (ash): muted text for labels, hints, axis ticks and captions. **Sidebar Ash** (sidebar-ash) for inactive nav items.
- **Hairline** (hairline): every border and divider. Track backgrounds use white at 5-7%; target-range segments white at 12%; range ticks white at 60%.

### Named Rules
**The Meaning-Only Hue Rule.** Every coloured pixel maps to a metric or a state. A new surface reuses the metric's existing hue; it never introduces an accent for emphasis.

**The Gradient-Is-The-Logo Rule.** The coral to peach gradient appears only in the Aorta mark. Effort and every in-product fill are solid.

**The Brand-Marks-Selection Rule.** Brand coral / peach inside the product marks what is selected or focused (active nav icon, selection, focus ring, primary action), plus effort's own peach. It is not used for headings, borders or backgrounds.

### Themes

Dark is the default world; a light theme mirrors it (Settings → Display: Auto / Light / Dark, stored per device in `localStorage` as `pulse-theme`, Auto follows `prefers-color-scheme`). Every neutral tint is drawn from the `ink` token (`--ink`: white in dark, #17151a in light), never a literal white. Light values: background #f7f5f3, card #ffffff, sidebar #efece9, foreground #17151a, muted #6b6570. Data hues deepen in light for contrast: good #0f9f68, mid #c98a0b, low #e0294f, sleep #5563e8, effort #f0712f, deep #3b33c4, REM #8b6cf0, light stage #8a98dc, awake #f08a55. The Aorta sign-in panel (gradient and Claude window) is identical in both themes.

## Typography

**Display Font:** Geist Variable (with ui-sans-serif, system-ui)
**Body Font:** Geist Variable
**Label/Mono Font:** Geist Mono Variable for code only; numbers stay in Geist with tabular figures.

**Character:** One family, split by weight: hairline-thin numerals for measurements, semibold tightly tracked words for headings. Stylistic sets ss01 and cv11 are on globally.

### Hierarchy
- **Display** (250, 56px for bedtime, 72px pace, 96px effort, 112px Aorta Age, 30cqw inside dials; line-height 0.9; -0.04em; tabular): every hero measurement. Coloured by its metric.
- **Verdict** (600, 40px mobile / 52px desktop, 1.05, -0.035em): the one-line decision on Today, coloured by recovery tone.
- **Headline** (600, 28px / 32px, -0.025em): page titles, followed by a 14px ash date line.
- **Title** (600, 17px, -0.01em): section and column headings; optional 13px ash hint beneath.
- **Metric** (500, 22px, -0.02em, tabular): secondary numbers in facts and trend headers.
- **Body** (400, 15px rows / 17px lede at 80% bone, relaxed leading, 44-52ch max): verdict explanation, list row labels.
- **Label** (400, 13px, ash): field labels, captions, hints. 12px for status and detail lines.
- **Micro** (400, 10-11px, ash): chart axis ticks, day-strip weekday letters (uppercase single letters), sidebar group labels (11px, sentence case).

### Named Rules
**The Thin Number Rule.** A hero measurement is weight 250 with tabular figures and -0.04em tracking; words are never set that thin.

**The Tabular Rule.** Every number that can change (values, durations, dates, axis labels) uses tabular figures so columns and live updates do not jitter.

## Layout

Desktop is a two-column shell: a sticky 248px sidebar and a content column capped at 1180px with 48px side padding (32px tablet, 20px mobile) and 40px top padding. Below lg the sidebar disappears for a blurred sticky top bar and a floating bottom tab bar inset 12px from the edges, and content gets 144px bottom clearance.

Pages open with the page title, then (on day-scoped pages) the 21-day strip, then a two-column hero (roughly 1.15fr / 1fr, 64px column gap) that collapses to one column. Depth follows as stacked sections: 48px above, a hairline, 28px below the rule, 20px under the section heading. Lists are divided rows with 14-16px vertical padding. Settings content is held to 560px.

**The Decision-First Rule.** The first viewport of a day page states the decision and its why (verdict, dials, effort track, contributors); history and charts sit below in sections.

## Elevation & Depth

Flat by default. Depth is tonal: page #0c0b0d, sidebar one step darker, popovers and tab bar one step lighter, all separated by 8% hairlines. Shadows exist only on surfaces that float over content.

### Shadow Vocabulary
- **Tooltip** (`box-shadow: 0 8px 24px rgb(0 0 0 / 45%)`): chart hover tooltips.
- **Floating tab bar** (`box-shadow: 0 12px 40px rgb(0 0 0 / 55%)`): the mobile bottom navigation.

### Named Rules
**The Hairline-Not-Box Rule.** Content groups are separated by a 1px rule at 8% white, never by a filled or shadowed card. A shadow means "this floats over the page".

## Shapes

Soft, small radii from a 10px base: 8px for small controls, 10px for nav items, buttons, inputs and tooltips, 14px for day-strip cells, 18px for the mobile tab bar. Every data track, bar end, stroke cap and status dot is fully round. Calendar heatmap cells use 5px. Dials are 9px round-capped arcs over a 7% white base ring.

## Components

### Buttons
Restrained, coss ui based.
- **Shape:** gently rounded (10px), 32px high on desktop, 36px on touch.
- **Primary:** action coral fill, white text, faint inner top highlight.
- **Hover / Focus:** 90% fill on hover; 2px ring-coral focus ring with offset.
- **Ghost / Outline / Secondary / Destructive:** ghost is transparent with a 5% white hover; outline uses the input border on a 32% input fill; destructive outline tints coral on hover.

### Chips
- **Range picker:** a segmented control (small) for 7 / 30 / 90-day ranges, tabular labels.
- **Demo badge:** 10px medium text in recovery-mid on a 12% mid fill, 8px radius.

### Inputs / Fields
- **Style:** coss ui input on the 9% white input border; numeric, time and date fields are tabular and right-sized (112-176px). Settings rows pair a 14px medium label and 13px ash hint with the control, rows divided by hairlines.
- **Focus:** coral ring.

### Navigation
- **Sidebar:** logo tile (32px, 10px radius, #16131a with a 6% ring) and wordmark; two sections, Health (Today, Sleep, Recovery, Activity, Longevity) and Settings (Goals, Profile, Language and units, Account), each under an 11px ash group label. Items are 14px with an 18px line icon at 1.75 stroke. Inactive: sidebar ash, icon at 70%. Hover: 3% white fill. Active: 6% white fill, bone text, peach icon. Sync status and the user sit at the bottom above a hairline.
- **Mobile:** sticky top bar (85% warm black, backdrop blur) with mark, sync and avatar linking to a Settings index; floating bottom tab bar with the five Health routes, 10px labels, active icon peach at 2 stroke.

### Day Strip (signature)
Twenty-one day cells in a horizontally snapping row. Each cell is a 8px-wide rounded bar (height scaled to the metric, up to 44px) over a weekday letter and a tabular day number. Unselected bars sit at 55% opacity; the selected cell gets a 7% white fill and full-opacity bar. Bar colour follows the page metric (recovery tone, sleep periwinkle, effort peach).

### Dial (signature)
A round-capped ring that draws in over 0.9s, thin display numeral centred at 30% of its width in the metric colour, caption below (13px medium label, 12px ash sub). Used in threes on Today: recovery, sleep, effort.

### Target Track (signature)
An 8px fully round track (6% white). The user's target range is a 12% white segment marked by two 2px ticks at 60% white, drawn inside the track; the value fill is a solid metric colour (peach for effort). Stage rows reuse the same construction for typical stage durations.

### Contributor Row (signature)
Label left, tabular value and coloured status word right, a 3px fill bar beneath in the status tone, a 12px ash detail line ("vs your normal"). Rows divided by hairlines.

### Charts
SVG, hairline gridlines at 5% white, 10px ash ticks, round caps and joins. Trend lines are 1.75px over an 18% to 0% area fill, with the personal normal range as a 4.5% white band and its bounds labelled at the right, mean as a 2-4 dashed line. Hover dims non-hovered marks to 30-42% and shows a popover tooltip.

## Do's and Don'ts

### Do:
- **Do** open every day page on the decision (verdict, dials, target track) and put history below.
- **Do** set hero measurements in Geist 250 with tabular figures and colour them by their metric.
- **Do** separate sections with a top hairline (8% white) and 48px of space, and lists with divided rows.
- **Do** draw a target or normal range inside the track as a 12% white segment with two 60% white ticks.
- **Do** use the assigned hue for each metric: recovery tone scale, sleep periwinkle, effort solid peach, stage colours, the five recovery trend hues.
- **Do** mark the active navigation item with the peach icon on a 6% white fill.
- **Do** end estimate-bearing pages with the 12px ash "estimates, not medical advice" line.

### Don't:
- **Don't** build a card-grid dashboard; the user rejected it as "UI slop".
- **Don't** use the coral to peach gradient anywhere but the Aorta mark; effort is solid peach.
- **Don't** introduce a new accent for emphasis; brand colour inside the app marks selection, focus, the primary action and effort only.
- **Don't** wrap sections or charts in filled or shadowed boxes; shadows are for tooltips and the floating tab bar.
- **Don't** set numbers in proportional figures or words in the thin display weight.
