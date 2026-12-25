# Aux

One YouTube song, playing in time on every phone at the party. No accounts, no app. The host opens a room; guests join with a five-letter code or QR code, add songs and vote. The host picks what plays.

```bash
npm install
npm run dev      # then open the printed URL
npm test         # room rules, and the sync engine against 150 simulated phones per scenario
node e2e/party.mjs   # real host + 2 guests in Chrome, real YouTube (dev server on 127.0.0.1:5199)
```

`npm run build` produces a static site in `dist/`. Any static HTTPS host works; there is no server to run.

## How it works

- **The host's browser is the server.** It holds the room, queue, votes and master clock (`src/net/host.ts`, `src/room/room.ts`). Guests connect to it directly over WebRTC and can only *ask*; every rule is enforced on the host. Reloading the host page restores the room.
- **Shared clock** (`src/sync/clock.ts`). Guests ping the host and trust only the fastest replies, since slow ones were queued unevenly.
- **Staying in time** (`src/sync/controller.ts`). Big errors get a seek; small ones a 5% speed change, the finest step YouTube honours. Each device learns how long its own seeks take and what a speed change costs it.

## What was measured

| Real YouTube player, Chrome on a Mac | |
|---|---|
| Player clock vs the actual video | within about 1 ms |
| Seek inside loaded video | 50-110 ms |
| Seek elsewhere, or starting mid-song | 840-1330 ms |
| Lost each time the speed changes | about 23 ms |

The scripts that produced these are in `probe/`.

## Limits

- **Three outside services:** YouTube, the free PeerJS broker (introduces devices, then steps aside) and Google's STUN server. There is no TURN relay, so a guest on mobile data may fail to connect. Same Wi-Fi is the reliable setup.
- **The screen must stay on.** Phones stop YouTube when the page is hidden or locked.
- **Speakers add their own delay** that a browser cannot measure, Bluetooth above all. That is what the Timing slider is for.
- **Ads** can play on one phone and not another. That phone catches up afterwards.
- **Search needs a YouTube Data API key**, kept on the host's device. Google allows about 100 searches a day. Pasting links needs no key.
