# Indoor Studio · Northland Nomads

Indoor soccer match tracking, player ratings and reports. This edition uses the original V3 Beta weights, calculation engine, browser storage key and backup formats.

## Open the app

Extract the entire ZIP into a folder and open **index.html** in your browser. Keep the folders and files together. All fonts, icons and artwork are included.

## Update an existing installation

1. In your current app, use **Export backup**. Save the JSON file somewhere private. Save any in-progress match first, since a backup contains saved matches and weights.
2. For GitHub Pages, copy the extracted contents to the existing publishing directory, including **assets**, **player-photos** and **icons**. Keep your existing site address. For desktop use, keep the original folder path if possible.
3. Reopen the app in the same browser and check **Match library**. A new address or browser starts with separate storage.
4. If you need to restore records, open **Data & settings** from the gear or mobile menu. Under **Import matches**, select **Merge** and import your JSON backup. This updates matching IDs and keeps unrelated matches. **Replace** overwrites the library after confirmation and can restore the current weights saved in a JSON backup.

Keep match backups off public websites and repositories. Matches stay in browser storage. Devices and different web addresses do not sync. Browser storage for local files can vary.

If stored records cannot be read, the app pauses local saving instead of overwriting them. It shows readable matches when possible and offers **Download original saved data** for recovery. Keep that file private. Export any new work separately before closing the app; do not clear browser storage.

## Team roster

The Roster tab includes the 15 Northland Nomads players. Filter by position or search by name. Open a profile to see the player’s details, session totals and recent match reports. Select Compare to view two players or two sessions side by side.

**New match** on a profile begins a fresh performance for that player. **Roster** beside Player name in Match Studio fills in the player, team and default role while retaining the events in the current draft. You can still type a name.

Roster totals match saved names regardless of capitalization and spacing. Nicknames like Zava remain separate. To associate a saved match with a roster player, edit that match in Match library, select the player and save the update.

Choose **Session 1**, **Session 2** or **Session 3** in Match details. Changing the match date leaves the session unchanged. A new installation starts on Session 1. A new match keeps your previous selection unless you start it from a profile filtered to a specific session.

Existing matches and manual totals keep their original backup IDs. Session 1 uses `2026`, Session 2 uses `2027` and Session 3 uses `2025`. Session 3 starts empty when there are no records for that ID. A dash means no data has been recorded. The profile’s **Edit totals** control replaces individual counts for a single session. Clear a value to calculate it from saved matches again. Average ratings only include saved matches. Full JSON backups carry manual session totals. CSV files carry individual matches.

Roster names, positions and portraits are static parts of this package. Anyone with access to the published files can see them. Use private hosting to keep the roster private. Match entries and manual totals remain in the local browser.

## Track a match

- Enter player and game details. If you choose mixed positions, the shares must add to 100%.
- Collapse **Match details** when finished. Tap a category in **Score breakdown** or **Match events**, then type counts or use the plus and minus buttons.
- Use **Preview report** to review a draft. **Save match** stores the performance and opens a report. Use **New match** for the next game.
- Open **Match library** to find saved performances. Use **Analytics** for past ratings. The **Methodology** page includes all 40 event definitions and position factors.
- The moon or sun button switches between light and dark themes.

Full JSON backups and library CSV files can be imported. Single-match JSON reports can also be imported. Individual report CSV files are intended for review. Use **Print / PDF** to open the system print dialog.

## Installation and maintenance

For home-screen installation, serve the app over HTTPS. Load it online once so the service worker can cache the files. After changes to the offline assets, increment the cache name in **service-worker.js**.

The app is plain HTML, CSS and JavaScript. No build step is required. Inter is bundled under the SIL Open Font License in **assets/Inter-OFL.txt**.
