# Changelog

## 1.17.0 - 2027-01-01

### Features
- **`animations: false`**: stops everything that moves in one card, its animations and its transitions, and keeps its states and its buttons. In YAML and in the visual editor, for the full card and the mini card. Nothing changes without it, and the reduced motion setting of the system still stops them everywhere.

### Performance
- The JavaScript files of the release are minified: they are about a quarter smaller, so dashboards download and read them faster. Nothing else changes.

## 1.16.0 - 2026-12-30

### Features
- **Overview in a room of House Card**: the model each device is drawn as can be chosen in the visual editor of House Card, among the pictures of this card.

## 1.15.1 - 2026-12-29

### Fixes
- **Overview in a room of House Card** (`fold`): a single device has the same header as several, with its state, its name and the fold button, instead of a header of its own beside the others. Nothing changes without `fold`.

## 1.15.0 - 2026-12-29

### Features
- **`fold`**: the overview folds on its header, with the button of the mini cards. `auto` unfolds it when a lock is unlocked. House Card (1.12.0 or later) uses it for the open rooms; nothing changes without it.

## 1.14.1 - 2026-12-29

### Fixes
- **Overview on a phone**: the only button of a tile is round, as on a wide screen, no longer stretched over its width.

## 1.14.0 - 2026-12-29

### Features
- **Smart Lock Overview** (`custom:smartlock-overview-card`): the locks of a room (`area`), of a list (`entities`) or of the whole home, one illustrated tile each, what is not locked first. A tile's button locks at once and unlocks on a second tap; a tap on the rest unfolds the full card under its row.
- Its header is illustrated like the other cards' (`illustration: false` for the plain one), with how many locks are not locked and **Lock all**, which leaves a lock whose door is open alone.
- A room with a **single lock** gets that lock's own header, with its button, rather than a list of one.
- Its visual editor lists the locks: drag them in the order you want, tap a picture to choose another one, hide one with its eye.
- The page never jumps: a card unfolds under the row of its tile, and the tiles keep their places for a minute after they moved or the card was touched (ten seconds for a new alert).

## 1.13.0 - 2026-12-28

### Features
- **`room_type`**: choose the room around the door of the illustrated header, in YAML or in the visual editor: `none` for a plain wall, or one of 26 rooms (garage, laundry, veranda…) with its walls, its floor and its furniture. Without it, the entrance as before.


## 1.12.10 - 2026-12-27

### Fixes
- **Icon**: the card has its own icon in the Updates tab of System Hub, instead of the generic one.

## 1.12.9 - 2026-12-27

### Fixes
- With the classic header (`illustration: false`), a page scrolled to its end no longer moves up when the card is drawn again.

## 1.12.8 - 2026-12-10

### Fixes
- **The cards no longer stay in English on the first opening of the app**: only English ships in the bundle, every other language is fetched when a card first needs it, and the cards are redrawn once it is in. That redraw only reached the cards attached to the page, while Home Assistant builds a view's cards and gives them their state before attaching them (one by one in the masonry view, and a cached view keeps them detached): a card drawn in English meanwhile kept English until the page was reloaded. Every card and visual editor configured so far is now redrawn, attached or not; the visual editor sets its labels and lists again once the translations are in; the language picked in Home Assistant's profile is fetched at start-up even when the page does not show it yet; and a language file that fails to load (a cold start, a network hiccup) is fetched again a few times, with a growing delay.
- **Buttons follow the ha-* charter**: no filled face any more — an outline on a see-through face, the useful action outlined in the accent color with its icon in that color, the hover tinted; the buttons keep their size.

## 1.12.7 - 2026-12-10

### Fixes
- Status pill: placed again whenever the card's width changes, even by a fraction of a pixel. The width was rounded, so a card crossing a CSS breakpoint by a quarter of a pixel kept the old placement, the title cut beside the pill.
- Status pill: a title cut by less than a pixel is now seen — its whole width is measured from its text (fractional), not from the whole-pixel scroll and client widths.

## 1.12.6 - 2026-11-27

