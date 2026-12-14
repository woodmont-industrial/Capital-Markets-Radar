# Deal pipeline bridge

Found under **Data & Export → Deal pipeline bridge**. Everything runs in the browser; no file is uploaded.

## Weekly sweep in three steps

1. **Load your pipeline CSV (optional, once).** Export the deals from your pipeline as a CSV and load it. Two things happen:
   - The export adopts that file's column names and order, so it imports back without re-mapping.
   - Properties already in the pipeline are recognised by street address or parcel number. They get an "In pipeline" tag on their result card.
   The column layout and the addresses and parcel numbers are remembered on this browser until you choose **Forget loaded pipeline**. Nothing else from the file is kept.
2. **Run your searches, then Export current results (CSV).** Properties already in the pipeline are left out unless you untick the box. Columns the tool has no data for (for example deal stage or broker) stay in place and empty, and the status line names them.
3. **Import the CSV into your pipeline.**

Without a loaded pipeline file the export uses a standard layout: deal name, address, city, state, zip, county, property type, deal type, land area, building size, year built, parcel ID, latitude, longitude, Opportunity Zone, assessed value, last recorded sale, lead company, lead role, lead phone, lead email, source, source URL and notes.

Contact columns are filled only while contacts are unlocked. The lead role always states where the name came from and that it is not a verified deed owner.

## Listings overlay

Load a CSV exported from a listings service your team licenses.

- Rows with latitude and longitude appear on the map as gold markers. Tapping one shows that row's building specs, such as clear height, size and asking price, whatever columns the file has.
- Rows without coordinates are counted and not mapped.
- When a listing's street address matches a current result, its specs are added to that property's notes in the pipeline export.

Listings are held in memory for the open tab only. They are not saved, not uploaded and not added to the repository. Check your listings licence before sharing an export that contains listing data.

## Matching rules

- Addresses match on street number and street name, with common spellings treated alike (Avenue and Ave, West and W). When both sides have a city, the city must agree.
- A street with no number is not matched by address.
- Parcel numbers match when they are identical after removing punctuation.

A match means "probably the same property". Check before discarding a lead on that basis.
