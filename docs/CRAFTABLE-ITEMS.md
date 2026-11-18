# Craftable Items Guide - BlackFedora

## Design Philosophy

All craftable items should match the existing visual system in `style.css` CSS variables (see [COLOR-PALLETTE.md](./COLOR-PALLETTE.md)):
- Warm yellows/ivories for backgrounds and frames
- Tobacco brown for text and borders  
- Faded brass as accent color (`#7B4B10`)
- Oxblood/stamp red for danger states (`#8E2A1B` or `#DB6A4E`)
- Film grain and aged texture overlay
- Avoid modern/futuristic elements

---

## Weapon Crafting

### Pistols (.38 Special & .45 ACP)
**Visual Style:** Muted gunmetal, brass barrel accents, checkered stocks (black/tan or ivory/brass)

#### Recipe: Custom .38 Special Revolver
- **Base Material:** Scavenged revolver frame (10 XP)
- **Barrel Upgrade:** Stripped from 75-year-old bar tab (20 items consumed)
- **Stock Finish:** Salvaged cigar butt resin (5 special stacks)
- **Trigger Guard:** Bent from police badge spring (3 badges required)
- **Result:** Enhanced damage +1, reduced fire rate but increased accuracy

#### Recipe: Brass-Lined .45 ACP
- **Base Material:** Vintage service pistol parts (12 XP)
- **Casing:** Recycled cigarette filter core (10 filters)
- **Trigger Mechanism:** Old typewriter lever (6 typing items)
- **Finish:** Tobacco leaf lacquer (7 tobacco leaves)
- **Result:** Balanced stat gun, 50% slower reload but 25% more damage

### Rifles (Bolt-Action & Semi-Auto)
**Visual Style:** Wood handles (brown/tan), brass receivers, leather/velvet stocks

#### Recipe: Handcrafted Rifle
- **Stock Material:** Salvaged wood trim or cabinet scrap
- **Receiver:** Recycled industrial parts with brass finish
- **Sight System:** Hand-polished brass sight tubes (`#E0B04A`)
- **Trigger Guard:** Repurposed watch spring mechanism
- **Result:** High accuracy, reduced fire rate

### Sidearms & Unique Weapons
**Visual Style:** Leather-bound, brass details, period-appropriate finishes

#### Recipe: Custom Sidearm
- **Frame:** Scavenged from old equipment (15 XP)
- **Barrel Wrap:** Cigar tobacco resin (8 special stacks)
- **Sight Alignment:** Polished metal cylinder (`#BBA766`)
- **Result:** Special effect weapon with unique color accents

#### Recipe: Brass Revolver
- **Base Material:** Vintage revolver casing
- **Finish:** Hand-polished brass interior (`#E0B04A` dark mode)
- **Stock:** Walnut or tobacco wood (brown tones)
- **Sight Tube:** Brass cylinder finish
- **Result:** 15% damage boost, distinctive brass aesthetic

---

## Armor Crafting

### Tactical Jackets & Coats
**Visual Style:** Leather/velvet textures, brown/tan color palette (`#6B5A33`), brass buckles

#### Recipe: Tobacco-Lined Jacket
- **Base Material:** Vintage leather scraps (20 XP)
- **Lining:** Recycled tobacco leaf fibers (10 filters required)
- **Buckle System:** Brass rivets with ivory accents (`#FBF1CF`)
- **Finishing Touch:** Leather-sewn straps or velvet binding
- **Result:** Enhanced durability, unique texture

#### Recipe: Custom Tactical Jacket
- **Material:** Salvaged leather/velvet scraps
- **Trim:** Ivory stitching accents (`#E4D6A2` to `#EFE4BC`)
- **Fasteners:** Brass buckles with ivory inlay
- **Finish:** Tobacco leaf lacquer protection
- **Result:** Balanced armor, distinctive aesthetic

### Protective Vests & Shields
**Visual Style:** Layered materials, brass hardware, aged textures

