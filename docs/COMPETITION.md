# Combat and family operations

This first version adds tactical combat and scheduled district objectives while preserving permanent progression and ordinary turf activity.

## Combat

In Players, save a defensive stance and choose an approach before mugging. Stances remain private on public profiles; combat reports reveal the stance used in that fight. Existing accounts defend with Assault until they choose a stance. Existing API callers that omit an approach attack with Assault.

The counter cycle is Assault > Ambush > Intimidation > Assault. A counter gives its side 15% more strength. Level contributes a base of `25 + 5 × level`. Assault adds full weapon power on attack or guard on defence, plus half charm. Ambush adds 80% weapon power/guard plus 120% tool pick. Intimidation adds 80% weapon power/guard plus 120% charm. Both sides then roll independently between 90% and 110% strength. Attack must exceed defence to win.

Attacking always wears the weapon. Ambush additionally wears the tool; Intimidation additionally wears style. Existing loot, bounty, hospital, energy, protection and repeat-target rules still apply. Reports in the action result and both players' logs record the approaches, counter bonus and final strengths.

## Family operations

Every day at 00:00, 08:00 and 16:00 UTC, a district operation opens for one hour. The target rotates through all six districts. The Family screen shows local start/end times, live standings and each member's role and contributions. Members must have belonged to their current family for at least 24 hours before the window starts. Hospitalised or jailed members cannot contribute.

Each participant locks one role (Muscle, Supplies or Intelligence) for the window. These are coordination roles; every contribution costs 10 energy and consumes no items. Each person may contribute four times, earning `10 × sqrt(contributions)` points: 10, 14.14, 17.32 and 20. The best combination of at most three people counts for each family. Each additional distinct role adds 75% to that crew's combined score. A fully contributing crew with all three roles scores 150, while a single-role crew can score at most 60, regardless of family size.

At closing, the unique highest-scoring family receives its score as extra district influence. Tied leaders receive none. Influence combines with ordinary activity, halves every 36 hours and expires after 48 hours. It can change ownership and therefore the existing district income bonuses and street tax. Winning an operation does not guarantee ownership against a family with more ordinary influence. Final operation influence is computed from timestamps on reads; no background scheduler or manual claim is needed.

Operation contributions are stored as tagged documents in the existing turf collection, keyed by window and player, with role and family locked. Retried requests remain idempotent. Expired operation documents are removed when subsequent contributions are made. Existing saved players and turf require no migration.

## Validation and tuning

`server/test/competition.test.ts` covers the counter cycle, equipment effects, report persistence, private stances, retry handling, crew size limits, diversity, ties, closing boundaries, decay, expiration and eligibility on both memory and SQLite storage. Existing rules and client tests also apply.

The 15% counter bonus, 10% combat variance and 150-point operation ceiling are initial balance settings. Playtesting should measure approach win rates by equipment tier, operation attendance and how frequently operation winners actually change district ownership.
