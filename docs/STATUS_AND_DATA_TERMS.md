# Capital Radar: current status, ownership and data terms

Last updated December 14, 2026. This page supersedes the "pilot" wording in older dated notes in this folder, which are kept as history.

## Where it runs

- Live site: this repository's GitHub Pages site. The address is shown on the repository's home page.
- The site is rebuilt and published on every change to `main`.

## What has been checked

| Check | Status |
|---|---|
| Deployed site serves the current build | Confirmed after each release, most recently December 14, 2026 |
| Automated tests on every change | 459 unit tests, 119 Python tests and 37 browser suites run against recorded public-data fixtures, at desktop, tablet and phone sizes |
| Hands-on review of the deployed site | Repeated rounds between December 2 and December 14, 2026 covering New Jersey and Florida searches, the entry screen, the map, ownership and exports; each round's findings were fixed and released |
| New Jersey statewide parcels | Connected and used in the hands-on reviews |
| Palm Beach County parcels | Connected; live queries sampled |
| Broward, Miami-Dade, Martin and St. Lucie | Connected adapters; less hands-on coverage than New Jersey and Palm Beach |
| Northampton County, PA | Connected adapter; hands-on confirmation on the deployed site still to be recorded |
| Lehigh County, PA | Adapter prepared; hands-on confirmation on the deployed site still to be recorded |

Automated tests use recorded fixtures, so they prove the app's behaviour, not that every county service answers on a given day. A county service that is slow or offline is reported in the app as a source error; no result is invented.

## What it is for, and what it is not

Capital Radar is a sourcing and screening tool for off-market land, covered land and outdoor storage, Opportunity Zone targets and multi-parcel assemblies, built on public parcel records.

It does not hold listings, asking prices, rents, lease terms, clear heights or sale comparables. Those come from a listings service or a team's own records. The deal pipeline bridge (Data & Export) lets a team lay a listings export over the map and send shortlists to a deal pipeline as a CSV; see [the pipeline bridge guide](PIPELINE_BRIDGE.md).

## Ownership

Maintained by the owning organization's BI Solutions & Technology function. Early commits come from the maintainer's personal GitHub account, from the period before the repository moved into the organization's GitHub account.

Whether the tool is approved for a particular business use is a decision for the business owner of that use. This page lists what to review; it does not grant that approval.

## Where contact leads come from

Contact leads are assembled from public records: federal motor-carrier registrations (USDOT / FMCSA), New Jersey Department of Environmental Protection site records, New Jersey business filings, and county and municipal tax lists. Details are in [public data coverage](PUBLIC_DATA_COVERAGE.md).

- Every lead carries a role label that says where the name came from, for example a carrier registered at the address or the recipient of the tax bill. A tenant, carrier or mailing recipient is never presented as the deed owner.
- No lead is a verified deed owner. Confirm ownership from the deed or county record before any formal offer.
- Phone numbers and email addresses are business contact details published in those records. They can be out of date.

## Using leads for outreach

Outreach built on these leads is subject to the same rules as any other sourcing list, including the rules that apply to commercial email and to telephone and text outreach. Have the outreach process reviewed by whoever handles compliance for the business before sending. This page is not legal advice.

## Known limits

- Access to contact leads is by a shared entry code. Named sign-in for the executive team is planned and not yet in place.
- Saved research, loaded pipeline files and notes stay in the browser they were created in. There is no team sync.
- Coverage is New Jersey, the listed South Florida counties and the Lehigh Valley adapters (Lehigh and Northampton, PA). Other markets are being scoped one county at a time.
