# BlackFedora Color Palette

Based on the current design system, here's your color palette organized by usage:

## Light Theme

| Name | Hex Code | Usage |
|------|----------|-------|
| Background | `#E4D6A2` | Base background (yellowed paper) |
| Panel | `#EFE4BC` | Panels, cards |
| Panel 2 | `#E1D09A` | Secondary panels, progress bars |
| Ink | `#2A1F0C` | Text, borders, primary elements |
| Muted | `#6B5A33` | Secondary text, metadata |
| Line | `#BBA766` | Borders, dividers |
| Brass | `#7B4B10` | Accents, highlights |
| Brass Ink | `#FBF1CF` | Text on brass elements |
| Stamp Red | `#8E2A1B` | Badges, alerts, error states |
| Good Green | `#4C5F1E` | Success indicators |
| Bright En | `#6B7F2A` | Neon energy (yellow-green) |
| Bright Ne | `#B0762A` | Neon energy (amber) |
| Bright Hp | `#9C3B2A` | Neon energy (red) |
| Bright Ht | `#7A6A4A` | Neon energy (gold-brown) |

## Dark Theme

| Name | Hex Code | Usage |
|------|----------|-------|
| Background | `#17110A` | Base background |
| Panel | `#21190E` | Panels, cards |
| Panel 2 | `#2B2114` | Secondary panels, progress bars |
| Ink | `#EBDDB0` | Text, borders, primary elements |
| Muted | `#A8955F` | Secondary text, metadata |
| Line | `#44371D` | Borders, dividers |
| Brass | `#E0B04A` | Accents, highlights |
| Brass Ink | `#1A1205` | Text on brass elements |
| Stamp Red | `#DB6A4E` | Badges, alerts, error states |
| Good Green | `#A9C45B` | Success indicators |
| Bright En | `#9DB84A` | Neon energy (yellow-green) |
| Bright Ne | `#E0A04E` | Neon energy (amber) |
| Bright Hp | `#D8664F` | Neon energy (red) |
| Bright Ht | `#B3A27A` | Neon energy (gold-brown) |

## Landing Page Theme

| Name | Hex Code | Usage |
|------|----------|-------|
| Background | `#0B0805` | Night sky base |
| Panel | `#17110E` | Panels, cards |
| Ink | `#EBDDB0` | Text, borders, primary elements |
| Muted | `#A8955F` | Secondary text, metadata |
| Line | `#4A3818` | Borders, dividers |
| Brass | `#E0B04A` | Accents, highlights |
| Stamp Red | `#DB6A4E` | Badges, alerts, error states |

---

## Design Principles

According to the ART-DIRECTION.md:
- Muted sepia, tobacco brown, warm ivory, faded brass, oxblood accents
- Period-appropriate colors for 1930s–1960s aesthetic
- Warm, aged tones with film grain and vignette effects
- Avoid bright neon palettes or modern dashboard aesthetics

## CSS Variables for Use

Add these to your project's `style.css`:

```css
/* Light theme */
:root {
  --color-bg: #E4D6A2;
  --color-panel: #EFE4BC;
  --color-panel-sec: #E1D09A;
  --color-ink: #2A1F0C;
  --color-muted: #6B5A33;
  --color-line: #BBA766;
  --color-brass: #7B4B10;
  --color-brass-ink: #FBF1CF;
  --color-stamp: #8E2A1B;
  --color-success: #4C5F1E;
}

/* Dark theme */
@media (prefers-color-scheme: dark) {
  :root {
    --color-bg: #17110A;
    --color-panel: #21190E;
    --color-panel-sec: #2B2114;
    --color-ink: #EBDDB0;
    --color-muted: #A8955F;
    --color-line: #44371D;
    --color-brass: #E0B04A;
    --color-brass-ink: #1A1205;
    --color-stamp: #DB6A4E;
    --color-success: #A9C45B;
  }
}

/* Landing page theme */
[data-theme="landing"] {
  --color-bg: #0B0805;
  --color-panel: #17110E;
  --color-ink: #EBDDB0;
  --color-muted: #A8955F;
  --color-line: #4A3818;
  --color-brass: #E0B04A;
  --color-stamp: #DB6A4E;
}
```

---

## Usage Examples

### Buttons
```css
.btn {
  background: var(--color-brass);
  border-color: var(--color-brass);
  color: var(--color-brass-ink);
}

.btn.good {
  background: var(--color-success);
  color: #ffffff;
}

.btn.bad {
  border-color: var(--color-stamp);
  color: var(--color-stamp);
}
```

### Text States
```css
.text-ink { color: var(--color-ink); }      /* Primary text */
.text-muted { color: var(--color-muted); } /* Secondary text */
.text-brass { color: var(--color-brass); } /* Accent text */
.text-stamp { color: var(--color-stamp); } /* Alert/error */
```

### Borders and Dividers
```css
.border-line {
  border-color: var(--color-line);
}

.panel {
  background: var(--color-panel);
  border: 1px solid var(--color-line);
}
```

---

**Notes:**
- The palette follows the BlackFedora art direction with a vintage, period photograph aesthetic
- Brass (#7B4B10 in light, #E0B04A in dark) is the primary accent color
- Stamp red (#8E2A1B in light, #DB6A4E in dark) is used for alerts and error states
- The landing page maintains a dark theme with searchlights and bulbs

Need adjustments or new colors? Just let me know!
