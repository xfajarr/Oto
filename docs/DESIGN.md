# Kabarin mobile design rules (v2, cleaner pass)

Palette stays "Morning Sky" (see app/constants/theme.ts). This pass is about spacing, type and density.

## Grid and spacing
- 4-pt scale only: 4, 8, 12, 16, 20, 24, 32.
- Screen horizontal padding 20. Gap between sections 24. Card padding 16. Gap inside a card 12.
- Respect safe areas top and bottom (status bar, gesture bar); sticky bottom bars sit above the tab bar/gesture area.

## Type scale (Nunito body, Fredoka for display/headings)
| Token | Size/line | Use |
|---|---|---|
| display | 34/40 Fredoka 600 | asset price, portfolio total only |
| h1 | 26/32 Fredoka 600 | screen title (one per screen) |
| h2 | 18/24 Fredoka 600 | section/card titles |
| body | 15/22 Nunito 600 | default text, list titles (700) |
| caption | 13/18 Nunito 600 | meta, secondary |
| label | 12/16 Nunito 800, letter-spacing 0.6, uppercase | section labels |
No other sizes. Headlines never wrap to more than 2 lines (numberOfLines + ellipsis on list items).

## Components
- Buttons: primary height 52, radius 16, single line label (body 16/700). Secondary = white with border. Icon buttons 44×44.
- Chips / segmented controls: height 36, radius 18, caption 13/800. Timeframe selector = segmented control (1D 1W 1M 3M 1Y ALL) in one pill track.
- Lists: one grouped card per list with 1px dividers (#EEF6FD), not one card per row. Row height 64, 40px round logo, title body/700, subtitle caption, value right-aligned (body/700 + caption change).
- Cards: radius 20, 1px border #D9E8F5, no shadow. Do not nest cards inside cards.
- Asset logos: real logos from `logoUrl` (expo-image, round 40 / 48 on detail). Fallback only if null: monogram on a tint by kind.
- Icons: one stroke icon set everywhere (lucide-react-native, stroke 2, size 20/24). No hand-drawn one-off icons except the otter mascot.
- Otter: max 96px on Home, 140px on Radio; never larger than the content it decorates.
- Charts: react-native-livechart (Skia), light theme, accent #7CBDF2 (up) / #B5400B (down range), gradient fill, scrubbing on with price + time; height 220; timeframe segmented control directly under the chart.

## Screens (what changes)
- Home: compact header (date caption + h1 "Good morning" + avatar 40). Radio card compact (otter 72 + 2 lines + play button). Portfolio card: total (display) + change, then grouped holdings list. Weekend Tape as a slim dark banner.
- Discover: h1 + search (height 48) + chips row (horizontal scroll), starter banner slim (one line + otter 48), grouped asset list.
- News: h1, slim radio banner, segmented control, grouped news list (title 2 lines max, meta caption, listen icon button 36).
- Asset: header row (back, logo, name/symbol), price display + change, chart + timeframes, stats row (market cap, 24h volume, holders), "What do you actually own?" collapsible, latest news grouped list, sticky Buy bar (You own + Buy button 52).
- Buy sheet: amount display, chips 36 high, details rows, otter note slim, primary button 52.
- Radio: keep dark; otter 140; transcript card; controls 64/48.

---

# v3: Duolingo-style system, Kabarin colors and fonts

Structure and feel come from Duolingo's design system. Colors stay Morning Sky (theme.ts) and fonts stay Fredoka (display) + Nunito (body). Do not import Duolingo colors, fonts, logos or art.

## Tokens (mapped to our palette)
| Duolingo role | Kabarin value |
|---|---|
| green (primary) | sky #7CBDF2, text #0F2A40 |
| green-shadow (3D lip) | #4F9AD6 |
| blue (links/secondary accent) | #2A74B8 |
| dark-blue (dark surfaces) | #0F1A2B / surface #182639 |
| gray-text | #16324A (our text) |
| gray-light | #557089 (our muted) |
| nav-text (disabled/labels) | #8FA4BC |
| border | #D9E8F5 (dark lip for borders: #C3D7EA) |
| red (danger) | #E5534B, lip #B83E37 |
| orange (streak) | #FF9F43 |
| golden (reward) | #FFE3A3 fill, #E0B44C lip, text #7A5300 |
| mint (up) | #0E6B4E on #E9FBF4 |

## 3D buttons (the core of the look)
- Height 52 (small 40), radius 16 (small 12), label Nunito 800, 15px, UPPERCASE, letter-spacing 0.8.
- Primary: bg sky, text #0F2A40, bottom lip = 4px solid #4F9AD6 (implement as a darker View behind, or borderBottomWidth 4).
- Secondary: bg white, 2px border #D9E8F5, 4px lip #C3D7EA, text #2A74B8.
- Danger: bg #E5534B, white text, lip #B83E37. Ghost: no bg/border, sky-dark text #2A74B8.
- Pressed: lip disappears and the button moves down 4px (translateY 4) in ~80ms; light haptic (expo-haptics) on press.
- Disabled: opacity 0.45.

## Cards, badges, inputs, progress
- Cards: white, 2px border #D9E8F5, radius 16. Tappable cards get the same 4px lip (#D9E8F5) and press-down behavior.
- Section label: 12px, Nunito 800, uppercase, letter-spacing 2, color #8FA4BC.
- Badges: pill, 4/10 padding, radius 20, 12px Nunito 800 uppercase, text in role color on 12% tint.
- Inputs: height 52, 2px border #D9E8F5, radius 16, focus border #7CBDF2.
- Progress bars: 12px tall, radius 6, track #E3EEF7, fill role color.
- Stat cards (celebration screens): 3 across, 2px colored border + filled header strip with uppercase label (12px 800), big value (Fredoka 22) with a lucide icon in role color.

## Floating tab bar (replaces the edge-to-edge bar)
- A floating pill: dark navy #0F1A2B, height 64, radius 32, horizontal margin 24, sits 12px above the bottom safe area.
- Icon-only (Home, Discover, News) with accessibilityLabel; inactive icons #A6B8CC 24px; active tab = white circle 48 with the icon in #0F1A2B, sliding between tabs with a spring (Reanimated).
- Screens add bottom padding (bar height + margins) so content and sticky bars never sit under it. Asset/Buy screens are outside tabs.

## Illustrated "moment" screens
Full-screen story layouts for emotional beats, like Duolingo's year-in-review / reward screens:
- Top ~55%: sky gradient hero (#9CCBF2 → #EEF6FD) or deep navy for night moments; Otto large (160–200, mood happy, sparkles), layered scalloped cloud/wave bands in palette tones (#FFE3A3, #CFE8FB, #9CCBF2, react-native-svg paths) curving into the bottom half.
- Bottom: dark navy #0F1A2B (or white for light moments), headline Fredoka 28 white, one line body #A6B8CC, then a stat-card row or badge, then a full-width 3D button (white button with sky text for SHARE on dark, sky primary for CONTINUE/DONE). Optional "2 / 3" step dots.
- Entrance: Otto pops in (scale 0.8→1 spring) with sparkle twinkle; cards stagger in.
Use for: (1) first-launch onboarding (3 screens), (2) Buy success, (3) Morning Radio finished ("You're all caught up").
