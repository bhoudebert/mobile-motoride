# 0055. Roaming rides from the position alone

- Status: accepted
- Date: 2026-12-12

## Context

A rider wants to go and explore with no roadbook and no destination, keep the track, and still have the speed limit and the camera
warnings. Everything the ride screen warns of comes from a line: limits, cameras and countries are placed along it when the
roadbook is prepared. A roaming rider has no line.

## Decision

Roaming is its own small screen and hook, not a roadbook without a line. It reuses the recorder, the limit sign, the live limit,
the crash alert and the camera policy. The limit is map-matched from the last positions, through the rider's server when there is
one (`POST /trace`, agentRide ADR 0061), which allows asking twice as often as of the shared public service. Cameras are loaded
around the rider and filtered by heading.

## Consequences

The limit lags the sign on the road by a few seconds and needs the network. Without a line a camera of a parallel road can be
warned and one just after a sharp bend missed. There are no corner warnings or turn instructions, and no live share yet. If the
lag proves too long on the bike, the next step is to load the roads and their limits around the rider and match them on the phone.
