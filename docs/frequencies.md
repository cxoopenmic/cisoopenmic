# Frequencies web entry

The mobile-first page keeps the four existing channel images and compact header. Radar, Amplify and Echo state that audio is not yet available. Resonance links to the existing My Account library, where availability is checked for the signed-in participant. The landing page does not claim that a particular participant has playable audio.

`?lang=fr` selects French and carries that language into the Frequencies listener. Switching languages updates the URL without introducing preference storage. The existing account, editorial workspace, privacy and terms destinations remain in place. CxO Open Mic Inc. retains ownership.

Deploy through the existing site publication path after the CMS listener change. No assets, account routes, authorization or audio storage are replaced. Verify 320px and desktop layouts, both language directions, the account link and editorial link. The prior site deployment is the rollback point.


## Device playback progress (legacy player v3)

Player v3 stores only protected recording paths, playback seconds, duration and update time in `localStorage` (`frequencies.progress.v1`). It keeps up to 100 bookmarks for 90 days. Progress is specific to this browser/device, shared by people using that browser profile, and is not account-synced. Clearing site data clears progress. No session token, identity, narration wording or audio bytes are stored. Storage errors do not prevent listening.

Progress is saved periodically, on pause/seek, and when the page is hidden or left. Reopening offers Resume without autoplay; metadata from the authorized media request is required before seeking. Finished recordings and Start over remove the bookmark. Home offers the most recently saved recording only if it is in the current authorized projection. Withdrawn recordings cannot be revived by a bookmark; the byte endpoint retains all access checks.

Deploy website player-v3.js before the CMS reference and CSS. Older versioned players remain for rollback.


## Account-synced progress (player v4)

The CISO Frequencies listener uses `GET/POST /account/resonance/progress` to save playback position across devices signed into the same account. CMS obtains the stable account ID through the existing CRM account binding's `listeningIdentity` method, which uses current CISO authorization and returns only the account ID. IMS rechecks the participant's current released audio inventory on each read/write. Survey-only sessions can continue listening but must sign into My Account to sync.

CMS migration `1012_frequencies_progress.sql` stores recording path, position, duration, revision, and server update time by account. No media bytes, narration text, credentials, or profile fields are stored. Restart and completion retain a zero-position revision so stale devices cannot resurrect an old bookmark. Writes use atomic revision checks; a conflicting tab is told to refresh rather than overwriting another device. An opaque account scope also prevents an open tab from applying its old progress after the browser switches accounts. POST requires a matching Origin and JSON body, with bounded input. All responses are private/no-store.

The player loads account progress on opening, never autoplays, and saves every 15 seconds while progressing plus pause/seek/background/page exit. Saves are serialized. Failed saves are visibly marked as not synced and can retry while the page remains open; no offline sync queue is persisted. An abrupt browser kill or network loss can lose progress since the last acknowledged save. Prior v3 device bookmarks are never silently imported: when there is no account bookmark, Options offers an explicit import of that device's saved position. V4 does not write progress or account identifiers to local storage.

Deploy CRM's identity method and the website v4 asset before CMS (whose normal deployment applies the additive migration). Verify exact releases, unauthorized endpoint denial, and two independent signed-in sessions: save on one, reopen and resume on the other, then test Start over and stale-write handling. Roll back CMS first and retain the additive table/data. Account progress is retained until reset; completed/reset rows retain only their zero position and revision metadata.


## Persistent mini-player (player v5)

Starting a recording opens a compact player above the listening navigation. Home, Library, Channels, recording details, and browser Back/Forward retain the same audio element, position and playback speed. Tap its title to return to the recording; pause/resume works from any listening view. Close saves the current position and releases buffered media. Account progress and explicit legacy imports retain v4 behavior.

Navigation fetches fresh private HTML and rechecks the active recording against its current authorized edition plus the account scope. Denied or withdrawn media stops; a changed account reloads into the current session. A transient navigation failure keeps the current view and displays a retry message. Only same-origin Frequencies listening routes in the current language are intercepted. My Account, editorial articles, language changes, downloads and modified/new-tab clicks retain normal browser navigation. Closing/reloading the app stops playback; reopening offers the saved position without autoplay. This is not offline playback or a guarantee of OS background execution.