#### Recipe: Custom Protection Vest
- **Base Material:** Leather or heavy canvas scraps (18 XP)
- **Inner Padding:** Tobacco leaf fibers (15 filters)
- **Hardware:** Brass buckles with ivory accents
- **Straps:** Ivory or leather (tan/brown tones)
- **Finish:** Protective lacquer coating
- **Result:** High durability, unique vintage look

#### Recipe: Brass-Capped Shield
- **Core Material:** Heavy wood or metal scraps
- **Edge Trim:** Polished brass band (`#E0B04A`)
- **Handle Grip:** Tobacco leaf resin wrapping
- **Decoration:** Ivory corner inlays (`#FBF1CF`)
- **Result:** High defense, distinctive visual

---

## Tool Crafting

### Cooking Items
**Visual Style:** Brass handles, ivory details, aged metal textures

#### Recipe: Cigar-Lined Container
- **Base Material:** Scrap tin or old container parts (12 XP)
- **Lining:** Cigar tobacco fibers (8 special stacks)
- **Handle Finish:** Polished brass (`#BBA766`)
- **Decoration:** Ivory rim accents
- **Result:** Enhanced cooking effectiveness

### Repair Kits & Consumables
**Visual Style:** Brass packaging, aged paper/leather wrapping

#### Recipe: Custom Repair Kit
- **Container:** Brass or ivory-wrapped tin
- **Contents:** Mixed repair items and filters
- **Seal:** Tobacco leaf lacquer coating
- **Label:** Hand-painted brass detail (`#7B4B10`)
- **Result:** Enhanced utility, distinctive aesthetic

---

## Decorative & Aesthetic Items

### Custom Frames & Displays
**Visual Style:** Brass borders, ivory backgrounds, aged textures

#### Recipe: Brass Frame Assembly
- **Base Material:** Metal scraps with brass finish (`#E0B04A`)
- **Corner Accents:** Ivory inlay pieces (`#FBF1CF`)
- **Rim Detail:** Hand-polished brass edge (`#BBA766`)
- **Finish:** Aged metal treatment with film grain effect
- **Result:** High visual impact, unique aesthetic

### Vignette & Texture Items
**Visual Style:** Film grain overlays, soft shadows, worn textures

#### Recipe: Custom Vignette Frame
- **Material:** Metal or wood base with brass trim
- **Edge Finish:** Polished brass border (`#7B4B10`)
- **Corner Detail:** Ivory inlay accents
- **Treatment:** Film grain texture applied
- **Result:** Atmospheric effect, unique look

---

## Crafting Station Locations

Suggested placements within the game world:
- Underground workshops or basements (natural lighting for brass polishing)
- Old garages with wooden floors (brown/tan palette match)
- Vintage saloons or backrooms with warm lighting
- Period-appropriate settings matching 1930s-1960s era

---

## Implementation Notes

### Color Variables to Use:
```css
--color-background-light: #E4D6A2      /* Aged paper */
--color-panel-light: #EFE4BC            /* Warm ivory */
--color-ink-light: #2A1F0C              /* Tobacco brown */
--color-brass-light: #7B4B10            /* Faded brass */
--color-stamp-red-light: #8E2A1B        /* Restrained red */

--color-background-dark: #17110A        /* Dark base */
--color-panel-dark: #21190E             /* Deep brown */
--color-ink-dark: #EBDDB0                /* Warm ivory (dark) */
--color-brass-dark: #E0B04A             /* Brass accent */
```

### Visual Effects to Apply:
- Subtle film grain overlay
- Atmospheric shadows with warm tones
- Soft vignetting on frames
- Worn paper texture applications
- Brass metal shine effects (`#E0B04A` / `#7B4B10`)
- Ivory accent highlights (`#FBF1CF` / `EFE4BC`)

### Avoid:
- Bright neon palettes
- Modern glossy gradients
- Cartoon-style colors
- Futuristic/silver-white metals
- Generic dashboard aesthetics

---

## Document Status

Last updated: 2026-11-18  
Project: BlackFedora  
Reference: `D:\fedora\docs\COLOR-PALLETTE.md` and `ART-DIRECTION.md`
