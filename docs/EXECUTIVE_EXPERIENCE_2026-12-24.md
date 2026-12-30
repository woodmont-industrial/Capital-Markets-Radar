# Executive experience and acquisition readiness: review report

Status: **for review. Not merged, not deployed.** The readiness weights are a draft and need Finance / Capital Markets approval.

## What changed

- **Three main actions** on every screen: Find a Property, Best Opportunities Today, Full Map.
- **Full Map** hides everything except the photo, the map tools and one Restore button. Restoring brings back the same panels and the same selected property. The search and property panels also hide separately, and the choice is remembered. A hidden panel no longer reopens on its own.
- **Best Opportunities Today** runs only when pressed. It searches Central NJ, Northern NJ, Easton PA and West Palm Beach FL for industrial sites of 4+ acres within 3 miles, then shows one property at a time with Previous, Next, Pause / Resume and Stop, or a list.
- **Readiness score** from 0 to 100 on every property, with evidence found, what stands in the way, and why. It is not a probability.
- **What we know and don't know** lists every fact, with unknowns left visible.
- **What you asked for** appears under every search. Each condition is marked Applied, Unverified or Unsupported.
- **Field pack** takes two clicks from any property.
- **Inter is bundled** (open licence), so text sizes match on every computer.

## Defects from the brief

| Case | Before | After | Result |
|---|---|---|---|
| Perth Amboy | No-trade and seller-contact conditions dropped silently | Every condition has a status. 3 of 182 show a sale in the last 3 years and 48 have no usable date | Pass. Not used as a filter |
| Central NJ Play | Reported as 83 parcels, no saved contacts | 23 of 83 have a sourced contact by exact parcel ID, and those come first. The filter reads "Has a sourced contact" | Pass |
| West Palm Beach | A bare "Vacant" card in an industrial search | Labelled "Vacant industrial land" and explained. "Strictly industrial" removes it (42 parcels become 41) | Pass |
| Florida designated only | 253-row list that included tracts not designated | 135 confirmed designated parcels only. 1 partial overlap named separately | Pass. The source stops at 900 records, and the screen says so |
| Allentown | Utilities, public ownership and contacts not mentioned. Lease availability read as lease renewal | Each answered separately. Industrial class reported as unsupported | Pass |
| Florida owner lookup | Silent failure | One automatic retry, then "Source unavailable right now. No address was inferred." with Try again | Pass, by forcing the outage |
| Play market | Stayed on Central NJ after a Florida search | Follows the search. If someone picks another market, the difference is stated | Pass |

## Acceptance checks

| Check | Result |
|---|---|
| 1920x1080, 1280x720, 820x1180, 390x844 | Pass. No sideways scroll, main buttons 44px or taller |
| Four panel combinations, resize, keyboard, Escape, reload | Pass, automated |
| 351 Roosevelt Ave, Carteret | Pass. Exact parcel. The contact is shown as an on-site carrier, not an owner |
| Opportunity Zone boundary cases | Pass. Designated, partial, eligible, not designated, not checked and unavailable stay separate |
| Ranking | Pass. Carriers, tenants and operators never count as owner-side |
| Unit tests | 474 of 474 pass |
| Python tests | 119 of 119 pass |
| Browser suites | 41 of 41 pass |

## Walkthrough (scripted, not yet done by a person)

| Task | Steps |
|---|---|
| Find the best opportunity | 1: Best Opportunities Today |
| See the parcel on satellite | 1: outlined automatically. Full Map makes it 2 |
| See a sourced contact | 1: shown on the property card |
| Understand missing evidence | 2: open "What we know and don't know" |
| Export a field pack | 3: Best Opportunities, Add to field pack, Download field pack |

## Second check against the brief, December 29

- **Exact December 24 searches rerun.** Perth Amboy at 7+ acres within 2 miles returns the same 26 parcels, and all six conditions have a status. West Palm Beach at 5 to 10 acres returns the same 42.
- **Zoning** was shown as unknown even where a county tax list prints a code (381 Ocean County parcels). The code now appears, marked for confirmation.
- **Share in designated tracts** now shows under Best Opportunities, not only after an Opportunity Zone search.
- **Zoom** is now tested in all four panel combinations.
- **Still needs a person:** approval of the score weights and market criteria, and the five tasks tried by someone new to the tool.

## Outside test of the live site, December 30

| Finding | Cause | Now |
|---|---|---|
| Perth Amboy, Secaucus and Edison timed out | The state parcel server was slow | Industrial searches in New Jersey read a saved copy of the state's own file: 16,433 parcels. The three searches finish in about 1 second, with the same counts the live service gives (328 for Perth Amboy, 888 for Edison), and work with the state server down |
| Is the saved copy current? | | Each session compares it with the state's "last edited" stamp and says current, older or could not check. The state last edited this file on August 18, 2026 |
| Expand map left the right 41% gray | Pictures for the uncovered area started loading only after the click | They load ahead of time. Coverage right after opening went from 42-69% to 100% |
| 100 Olympic Dr tops the size ranking | It is 79% wetlands or water on the state's 2015 map. State maps do not place it on a landfill | Sites at least half landfill or half wetlands sort last, with the reason shown |
| Map toolbar wraps, center button cut off | Long labels | One row at 1280, 1440 and 1920 pixels |
| Radius of 5 miles | Suggested smaller for speed | Kept at 5. Speed no longer depends on it. 3 miles is now an option |

To refresh the saved copy: `python3 scripts/build-nj-snapshot.py`.

## Not solved, and shown as unknown

- No sale listing, leasing, zoning or utility-capacity source is connected. No property is described as available.
- Contacts are sourced leads. None is a confirmed deed owner or seller, and many phone numbers have not been called.
- Outside Central New Jersey the best results are weak leads with no saved contact.
- Lehigh County and Pennsylvania have no designated-tract list connected.

## Existing tests changed

- `find-declutter-browser`: the phone header limit is now 165px, for the added row of main actions.
- `parcel-rows-browser`: the panel title is for screen readers only, so the spacing check uses the action bar.
- `ownership-research-browser`: this failed at random on the current main branch too. Result cards load published owner names on a timer. The check now requires that mailing fields are requested only for the selected parcel.

## Screenshots

In `docs/executive-experience/`. Contact details are left out on purpose.
