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

The mark is a monogram. The right stem of the **H** doubles as the stem of the **K**, which turns the domain initials into a single white ligature inside a rounded square filled with the brand gradient.

- Wordmark: "Halkon" set in Plus Jakarta Sans ExtraBold (800), tight letter-spacing.
- Clear space: the height of the monogram's crossbar on every side.
- Minimum size: 16 px for the monogram, 72 px wide for the wordmark lockup.
- Never stretch, outline, add drop shadows or recolour outside the palette.

Assets: `frontend/public/favicon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `og-default.png`. The React `<Logo />` component renders the lockup and adapts to light and dark themes.

## Colour

A bright, modern palette built around one brand gradient.

| Token | Light | Dark | Use |
|---|---|---|---|
| Paper | `#F6F7FB` | `#0B0C1A` | Page background |
| Surface | `#FFFFFF` | `#121427` | Cards, header, drawers |
| Ink | `#10122B` | `#F2F3FF` | Text |
| Muted | `#6B7090` | `#9195B8` | Secondary text |
| **Primary (violet)** | `#6D3BFF` | `#9A7BFF` | Buttons, links, active states |
| Pink | `#FF3D8B` | | Gradient end, highlights |
| Orange | `#FF8A3D` | | Sale badges, promotions |
| Teal | `#12C6B0` | | Category tiles |
| Amber | `#FFB020` | | Ratings |

- **Brand gradient:** `linear-gradient(120deg, #6D3BFF, #B13BFF 45%, #FF3D8B)`. Used for the logo, the announcement bar, the main call-to-action buttons and the admin's active menu item.
- **Warm gradient:** `#FF3D8B → #FF8A3D`. Used for sale badges and the promotion band.

## Typography

- **Plus Jakarta Sans** (400–800) for everything. Headings are 800 weight with tight letter-spacing; body text is 400–500.
- The highlighted word in hero headlines uses gradient text.
- The type scale is fluid (`clamp()`) from `--step--2` to `--step-5`.

## Visual language

- Large rounded shapes (12–28 px radius), a gradient hero banner, colourful category tiles and white product cards that lift on hover.
- When a product has no photo, a bright pastel "product art" tile with a bold initial stands in for it.
- Motion is short (140–420 ms) and respects `prefers-reduced-motion`.

## Voice

Calm, precise and honest. Describe materials and construction, not hype. Use short sentences, no exclamation marks and no fake urgency.