### Fixes
- Idle states use the theme's secondary text colour (`--secondary-text-color`), like every ha-* card.

## 1.12.5 - 2026-11-24

### Maintenance
- The card source is split into ES modules: `src/` (entry `src/index.js`), cut at its sections, with the translations in one file per language (`i18n/<lang>.js`). `scripts/bundle.mjs` concatenates them back, in their original order, into the same single file and per-language files as before; the tests evaluate that bundle.

## 1.12.4 - 2026-11-22

### Performance
- Card picker: the previews are back (`preview: true`), and light. Each card's preview is drawn only once it scrolls into view of Home Assistant's card picker, which otherwise builds the preview of every card at once: until then it holds Home Assistant's state (no render, no history request, no animation). On a dashboard or in the card editor the card is drawn as before.

## 1.12.3 - 2026-11-22

### Performance
- Card picker: the cards no longer ask Home Assistant for a live preview (`preview: false` in `window.customCards`). The picker drew every card at once (history requests, animations), which made the list slow to open; it now shows each card's description instead.

## 1.12.2 - 2026-11-20

### Fixes
- Lock card and mini card: a state update no longer rebuilds the card's content. The nodes are updated in place (text, attributes, classes), so the card keeps its height, its picture and its animations from one update to the next. Before, each update (and the one-minute "changed … ago" refresh) rewrote the whole card: the status pill was measured before Home Assistant's `<ha-card>` had laid out its new content and went under the subtitle (the card without illustration grew by 10 px), and the sections view reflowed, which made the page move by itself.
- Code popup: a code format from the integration longer than 256 characters is not run as a regular expression (no pathological pattern to backtrack on); any non-empty code is sent, as with an invalid format.

### Performance
- No `entity` configured: the first lock is found again without scanning every state of Home Assistant on each update — the lock list is kept while the entity registry and the number of states stay the same.

## 1.12.1 - 2026-11-18

### Fixes
- Illustrated header: `auto` now follows the Home Assistant theme alone — a light theme keeps the day picture after sunset, a dark theme still shows the night one.

## 1.12.0 - 2026-11-17

### Features
- **Illustrated header** on the full and the mini card (90 px): the inside of the entrance door, with the card's own lock picture (per model, animated) drawn big and centred on the door, a plant, a light switch and a key hook beside it, and a floor strip under the whole width. The name and the state sit on the wall at the left, next to the 40 px mdi state icon, which always shows the state color (green locked, amber unlocked, blue while moving, red jammed, grey unknown). The picture follows the lock state (locked, unlocked, open, jammed, locking / unlocking / opening animations).
- Day and night pictures: night when `sun.sun` is below the horizon or Home Assistant is in dark mode; `illustration_theme: day | night` forces one. `illustration: false` keeps the classic header (and, on the mini card, the model picture as the icon). Both options are in the visual editors of both cards.
- Mini card: battery and buttons under the banner, the detail button on it. On narrow cards (300 px or less) the door gives its room to the name and the state; the full card then shows the lock picture in its body.
- Full card: the lock's state is no longer repeated big under the header (it is in the status pill); locked or unlocked, the big line is the door sensor (closed / open), and jammed, moving, open or unavailable stay big. The door is said once: the banner sub-line keeps the last change.
- The status pill (the lock's state, in the icon's colour) sits on the title row right after the name only when the whole name and its whole word fit there (measured, in every language); otherwise on its own line under the detail (then kept to one line), and only its dot when even that does not fit in the banner above the floor or beside the door, or on a card 200 px wide or less; the state is then written big under the header. The same rule on the classic header.

## 1.11.0 - 2026-11-15

### Features
- **Compact mini card icon**: the compact mini card now shows the model lock picture (animated, in the state colour) as its header icon instead of the mdi state badge — the picture is kept at every width, shrinking to the icon slot on narrow cards rather than dropping. Set `show_picture: false` to fall back to the mdi badge.

## 1.10.2 - 2026-11-14

