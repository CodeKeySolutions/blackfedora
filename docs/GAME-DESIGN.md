# BlackFedora — Game Design Document

Status: Working draft — fill in locally and send back when ready

| Document details | Your answer |
| --- | --- |
| Author | Jordan Daubnet |
| Last edited | 24-10-2026 |
| Version | 0.1 |
| Target release or milestone | [Fill in] |

## How to fill this in

- Edit this file in VS Code, Notepad, or another text editor.
- Replace `[Fill in]` with your answers. Short notes and examples are fine.
- Write `Undecided` when you want help choosing, or `Not planned` when you do not want something.
- Prefilled descriptions are starting points from the existing project. Change them freely to describe the game you want.
- Mark new ideas as proposals until you decide to include them. A blank field does not authorize a new feature.
- Start with sections 1–4 and 15 if you want to set priorities before writing detailed rules.
- Do not include passwords, API keys, payment secrets, or private player information.
- Save the file and attach it to the chat when finished. We can then turn your decisions into an implementation plan.

## 1. Game vision

**Working concept:** BlackFedora is a persistent, browser-based multiplayer mafia game set in the fictional city of Marrow Bay. Players build characters through crime, crafting, trade, and family rivalries. The city continues between sessions.

**Your one-sentence pitch:**
[Fill in]

**What should players feel?**
Examples: ambition, danger, belonging, rivalry, curiosity.
Actions have meaning in the world

**Three most important design principles:**
1. Player driven Economy
2. 
3. [Fill in]

**What must stay from the current game?**
[Fill in]

**What should change or be removed?**
[Fill in]

**Reference games and what you like about each:**
Torn presistance world with player driven economy

## 2. Audience and play style

| Decision | Your answer |
| --- | --- |
| Intended audience and age range | Men 26+ |
| Primary devices: phone, desktop, tablet | Mobile devices |
| Typical session length | 20 minuten |
| Expected visits per day or week | 4 |
| Casual versus competitive focus | competive |
| Solo versus social play | solo |
| Expected launch community size | 5 |
| Languages needed at launch | english |
| Accessibility requirements | [Fill in] |

**How should players who cannot log in daily stay competitive?**
Setting up actions queues that would continue when they are offline but will take longer then active play

## 3. Setting, story, and art

**Starting direction:** Marrow Bay, a fictional crime city inspired by the 1930s–1960s. Aged newspapers, sepia crime photography, warm paper, brass accents, and period clothing, architecture, and vehicles. See [ART-DIRECTION.md](ART-DIRECTION.md).

| Decision | Your answer |
| --- | --- |
| Exact era or allowed historical range | 1940s–1950s version of New York City |
| Tone: serious, humorous, gritty, stylized | serious |
| City's history and central conflict | of New York City divided into different family-controlled territories |
| Important districts and what makes them different | [Fill in] |
| Important characters or factions | [Fill in] |
| How players discover the story | [Fill in] |
| Violence, language, and other content boundaries | [Fill in] |

**Art direction to preserve or adjust:**
[Fill in]

**Example description of a screen or scene:**
[Fill in]

## 4. Core gameplay loop

**Starting loop:** Choose a job or crime → spend resources → gain cash, materials, or experience → craft, equip, or trade → improve your character and family → attempt harder activities.

**Your preferred loop, in order:**
1. Set workshop queues
2. Spent action points working or crimes
3. Search marktplace for items
4. Help out family members

**What should a new player accomplish in the first ten minutes?**
Setup workshop queues and craft items

**What should an established player accomplish in a typical session?**
Setup workdshop queue, spent money on market complete missions

**What gives players a reason to return tomorrow, next month, and next year?**
Claim workshop items they queue up or ready to preform an heist

## 5. Accounts, characters, and progression

| System | Desired rules |
| --- | --- |
| Character creation and starting resources | [Fill in] |
| Character attributes and their effects | 
Fitness increase engery.
Charisma increase nerves.
Stamina increase health.
Agility increase Ranged Criticals.
Strenght increase melee power.
Dexerity - Increase dodge on attacks.
Melee power - Increase base melee power.
Range power - Increase base range power.|
| Experience, levels, and unlocks |
Every 5 level you gain 5 points to spent on attributes 
Level 3 unlocks player market
Level 5 unlocks ability to train to increase stats via school feature
Level 10 unlocks to create an family
Level 15 unlocks heist
|
| Skills and specializations | 
    Shooting increase hit rate with range weapons.
    Brawler increase hit rate with melee weapons.
    Steel Nerves increase success rate of crimes
    Smooth talk decrease the chance to end up in jail |
