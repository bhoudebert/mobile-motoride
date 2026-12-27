# Roam Specification

## Purpose

Ride with no roadbook and no destination: the ride is recorded, and the rider is told the speed limit and the dangers around them.

## Requirements

### Requirement: Roam from the home screen

The home screen SHALL offer "Roam". It SHALL open a screen whose map follows the rider, turned the way they go, with their speed, the speed limit sign and an End button, and SHALL give no turn instruction and no corner warning (there is no line ahead). The screen SHALL stay awake and the GPS SHALL keep running with the phone's ride notification. Without the location permission it SHALL say so, and End SHALL leave at once.

#### Scenario: Going for a ride

- **WHEN** the rider taps Roam and allows the location
- **THEN** the map follows them with their speed and the limit, and nothing tells them where to turn

### Requirement: A free ride is recorded

A free ride SHALL be recorded as any ride on the phone's GPS (spec ride-recording), named "Free ride", and saved as completed when it ends. When lean or braking is on and the phone is calibrated (spec instruments), each point SHALL carry the lean and the G readings, as on a roadbook. End and the phone's Back SHALL ask before ending it. Crash detection, when on, SHALL watch it; there is no live share in this version.

#### Scenario: Ending

- **WHEN** the rider ends a free ride
- **THEN** it is in the journal as "Free ride"

#### Scenario: Lean on a free ride

- **GIVEN** lean is on and the phone is calibrated
- **WHEN** the rider ends a free ride
- **THEN** the GPX has a lean and a G on each point and My rides shows the peak leans

### Requirement: The limit of the road, quickly

While roaming the limit SHALL be that of the road under the rider (spec speed-limits, "found live"). With a server of the rider's own it SHALL be asked at most every 4 seconds and 40 m, of `POST /trace` first and of the public service when the server cannot answer within 3 seconds; without one, every 8 seconds and 80 m of the public service. A limit older than 90 seconds SHALL give way to the unknown sign. Over the limit the sign SHALL turn red and the phone SHALL vibrate, as on a roadbook.

#### Scenario: No signal

- **WHEN** no answer comes for 90 seconds
- **THEN** the sign reads unknown, never an old limit

### Requirement: Cameras around a free ride

The cameras within 5 km SHALL be asked of the public Overpass service, again once the rider is 2 km from where they were asked, and again after 30 seconds when they could not be had. A camera SHALL be warned only when it lies within 30 degrees of the rider's heading and watches their direction, once per approach, on screen and by voice (voice setting, "zone"). What may be said follows the country (spec danger-zones, ADR 0021): the stricter of the rider's country, taken from the matched road, and the camera's (asked for France, Germany and Switzerland); in Belgium 600 m ahead with its place on the map, in France a danger zone with a length by the road's limit, no camera named and none drawn, and nothing where the rider's country is not yet known.

#### Scenario: A camera in France

- **WHEN** a roaming rider in France comes within the zone of a camera ahead
- **THEN** they are told of a danger zone and its length, and no camera is named or drawn