### Fixes
- Mini card visual editor: it now offers the full card's options that its detail view uses (details, settings and activity sections, folded sections), not only the detail button and the confirmations.
- README: `code` is YAML only (the visual editor keeps it), as it is stored in clear text.

## 1.10.1 - 2026-11-13

### Fixes
- Folding back on a tap elsewhere now works on iOS (Safari and the companion app): a tap on something that is not clickable sent no click to the page, so the detailed view of the mini card, the unfolded sections and the popup stayed open. The press and the release are caught instead; a slider dragged out of the card and a scroll do not fold anything.
- Leaving the card (another dashboard view, a conditional card hidden) brings it back in its default state.
- Clicks lost under an update: Home Assistant updates the card several times a second, and an update that rewrote the card between the press and the release replaced the element pressed, so that the click landed on the card itself and did nothing. The card is no longer rewritten while a press is in progress; the pending update is drawn at the click, or right after the release.
- Focus ring after a mouse click: the focus was put back on the clicked element after each update, which drew the focus ring. It is now kept across updates only for the keyboard (and in a text field).

## 1.10.0 - 2026-11-12

### Features
- `show_title` and `show_subtitle` options (also in the visual editor) hide the header's title and its subtitle, separately, for a card placed under a section heading of its own (asked in juju35/ha-vehicle-card#72).

## 1.9.1 - 2026-11-09

### Maintenance
- No code change: released again to check the installation from the Marketplace.

## 1.9.0 - 2026-11-09

### Features
- Auto-lock countdown: while the lock is unlocked, both cards show *Locks again in m:ss* (full card: a line under the door; mini card: the sub-line detail), ticking every second. The delay comes from `auto_lock_delay` (seconds, new editor field) or from the device's auto-lock delay entity (`number` in s or min), and the countdown only shows while the device's auto-lock switch, when it has one, is on. Nothing counts once the delay is past.

## 1.8.1 - 2026-11-09

### Fixes
- Translations: the cards are defined once the page's language file has arrived (at most 1.5 s; Home Assistant builds a card when its element gets defined), so the first render is already translated instead of English then redrawn; until a language file is in, a missing text reads the English one wherever the card has no fallback of its own.

## 1.8.0 - 2026-11-09

### Performance
- **Translations load on demand**: the bundle keeps English only (150 KB → 91 KB) and each other language is its own `smartlock-card.i18n.<lang>.js` file next to it, fetched the first time a card needs it. Home Assistant loads every dashboard resource on every dashboard, so each page used to download and parse all 22 languages to use one. Until a language file has arrived (a few milliseconds), texts fall back to English, and the cards redraw once it is there.

### Maintenance
- Build: `scripts/i18n-split.mjs` splits the built bundle and rebuilds every table from the split files to check them (the build fails on any difference); `src/` keeps every language as before.
- Release: every file of `dist/` is attached. Manual installation copies the translation files too.

## 1.7.1

_2026-11-08_

### Fixes
- Mini card: the warnings (door open while unlocked, unlocked for too long) are also given in words to screen readers, not by color only.
- Mini card: the 40 px state badge stays on narrow cards (6 columns of a phone); it shares the name's line so that the state word keeps the width of the card.

### Documentation
- README: `unlocked_alert` counts from the lock's last change, which Home Assistant resets on restart.

## 1.7.0

_2026-11-07_

### Added
- New `unlocked_alert` option (minutes, also in the visual editor): once the lock has stayed unlocked longer than that, the full card shows a warning line and the mini card shows its detail in the warning color.
- The mini card shows the 40 px state icon at the left, like the other ha-* mini cards, and its detail button sits at the top right; the header icon is no longer shrunk on narrow cards.
- Both cards let a Sections view size their height to their content (`rows: auto`).

### Fixes
- A lock in the `unknown` state (integration restarted, lock not polled yet) keeps its Lock / Unlock buttons; they are hidden only when the lock is unavailable.

## 1.6.0

_2026-11-07_

### Added
- When the door is open while the lock is unlocked or unlatched, the full card shows a warning line under the door line and the mini card shows "Door open" in the warning color.

