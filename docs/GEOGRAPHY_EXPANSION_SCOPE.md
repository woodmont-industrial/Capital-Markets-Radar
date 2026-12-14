# Geography expansion: scoping notes

December 14, 2026. A first look at which requested markets publish parcel data as a public map service. Nothing here is wired into the app yet. Each source still needs a hands-on query test from a normal browser, a field mapping (acres, use class, parcel ID, address) and a read of its terms before it is connected.

| Market | Public parcel service found | Notes before wiring |
|---|---|---|
| Rockland County, NY | New York State "NYS Tax Parcels Public" service (`gisservices.its.ny.gov/arcgis/rest/services/NYS_Tax_Parcels_Public`) | One statewide layer covers every county that agreed to share. Rockland is on the state's published list. Updated annually. |
| Suffolk County, NY | Same statewide service | Suffolk is on the state's published list. |
| Nassau County, NY | Not confirmed | Nassau was not seen on the state's list of sharing counties. Needs a check of the county's own GIS. |
| Philadelphia, PA | City of Philadelphia ArcGIS services: Department of Records parcels (`DOR_Parcel`) and Water Department parcels (`PWD_PARCELS`) | Public and queryable. Parcel IDs differ between city departments, so joining to assessment data needs care. |
| Montgomery County, PA | County server (`gis.montcopa.org`, Montgomery County Parcels) and a 2024 copy on the state's PASDA service | County server to be tested first. |
| Berks County, PA | County parcels on PASDA (January 2026) and a county assessment service (`gis.berkspa.gov`) | County terms require a visible source credit on anything derived from the data. |
| Bucks County, PA | County parcels on PASDA (May 2026) | The PASDA listing carries "Not for commercial use or resale". Needs a terms review before any business use. |
| Luzerne County, PA | Not confirmed | Only seen in a statewide index. Needs a direct check. |
| Lehigh County, PA | Adapter already prepared in the app | Needs the hands-on query test that has not been recorded yet. |

## Suggested order

1. Lehigh: the adapter exists; it needs the test.
2. Rockland and Suffolk together: one service, one adapter.
3. Philadelphia.
4. Montgomery and Berks.
5. Bucks, Nassau and Luzerne after their open questions are answered.

## What each new market will and will not have

Parcel boundaries, acreage, a use or class code and a parcel ID are the realistic baseline. Building size, year built and sale history vary by county. Flood, wetlands and Opportunity Zone screening come from federal layers and apply everywhere. Contact leads are separate research and are not created by connecting a county.