| Energy, nerve, health, and recovery | [Fill in] |
| Reputation, heat, or wanted status | [Fill in] |
| Titles, achievements, and collections | [Fill in] |
| Progression limits and long-term goals | [Fill in] |
| Offline progress and catch-up mechanics | [Fill in] |
| Death, hospital, jail, and recovery penalties | [Fill in] |
| Multiple accounts and alternate characters | [Fill in] |

**Example player after one day:**
[Fill in]

**Example player after one month:**
[Fill in]

## 6. Crimes, jobs, and activities

**Starting systems:** Street work and crimes with resource costs, rewards, and possible consequences.

| Activity | Requirements | Cost / time | Success or failure rules | Rewards | Consequences |
| --- | --- | --- | --- | --- | --- |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |

**How should equipment, skills, randomness, and player choice affect outcomes?**
[Fill in]

**How will repetitive actions stay interesting?**
[Fill in]

## 7. Items, equipment, and crafting

**Starting systems:** Materials, recipes, trade skills, equipment, consumables, and item wear.

| Decision | Your answer |
| --- | --- |
| Item categories and equipment slots | [Fill in] |
| Where materials come from | [Fill in] |
| Crafting professions and unlocks | [Fill in] |
| Crafting time, queues, and limits | [Fill in] |
| Item quality, rarity, and maker identity | [Fill in] |
| Durability, repairs, and item destruction | [Fill in] |
| Inventory capacity and storage | [Fill in] |
| Tradeable versus account-bound items | [Fill in] |

**Example item or recipe:**
- Name and purpose: [Fill in]
- Requirements and ingredients: [Fill in]
- Time and other costs: [Fill in]
- Output and effects: [Fill in]

## 8. Economy and trading

**Starting systems:** Player cash, a vault, market listings, buy orders, trading fees, and premium gold.

| Decision | Your answer |
| --- | --- |
| Currencies and the role of each | [Fill in] |
| Main sources of new cash | [Fill in] |
| Main ways cash leaves the economy | [Fill in] |
| Market listings, orders, fees, and limits | [Fill in] |
| Direct transfers and gifts | [Fill in] |
| Vault safety, deposits, and withdrawals | [Fill in] |
| Price controls or player-driven prices | [Fill in] |
| Protection against scams and exploitation | [Fill in] |
| Rules for trading premium currency | [Fill in] |

**What should an hour of ordinary play earn and afford?**
[Fill in]

**How should wealth accumulation and inflation be controlled?**
[Fill in]

## 9. Conflict, combat, and player protection

**Starting systems:** Muggings, bounties, temporary hospital stays, and protection for new arrivals.

| Decision | Your answer |
| --- | --- |
| When players can attack each other | [Fill in] |
| Combat choices and outcome calculation | [Fill in] |
| Rewards and losses for attacker and defender | [Fill in] |
| New-player protection and level differences | [Fill in] |
| Repeated attacks and harassment limits | [Fill in] |
| Bounties and retaliation | [Fill in] |
| Safe locations or protected activities | [Fill in] |
| Whether participation can be avoided | [Fill in] |

**Describe one fair and exciting conflict between players:**
[Fill in]

## 10. Families, territory, and social play

**Starting systems:** Player families, membership, leadership, turf competition, chat, and a player newspaper.

| Decision | Your answer |
| --- | --- |
| Family creation requirements and costs | [Fill in] |
| Roles, permissions, and leadership changes | [Fill in] |
| Membership limits and recruitment | [Fill in] |
| Shared funds, assets, or projects | [Fill in] |
| Territory ownership and its benefits | [Fill in] |
| Wars, alliances, and diplomacy | [Fill in] |
| Cooperation for small or casual groups | [Fill in] |
| Chat, messages, news, and notifications | [Fill in] |
| Leaderboards and competitive recognition | [Fill in] |

**What should make a family feel different from a list of members?**
[Fill in]

## 11. Monetization and fairness

**Starting approach:** Optional Stripe purchases provide gold for cosmetics and conveniences. Existing gold trading can affect the player economy; review that interaction when defining fairness.