## 1.5.9

### Documentation
- README: images and links use absolute URLs, so the screenshots, icons, badges and links display in HACS (relative paths broke there).
- README: screenshots get a display size, so cards no longer show oversized in HACS and on GitHub.

## 1.5.8

_2026-11-04_

### Added
- Added Romanian, Danish, Swedish, Bulgarian, Russian, Ukrainian, Hungarian, Slovak, Czech, Slovenian, Latvian and Greek translations: the cards and the visual editor are available in Romanian (`language: ro`), Danish (`da`), Swedish (`sv`), Bulgarian (`bg`), Russian (`ru`), Ukrainian (`uk`), Hungarian (`hu`), Slovak (`sk`), Czech (`cs`), Slovenian (`sl`), Latvian (`lv`) and Greek (`el`), picked automatically from the Home Assistant language.
- A keypad named `tastatura`, `knappsats`, `klaviatura`, `billentyuzet`, `klavesnica`, `klavesnice`, `tipkovnica` or `pliktrologio` in its entity id is recognised as the keypad.

## 1.5.7

_2026-11-01_

### Fixes
- Full card at its narrowest (6 columns): the lock name is no longer squeezed to a few letters by the state chip. The chip now gives way first and, on a narrow card, shows only its colored dot (the state stays written in big under the header and is read by screen readers); from 9 columns of a phone (about 235 px) it shows its whole text again.
- The header state chip is aligned with the lock name instead of floating between the name and the "Locked 5 minutes ago" line.
- Mini card on phones and at 6 columns: the state ("Zablokowany", "Vergrendeld"…) is no longer cut in Polish, Dutch, German, Italian, Portuguese or Serbian. The "… ago" detail after it is shortened first, and the Open button moves behind the detail button on narrow cards.
- State texts are readable in the light theme: "Unlocked", "Locked", "Locking", the door-open line and the highlighted button labels now reach a 4.5:1 contrast (orange text was 1.8:1 on white); dots, icons and bars keep the state colors.
- Keyboard: the picture, the battery and door lines, the alerts, the Details tiles, the Activity rows and the mini card name and state line can now be reached with Tab and opened with Enter / Space, with a visible focus ring; the focus stays in place when the card updates or a section is folded. Settings switches tell screen readers whether they are on.
- Activity: after a failed logbook read (connection lost), folding and unfolding the section tries again instead of showing the error until the lock changes.
- Visual editor: picture options are hidden when the picture is off, and the Open and confirmation options when the buttons are off.
- Transitions are turned off when the system asks for reduced motion.
- Phones, 6 columns (about 156-178 px): the full card puts its picture above the state, so the state word ("Zablokowany", "Odblokowany") is no longer broken every few letters and the battery value is no longer cut; the mini card stacks its buttons under the detail button so its state stays whole, and the detail button of the zoomed-in mini card no longer sticks out of the card.
- Cards placed in layout-card, a button-card or a grid column sized to its content no longer shrink to a thin strip, and two cards side by side in a grid or horizontal stack still share the row on a phone instead of overflowing it.
- Pressing Enter on the mini card's detail button no longer scrolls the page back to the card.

## 1.5.6

_2026-11-01_

### Added
- Added Italian, Dutch, European Portuguese and Polish translations: the cards and the visual editor are available in Italian (`language: it`), Dutch (`nl`), European Portuguese (`pt`, also used when Home Assistant is set to Brazilian Portuguese) and Polish (`pl`), picked automatically from the Home Assistant language.
- A keypad named `tastierino`, `toetsenbord` or `klawiatura` in its entity id is recognised as the keypad.

## 1.5.5

_2026-11-01_

### Added
- Added Serbian (Cyrillic and Latin) translations: the cards and the visual editor are available in Serbian Cyrillic (`language: sr`) and Serbian Latin (`language: sr-Latn`), and Serbian Latin is picked automatically when Home Assistant is set to it.

## 1.5.4

_2026-11-01_

