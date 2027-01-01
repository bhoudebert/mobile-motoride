# Roadmap

Done work is removed from this list; what was learnt is added.

## Next

- **Ship to the stores** ([`docs/SHIPPING.md`](docs/SHIPPING.md)): each release builds the Android files (signed `.aab` and `.apk`,
  ADR 0030) and a signed iOS build that goes to TestFlight (ADR 0042); both run on real phones. Still missing: the listings
  (Play, App Store), a privacy policy and the store declarations.

- **Rent a server from the app** (ADR 0047, 0048; spec `hosted-server`): designed, not built. First a spike of the purchase library on a
  CI-built dev client, then the screens against mocks of `GET /me` and the sidecar's API.
- **Offline basemap, for long rides.** A map saved around a roadbook covers a day loop (ADR 0023); a ride too long for
  4,000 tiles, or a route to a place, still needs a regional PMTiles extract or a self-hosted tile server (ADR 0007).
- **Remember the basemap choice** between sessions (it resets to Light).
- **Map-matching quality.** Snap with heading and speed to survive parallel
  roads and hairpin stacks.
- **More languages.** English and French are in (ADR 0032); a third is one more table of messages. Roadbook texts stay in the
  language agentRide wrote them in; roadbooks in several languages are agentRide's job.
- **Follower mode and alerts that notify.** Today a crash only marks a live ride for whoever has its page open (ADR 0039). Next: Android follower polling with
  local notifications (free, no push), a push gateway for iOS, or a server that texts or emails the contact.
- **Crash alerts that need no live share.** Detection raises an alert, and only a ride shared live tells anyone automatically; a server that holds the
  emergency contact (ADR 0028) could send the message itself, which the app cannot do (Play restricts silent SMS).
- **Gauges, next**: validate GPS-path lean on real rides and against reference instrumentation; investigate full-rate gyroscope roll
  fusion with the GPS estimate; show the best corner in "My rides"; check the sensors' signs on iOS (the gauges are Android
  only for now, ADR 0031).

- **Camera direction from `forward`/`backward`.** OpenStreetMap's relative values are not exported (they are relative
  to the way, not the route); resolve them against the way's direction so more cameras know which traffic they watch.

## Later

- **Traffic, what is left**: the colour on the route and the chip are built (ADR 0040, with the server in agentRide ADR 0030). Traffic is France only for now (open data, agentRide ADR 0042): Belgium has no working open real-time feed as of 2026-10-23 (the Flemish MIV and
  DATEX feeds do not answer; Wallonia and Brussels publish events only), other countries on request. Later: a
  word before a jam, incidents (closures, accidents) beside the flow, and a point every 5 km.
- **Junction guidance, the producer**: the app shows roundabout exits and lanes (ADR 0018); agentRide must write the
  `junctions` into the roadbook file from OpenStreetMap (roundabout exits, `lanes`, `turn:lanes`). Until then only the
  scripted rides show it.
- **Cameras: confirm Italy and the United Kingdom**, check the French zones against the protocol on real roadbooks and
  have a lawyer review the feature before a public release (ADR 0021). Roadbooks, GPX files and routes to a place that do
  not say their countries get no camera warning: agentRide writes them for new exports.
- **The share target (ACTION_SEND)** so a route app's Share button reaches the app, and our own Valhalla and Overpass
  when many riders complete GPX files (the public ones are slow on a busy day, ADR 0026).
- **The server, the rest of it** (ADR 0028): the setting, **live sharing** (ADR 0029), the **roadbooks of the rider's library**
  (listed, downloaded and updated in the app) and the **rides** (sent to the server, listed with the phone's, saved to a phone,
  removed from the server) are built. Still to come: an in-app scanner for the invitation's QR code (the phone's camera opens it
  today), alerts to followers (no news for 10 minutes, a long stop) and a self-hosted copy of the map library on the follower's page.
- **Limits and roundabouts for a destination route.** A route to a place has turns and corner warnings but no speed
  limits or junction guidance (they come from agentRide's tracing): trace it in the app or in the backend (ADR 0022).
- **Recent places and a saved destination route**, and a search biased to where the rider is.
- **Accounts, and sync of the settings.** Roadbooks and rides already live on the rider's server; the settings (language, look, gauges, voice, fuel range) stay on each phone (ADR 0004).
