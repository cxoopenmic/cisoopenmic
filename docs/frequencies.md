# Frequencies web entry

The mobile-first page keeps the four existing channel images and compact header. Radar, Amplify and Echo state that audio is not yet available. Resonance links to the existing My Account library, where availability is checked for the signed-in participant. The landing page does not claim that a particular participant has playable audio.

`?lang=fr` selects French and carries that language into the Frequencies listener. Switching languages updates the URL without introducing preference storage. The existing account, editorial workspace, privacy and terms destinations remain in place. CxO Open Mic Inc. retains ownership.

Deploy through the existing site publication path after the CMS listener change. No assets, account routes, authorization or audio storage are replaced. Verify 320px and desktop layouts, both language directions, the account link and editorial link. The prior site deployment is the rollback point.


## Device playback progress

Player v3 stores only protected recording paths, playback seconds, duration and update time in `localStorage` (`frequencies.progress.v1`). It keeps up to 100 bookmarks for 90 days. Progress is specific to this browser/device, shared by people using that browser profile, and is not account-synced. Clearing site data clears progress. No session token, identity, narration wording or audio bytes are stored. Storage errors do not prevent listening.

Progress is saved periodically, on pause/seek, and when the page is hidden or left. Reopening offers Resume without autoplay; metadata from the authorized media request is required before seeking. Finished recordings and Start over remove the bookmark. Home offers the most recently saved recording only if it is in the current authorized projection. Withdrawn recordings cannot be revived by a bookmark; the byte endpoint retains all access checks.

Deploy website player-v3.js before the CMS reference and CSS. Older versioned players remain for rollback.