Deploy the website v5 asset before the CMS shell reference. No new database migration or CRM change is required. Roll back CMS to the v4 reference first; retain older assets. Validation: both full suites, v4/v5 account-sync regression tests, DOM navigation/race/withdrawal tests, and synthetic audio in the mobile browser at 390px and 320px.


## Library, Now Playing and Save for later (player v6)

The library searches authorized edition titles, event titles, cities and voices, ignoring case and accents. Combine listening status (New, In progress, Finished, Saved for later), channel and audio/text filters. Only Resonance currently supplies participant editions; other channel options should be added when those sources are integrated. Search and filters live in the URL, with no search requests or local storage. Durations appear when known from account playback history; the library does not preload every audio file. Empty results and account-service outages are explicit. Native edition links/audio still work without JavaScript.

Recording details are the Now Playing view, with existing channel artwork, expanded titles, playback speed/skip/seek controls, save control and expandable transcript. The mini-player hides while its full player is on this view and returns when browsing. The same audio element continues playing throughout. Text-only details have a reading title. English and French layouts support narrow phones and desktop.

`GET/POST /account/resonance/saved` stores edition-level Save for later by the CRM-authorized stable account ID. The endpoint applies the same CISO host, account session, Origin/JSON, scope, bounded body and current IMS participant-edition checks as progress. It also supports released text editions. GET filters out editions no longer authorized; saved rows never grant access to text or audio. A removed bookmark retains a false tombstone and revision to prevent stale devices re-adding it. Conflicts show the latest server state and ask the listener to retry deliberately. Saves are acknowledged before displaying success; failure does not optimistically claim a save. Reads refresh on app opening and navigation, not by live push. No audio bytes, titles or credentials are stored in the save table.

Migration `1013_frequencies_library.sql` adds the saved-edition table and an explicit completion flag on progress. Completion remains position zero for compatibility with older players; v6 distinguishes completion from Start over. Existing zero-position rows default to not completed because historical completion cannot be inferred. For editions with multiple narrations, In progress takes precedence, then Finished if any narration was completed, otherwise New. Retain the additive schema and bookmark data on rollback.

Release website player-v6.js first, then deploy CMS with the migration before exposing the new shell. No CRM or IMS deployment is needed. Roll back CMS to the previous shell and retain v5/v6 assets. Validate account isolation, stale saves, withdrawn editions, completion/reset, filtered URLs, independent sessions, French/mobile layout and continuous audio between library and Now Playing.


## Listening queue (player v7)

Each released narration offers Play next and Add to queue in library rows and in Now Playing → Options. Play next puts that narration first; Add to queue puts it last. Each audio path appears at most once, with up to 50 queued recordings. The current unfinished recording cannot be queued again. The header opens an accessible queue dialog with move up/down, remove, clear and Play next now. Clearing or editing the queue does not stop current playback, but cancels any pending handoff. Escape closes the dialog and restores focus.

Continue automatically is off by default. When enabled, finishing the active recording starts the next queued narration while preserving the current browsing view. Playback resumes an existing account bookmark and retains completion tracking. A narration is removed from the queue only when playback starts successfully. Next-item access is rechecked through fresh private edition HTML, the current account scope and protected media URLs; withdrawn items are removed and playback waits for an explicit next action. Network or browser autoplay failures retain the item and offer retry/open-recording recovery. Account access changes clear the queue and stop playback.

The queue and automatic-playback choice exist only in memory for the current page session. They survive Frequencies in-app navigation, but reset on reload, language switch, closing the app or navigating outside the listener. They are not account-synced or stored offline. Saved editions and playback progress remain account-synced as before. No new API, schema, CRM or IMS change is needed.

Deploy website player-v7.js before the CMS reference and queue styles. Roll back CMS to player-v6 first and retain prior assets. Tests cover ordering/deduplication, explicit continuation, saved-position restoration, media identity across navigation, cancellation, withdrawn access and playback failure. Browser verification used synthetic recordings at 390px/320px, including French and a real automatic handoff.
