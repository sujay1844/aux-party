# How Aux keeps every phone in time

The goal is one song coming out of many phones without it sounding like an echo. Aux has to do that with a YouTube player it can only steer from outside, over party Wi-Fi, with no server of its own.

This document explains how, in the order the problems come up. For the short version, see the [README](../README.md).

## The shape of it

```mermaid
flowchart LR
  subgraph H[Host's browser]
    R[Room: queue, votes, timeline]
    C[Master clock]
    HP[YouTube player]
  end
  subgraph G[Each guest's browser]
    direction TB
    E[Clock estimate]
    K[Controller]
    GP[YouTube player]
  end
  G -- "add, vote, ping" --> H
  H -- "room, pong" --> G
  E --> K --> GP
  B[PeerJS broker] -. "introduces them once" .- H
  B -. " " .- G
```

The host's browser tab is the server. It holds the room, and guests connect straight to it over WebRTC data channels. The public PeerJS broker only introduces them.

No audio is sent between devices. Each phone streams the song from YouTube itself, and the host sends out only *where in the song everyone should be*.

## A song is a line, not a stream of updates

The host doesn't broadcast "now at 1:03, now at 1:04". It publishes one small object ([`room.ts`](../src/room/room.ts)):

```ts
{ videoId, position, at, playing }
```

That reads as "at host time `at`, the song was at `position`". While it plays, any device can work out the right position for any moment:

```ts
position + (hostTime - at)
```

It changes only when someone plays, pauses or skips. A late or lost network packet can't make the music wobble, and someone joining three minutes in needs nothing special.

When the host picks a song, `at` is set 2.5 seconds in the future, which gives every phone time to load it.

This leaves two problems: knowing the host's time, and getting the player to the right place.

## Problem 1: what time is it on the host?

Phone clocks can disagree by seconds, so each guest measures the difference ([`clock.ts`](../src/sync/clock.ts)). It sends a ping, the host replies with its own time, and the guest assumes the reply was written halfway through the round trip:

```ts
offset = hostTime - (sentAt + receivedAt) / 2
```

That assumption fails when one direction is slower than the other, and on busy Wi-Fi it often is, because packets wait in queues. The error can't exceed half the round trip, so **fast replies are more trustworthy than slow ones**.

Averaging every ping would mix good readings with bad. Instead, a guest keeps up to 60 pings from the last two minutes, takes the fastest fifth, and uses their median. It pings every 150 ms for the first three seconds, then about once a second.

## Problem 2: a player you can't steer precisely

YouTube's player offers `seekTo`, `setPlaybackRate` and `getCurrentTime`. I measured how they behave with the scripts in [`probe/`](../probe) before designing around them:

| | Chrome on a Mac | Safari, iPhone simulator |
|---|---|---|
| Reported time vs the actual video | within about 1 ms | not measured |
| Seek inside loaded video | 50-110 ms | 185-265 ms |
| Seek elsewhere, or starting mid-song | 840-1330 ms | not measured cleanly |
| Position lost per speed change | about 23 ms | about 150-185 ms |

So the position can be trusted, but every correction has a cost, and that cost depends on the device. Seeking to the right place leaves you late by however long the seek took.

### The controller

Ten times a second, [`controller.ts`](../src/sync/controller.ts) compares the player with the timeline and picks one action:

| Error | Action |
|---|---|
| Under 12 ms | Nothing. The phone counts as settled. |
| Under 20 ms, already settled | Still nothing. A correction can be heard, so small drift is left alone. |
| Up to 300 ms | Play 5% faster or slower for a calculated time |
| Over 300 ms | Seek, aiming ahead by this device's usual seek time |
| Over 300 ms after three seeks in a row | A 25% speed change, unless the error is over 4 s |

5% is the finest speed step YouTube honours. For a phone 100 ms behind, with a 20 ms cost per speed change, the sum is:

```
(100 + 20) / 0.05 = 2400 ms at 1.05x
```

### Learning the device

Those costs aren't fixed settings. After each correction the controller waits for the player to settle, then looks at the error that's left. That leftover is how wrong its estimate was, so it adjusts the estimate and does better next time.