### Fixes
- Mini card: at its default width (6 columns of a Sections view) and on phones, the battery value no longer runs under the Lock / Open buttons and the name and state are no longer squeezed out. On a narrow card the battery bar is dropped (the value stays), then the lock picture shrinks and, on the narrowest cards, makes room for the name; the buttons and the detail button always stay inside the card.

### Maintenance
- Biome 2.6.3 for the pre-commit hook and the CI, which now reads the version from the pre-commit configuration.
- The mini card layout is checked in a real browser by the tests at 380, 246 and 175 px.

## 1.5.3

_2026-10-29_

### Fixes
- After a Lock / Unlock / Open sent from the card, switching to another dashboard view and coming back before the lock answered no longer leaves the card on "Locking" (or "Unlocking" / "Opening") with its buttons disabled for up to a minute more: the card drops the pending state as soon as the 20-second request window runs out.

## 1.5.2

_2026-10-29_

### Fixes
- A lock that its integration leaves in "Locking", "Unlocking" or "Opening" (bolt blocked, state update lost) no longer disables the Lock / Unlock / Open buttons: the command can be sent again from the card. The buttons are only disabled while a request sent by the card itself is running (20 seconds at most).

## 1.5.1

_2026-10-29_

### Fixes
- Lock on a lock that is already locked (or Unlock on an unlocked one) no longer shows "Locking…" and its animation for 20 seconds.
- Open on a lock whose integration never reports `opening` / `open` stops showing "Opening" a few seconds after the latch was pulled.
- While a request is running, the Lock / Unlock / Open buttons are disabled: a double click no longer sends the command twice.
- The battery bar stays within its frame when a raw sensor reports more than 100 % or less than 0 %.
- Accessibility: the header badge can be reached with the keyboard and activated with Enter / Space, like the state chip.
- Keypads named in German or Spanish (`tastatur`, `teclado`) are now recognised as the keypad instead of showing under Details.
- Translations: "Inconnue" (French) and "Desconocida" (Spanish) for an unknown state, and the retrofit lock picture is translated in French and Spanish.

### Maintenance
- CI: the screenshots workflow no longer fails at checkout on pull requests from forks, fails clearly when the browser dependencies cannot be installed, and uses the current upload-artifact action.
- CI: when the screenshots workflow pushes refreshed screenshots to a pull request, it re-runs the lint, validate and HACS checks on that commit.

## 1.5.0

_2026-10-28_

### Changes
- German and Spanish translations: the cards and the visual editor are now available in English, French, German and Spanish (`language: de` / `language: es`, or detected from Home Assistant).

## 1.4.1

_2026-10-28_

### Fixes
- Code popup: pressing Enter while the Cancel button has focus now cancels instead of sending the code.
- Accessibility: the collapsible section titles and the clickable state chips can be reached with the keyboard and activated with Enter / Space.
- The relative time ("Locked 42 minutes ago") keeps moving on a quiet instance, refreshed once a minute.
- Performance: without `entity` configured, the default lock is no longer looked up again on every state change of the instance.

### Maintenance
- README: one unlocking animation GIF per drawn lock family, recorded deterministically; `show_icon` documented as acting on the full view only.
- CI: release gated on the tests, screenshot commits guarded against forks and manual runs, unused Ruff tooling removed.

## 1.4.0

_2026-10-26_

### Fixes
- Accessibility: the confirmation popup (`role="dialog" aria-modal="true"`) now has an accessible name. It is linked to its message through `aria-labelledby`, so a screen reader announces the requested action ("Unlock …?", "Open …?") instead of an unnamed dialog (WCAG 4.1.2).

## 1.3.0
### Changes
- Header badge icon at 24 px, the size shared by the other ha-* cards.
- The highlighted Lock / Unlock button (round on the mini card) and the popup's confirm button are tinted with the accent color instead of filled, like the other ha-* cards.
- The state next to the lock picture is 22 px (was 24 px), like the other cards' main state.
- The content starts 8 px under the header (was 4 px), like the other cards.

### Maintenance
- Screenshots: 16 px frame on the theme background, shared theme tokens, 460 px cards and 380 px mini cards, English everywhere.