| Decision | Your answer |
| --- | --- |
| What should always be free | [Fill in] |
| What players may buy with real money | [Fill in] |
| Purchases that must never be sold | [Fill in] |
| Acceptable gameplay advantages, if any | [Fill in] |
| Premium currency prices and pack sizes | [Fill in] |
| Player trading of purchased currency | [Fill in] |
| Subscription or supporter benefits, if planned | [Fill in] |
| Refunds, disputes, and purchase restrictions | [Fill in] |

**Your definition of fair monetization:**
[Fill in]

## 12. Interface and player experience

| Decision | Your answer |
| --- | --- |
| Most important screens and navigation order | [Fill in] |
| Information always visible to the player | [Fill in] |
| Mobile layout and touch controls | [Fill in] |
| Tutorials and explanations for new players | [Fill in] |
| Error messages and action feedback | [Fill in] |
| Notifications and player controls over them | [Fill in] |
| Accessibility: text, contrast, motion, keyboard | [Fill in] |
| Themes, sound, and animation preferences | [Fill in] |

**A current screen or interaction you want improved:**
- Screen: [Fill in]
- Current problem: [Fill in]
- Desired experience: [Fill in]
- Sketch, image filename, or reference link: [Fill in]

## 13. Community rules, privacy, and moderation

| Decision | Your answer |
| --- | --- |
| Player conduct and prohibited behaviour | [Fill in] |
| Cheating, bots, exploits, and multiple accounts | [Fill in] |
| Reports, appeals, and staff response | [Fill in] |
| Staff roles and permission boundaries | [Fill in] |
| Warnings, mutes, suspensions, and bans | [Fill in] |
| Account recovery and account deletion | [Fill in] |
| Public profile information and privacy options | [Fill in] |
| Operator name and player support contact | [Fill in] |
| Privacy contact and policy requirements | [Fill in] |
| Terms players should acknowledge | [Fill in] |

## 14. Events, balance, and live operation

| Decision | Your answer |
| --- | --- |
| Persistent world versus seasons or resets | [Fill in] |
| Recurring events and special rewards | [Fill in] |
| Frequency of new content | [Fill in] |
| How balance changes should be announced | [Fill in] |
| What happens to existing items and progress after changes | [Fill in] |
| Maintenance windows and acceptable downtime | [Fill in] |
| How player feedback will be collected | [Fill in] |
| Signs that the game is healthy or needs changes | [Fill in] |

**What should never be lost during an update?**
[Fill in]

## 15. Priorities and release scope

Use `Must`, `Should`, `Could`, or `Not planned` for priority. Use `Keep`, `Change`,
`Add`, or `Remove` for the intended action. Describe the result players should see.

| Feature or change | Action | Priority | Desired player outcome | Notes / dependencies |
| --- | --- | --- | --- | --- |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| [Fill in] | [Fill in] | [Fill in] | [Fill in] | [Fill in] |

**The next release is ready when:**
- [Fill in]
- [Fill in]
- [Fill in]

**Explicitly outside the next release:**
[Fill in]

**Budget, deadlines, or other constraints:**
[Fill in]

## 16. Detailed feature proposal — copy for each major idea

### Feature: [Fill in]

- **Status:** Proposed / Decided / Undecided
- **Priority:** Must / Should / Could / Not planned
- **Player problem or goal:** [Fill in]
- **Who can use it and how it unlocks:** [Fill in]
- **Where the player finds it:** [Fill in]
- **Steps the player takes:** [Fill in]
- **Rules and calculations:** [Fill in; exact numbers can remain undecided]
- **Costs, cooldowns, and limits:** [Fill in]
- **Rewards and consequences:** [Fill in]
- **Failure cases and player messages:** [Fill in]
- **Interaction with existing systems:** [Fill in]
- **Potential abuse and prevention:** [Fill in]
- **What happens to existing players or items:** [Fill in]
- **Example:** Given [starting situation], when [player action], then [expected result].
- **How we know it is finished:** [Fill in with observable player behaviour]
- **Open questions:** [Fill in]

## 17. Questions and final handoff

**Questions you want help answering:**
1. [Fill in]
2. [Fill in]
3. [Fill in]

**Instructions for implementation:**
[Fill in]

**Completion checklist:**
- [ ] I described the game I want and what should stay unchanged.
- [ ] I identified the most important changes for the next release.
- [ ] I marked undecided rules rather than guessing numbers.
- [ ] I distinguished proposed ideas from decisions.
- [ ] I included examples for complex or important features.
- [ ] I included references or sketches where helpful.
- [ ] I removed private information and secrets.
- [ ] I saved this file and am ready to send it back.
