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