## 1.2.4

### Maintenance
- Removed an unused parameter (no functional change).

## 1.2.3

### Changes
- Mini card: laid out like the alarm card — the state shown in color under the name, a shorter battery bar, and the detail button inline at the far right of the row, clear of the controls.

## 1.2.2

### Fixes
- Mini card: the lock / unlock button was too close to the detail button. The detail button now sits above the controls in a right-hand column, with a clear gap.

## 1.2.1

### Fixes
- Mini card: the detail button was cramped between the status pill and the buttons. It is now in the top-right corner of the card, clear of the controls.

## 1.2.0

### Changes
- Mini card (compact view): tighter single-row layout — picture, title, status, battery and the lock / unlock button on one line, with a single secondary line (alert, open door, or last change). The redundant state icon and the empty vertical space are gone; the card is noticeably shorter.

## 1.1.2

### Fixes
- Compact cylinder picture: the center mark is more visible, so its rotation while locking and unlocking (and the status ring turning to the active color) reads clearly.

## 1.1.1

### Fixes
- Compact cylinder picture: the state could hardly be seen. A status light ring around the center, open at the bottom, now takes the state color (green locked, orange unlocked, red jammed).

## 1.1.0

### Changes
- The lock picture follows the model instead of always showing a padlock: retrofit case, rotary knob, compact cylinder, keypad deadbolt, fingerprint lever, access reader or padlock, in white, black or steel, picked from the integration, manufacturer, model and name of the lock (generic drawings of each kind of lock).
- New `image` option (also in the visual editor): `auto`, one of the families, `none`, or the URL of your own picture; new `finish` option: `white`, `black` or `steel`.
- Every picture is animated by the lock state: thumb turn or knob turning, lever dipping, shackle lifting, waves while opening, shaking when jammed.

### Maintenance
- Tests for every family and state and for the automatic choice (27 in all); screenshots regenerated.

## 1.0.0

First release of the Smart Lock cards for Home Assistant, for any [lock entity](https://www.home-assistant.io/integrations/lock/).

| Smart Lock Card | Smart Lock Mini Card |
|---|---|
| ![smartlock-card](https://raw.githubusercontent.com/juju35/ha-smartlock-card/main/screenshots/card.png) | ![smartlock-mini-card](https://raw.githubusercontent.com/juju35/ha-smartlock-card/main/screenshots/mini-card.png) |

### What's new
- **Smart Lock Card** (`custom:smartlock-card`): padlock picture following the state, battery, door, alerts, last change, Lock / Unlock / Open buttons, details, settings and activity.
- **Smart Lock Mini Card** (`custom:smartlock-mini-card`): compact overview with a one-tap lock / unlock button, Open, and a detail button that switches to the full card.
- Works with every lock integration: Nuki, Tedee, Yale, August, Schlage, SwitchBot, Aqara, Ultraloq, LOQED, igloohome, Matter, Z-Wave, Zigbee…
- **Automatic discovery** through the entity and device registries: door sensor, battery, charging, keypad battery, problem sensor and settings of the lock device; `door_entity` and `battery_entity` for entities of another device.
- Confirmation popup at the top of the card before unlocking and opening (`confirm`), code entry for locks that need one.
- Activity from the logbook (7 days), with the automation or Home Assistant as the source.
- Collapsible sections, **visual editor** for both cards, light and dark mode, English and French.
- Single file with no external dependency.

### Installation
[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=juju35&repository=ha-smartlock-card&category=plugin)

Open the link above (or add `https://github.com/juju35/ha-smartlock-card` as a **Dashboard** custom repository in HACS), click **Download**, then reload your browser. Manual install: copy `smartlock-card.js` from the assets below to `/config/www/` and add `/local/smartlock-card.js` as a JavaScript Module resource.

### Quick start
```yaml
type: custom:smartlock-card
```

```yaml
type: custom:smartlock-mini-card
```

All options are described in the [README](https://github.com/juju35/ha-smartlock-card#configuration).