It learns three numbers: the lag of a near seek, the lag of a far seek, and the cost of a speed change. They carry over from song to song for as long as the page stays open. Near and far are separate because they differ by about ten times, and one shared average would be wrong for both.

The controller is a pure function: state and a reading in, new state and an action out. That's what makes the next part possible.

## Testing with 150 phones I don't own

[`test/sim.ts`](../test/sim.ts) models a phone: its clock offset and drift, network delay, jitter and packet loss, and its own seek and speed-change costs. Each scenario runs the real clock and controller code on 150 different phones for 90 simulated seconds.

| Scenario | Half are within 30 ms after | 95% are within 30 ms after | Typical error once settled |
|---|---|---|---|
| Home Wi-Fi | 3.5 s | 7.2 s | 4.4 ms |
| Crowded Wi-Fi, 10% loss | 3.9 s | 7.8 s | 6.1 ms |
| Joining 3 minutes in | 5.6 s | 8.5 s | |
| Slow download at the start | 11.0 s | 14.1 s | |
| iPhone-like costs (within 40 ms) | 18.3 s | 26.5 s | 6.1 ms |

iPhones are slowest because each speed change costs them so much. These are simulations, and only as good as the model behind them.

So [`e2e/party.mjs`](../e2e/party.mjs) runs the real thing: a host and two guests in Chrome, real WebRTC, real YouTube. It reads the `<video>` element inside each YouTube frame instead of trusting Aux's own readout. Typical spread between the three is 3-8 ms.

## Bugs that shaped the design

**A slow download looked like a slow phone.** After a skip, players sat about 270 ms apart for several seconds. One seek had been slow because the network was, and the controller learned that delay as the device's own. Every later seek then overshot. Learned lag is now capped at 400 ms for near seeks and 5 s for far ones. In simulation, typical recovery fell from 20.7 s to 11.0 s, and there's a test for it.

**Speed changes weren't free.** Phones kept hovering just outside the target and correcting forever. Each nudge was quietly losing about 23 ms, so it undid part of its own work. Counting that cost, and leaving settled phones alone, stopped the loop.

**A reloaded host could be locked out of its own room.** The broker still held the old connection's name, and PeerJS destroys itself when its first attempt fails that way. Host and guests now build a fresh connection when that happens.

## The room and its rules

- **Guests can only ask.** They send `hello`, `add`, `vote`, `ping` and `search`. The host checks the shape and length of each room request before acting on it, and there's no "play" message to forge.
- **Votes** are one per guest per song. Guests see counts, never each other's ids. Identity is a random id in the browser's storage, so a determined friend can vote twice from a private window. For a party, that beats making people sign in.
- **Adding a song that's already queued** counts as a vote for it. Each guest can have five songs waiting.
- **The host decides.** Votes only sort the list. The top vote plays by itself when a song ends and the host hasn't picked, and the host can turn that off.
- **Room codes** are five letters from an alphabet without I, L or O, since codes get shouted over music. That gives about 6.4 million codes. A code is the only thing protecting a room, so treat it like an open door to friends.
- **Reloading the host page** restores the room from local storage, and guests reconnect.

## What can still go wrong

- **No physical phone has been tested yet.** Everything above comes from Chrome on a Mac, an iPhone simulator and the simulation.
- **Matching video isn't matching sound.** Aux lines up positions in the song. The delay between a player and the air, above all over Bluetooth, is invisible to a web page. Each guest has a Timing slider for that.
- **Some networks block direct connections.** That needs a TURN relay. PeerJS lists two by default, but their addresses no longer resolved when I checked in December 2026, so assume there's none. Being on the same Wi-Fi is the reliable setup, though guest networks that isolate devices will fail.
- **Phones stop YouTube when the screen locks**, and iPhones need one tap before the first song.
- **Ads** can play on one phone and not another. That phone catches up afterwards.
- **The party ends with the host.** If that tab closes, nobody can add or vote until it's back.

## What I'd do next

1. Test in a real room with real phones, recording the sound to measure the gap between speakers.
2. Run a TURN relay, so guests on mobile data can join reliably.
3. Remember each device's learned costs between visits, so iPhones settle faster the second time.

To watch the controller work, add `?debug` to the address before joining. Each correction is listed as it happens.
