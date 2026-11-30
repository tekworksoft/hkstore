# Halkon brand guidelines

## Name

**Halkon** (pronounced *HAL-kon*). Six letters and two syllables, easy to say in most languages. It carries the **H–K** initials of the existing domain `hkstore.men`, so the domain reads as "the Halkon store" rather than as an unrelated address.

### Naming due diligence (performed 30 Nov 2026)

| Check | Result |
|---|---|
| USPTO trademark search via aggregator | One prior mark **HALKON** (Serial 88104905, Class 5 – pharmaceuticals), owned by an individual, now listed as **dead**. No live retail or apparel marks found. |
| Web search for "Halkon" stores or brands | No established online retailer using the name. |
| Similar names | Halcyon, Halston and Halson are established marks. Halkon is phonetically close to Halcyon but distinct in spelling and class. |

This is a preliminary screen, not legal clearance. Before you invest in packaging or paid marketing, have a trademark attorney search the USPTO, EUIPO, WIPO Global Brand Database and your home registry for Classes 3, 14, 18, 25 and 35, then file in your registration country. Also secure the matching social handles.

Slogan: **Made to be kept.**

## Logo

The mark is a monogram. The right stem of the **H** doubles as the stem of the **K**, which turns the domain initials into a single ligature inside a rounded square ("the keep"). An ember dot appears only on the favicon.

- Wordmark: HALKON set in Fraunces, uppercase, letter-spacing 0.22em.
- Clear space: the height of the monogram's crossbar on every side.
- Minimum size: 16 px for the monogram, 72 px wide for the wordmark lockup.
- Never stretch, outline, add drop shadows or recolour outside the palette.

Assets: `frontend/public/favicon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `og-default.png`. The React `<Logo />` component renders the lockup and adapts to light and dark themes.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| Paper | `#F4F0E8` | `#121315` | Page background |
| Surface | `#FBF9F5` | `#17191C` | Cards, drawers |
| Ink | `#16181C` | `#EFE9DF` | Text, primary buttons |
| Muted | `#6E6A63` | `#9A958C` | Secondary text |
| Line | `#DDD5C7` | `#2C2E33` | Borders and rules |
| **Ember** (accent) | `#B5523B` | `#D9745B` | Calls to action, sale prices, focus rings |
| Brass | `#A38755` | `#C8AD7A` | Ratings, fine details |
| Moss | `#4E5D4B` | `#95A891` | Secondary accent |

Ember is reserved for the single most important action on a screen. Ink-on-paper body text meets WCAG AA contrast in both themes.

## Typography

- **Display:** Fraunces (variable, optical size axis). Light italic for emphasis words, shown in Ember.
- **Interface and body:** Manrope, 400–700.
- **Data:** the system monospace stack, for SKUs and codes.
- The type scale is fluid (`clamp()`) from `--step--2` to `--step-5`, so headings scale smoothly from a 320 px phone to a 2560 px display.

## Visual language

- Editorial layouts: numbered section indices (01, 02…), thin rules and generous whitespace.
- Product imagery uses a 4:5 portrait ratio throughout. When a product has no photo, a generated "product art" tile (a seeded tint, ring and italic initial) keeps the grid premium instead of showing broken images.
- Motion is short (140–420 ms) and eased, with no auto-playing carousels. It respects `prefers-reduced-motion`.
- Rounded corners: 6, 10 and 16 px, plus pill-shaped buttons.

## Voice

Calm, precise and honest. Describe materials and construction, not hype. Use short sentences, no exclamation marks and no fake urgency.
