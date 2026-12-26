# Aux

One YouTube song, playing in time on every phone at the party. No accounts, no app. The host opens a room; guests join with a five-letter code or QR code, add songs and vote. The host picks what plays.

**[Try it live](https://aux-party-nine.vercel.app)**: open it on a laptop, host a room, then scan the code with your phone.

https://github.com/user-attachments/assets/ff35bda9-cb92-44df-ac17-a0f67e253231

The demo is 73 seconds, with sound. If it doesn't play here, [open the file](demo/aux-demo.mp4). It was recorded live in Chrome on one Mac; the device frames are drawn, and the waits while people connect are cut.

<p align="center">
  <img src="demo/join.png" width="31%" alt="Joining a party: a five-letter room code, a name and a Join button">
  <img src="demo/vote.png" width="31%" alt="A guest's phone: the song playing 1 ms off, above a queue ranked by votes">
  <img src="demo/host.png" width="31%" alt="Hosting from a phone: QR code, Pause and Skip, and a Play button on each queued song">
</p>
<p align="center">Join with a code, vote on what's next, or host from your own phone.</p>

## Run it

```bash
npm install
npm run dev      # then open the printed Network URL, not localhost, so phones can join
npm test         # room rules, and the sync engine against 150 simulated phones per scenario
node e2e/party.mjs   # real host + 2 guests in Chrome, real YouTube (dev server on 127.0.0.1:5199)
node demo/record.mjs  # films demo/aux-demo.mp4 (same dev server, needs ffmpeg)
node demo/shots.mjs   # takes the phone screenshots (same dev server, needs ffmpeg)
```

`npm run build` produces a static site in `dist/`. Any static HTTPS host works; there is no server to run. Pushes to `main` deploy to Vercel.

## How it works

- **The host's browser is the server.** It holds the room, queue, votes and master clock (`src/net/host.ts`, `src/room/room.ts`). Guests connect to it directly over WebRTC and can only *ask*; every rule is enforced on the host. Reloading the host page restores the room.
- **Shared clock** (`src/sync/clock.ts`). Guests ping the host and trust only the fastest replies, since slow ones were queued unevenly.
- **Staying in time** (`src/sync/controller.ts`). Big errors get a seek; small ones a 5% speed change, the finest step YouTube honours. Each device learns how long its own seeks take and what a speed change costs it.

**[The full story](docs/how-it-works.md)** covers the clock maths, the correction loop, the bugs that shaped it and what is still unproven.

## What was measured

| Real YouTube player | Chrome on a Mac | Safari, iPhone simulator |
|---|---|---|
| Player clock vs the actual video | within about 1 ms | not measured |
| Seek inside loaded video | 50-110 ms | 185-265 ms |
| Seek elsewhere, or starting mid-song | 840-1330 ms | not measured cleanly |
| Lost each time the speed changes | about 23 ms | about 150-185 ms |

One host and two guests in Chrome windows on one Mac stayed 3-4 ms apart. That compares video positions, not sound in a room, and no physical phone has been tested yet. Add `?debug` to the address to watch a device's corrections live.

The scripts that produced these are in `probe/`.

## Limits

- **Three outside services:** YouTube, the free PeerJS broker (introduces devices, then steps aside) and Google's STUN server. There is no working TURN relay, so a guest on mobile data may fail to connect. Same Wi-Fi is the reliable setup.
- **iPhones need one tap on the video** after joining, because Safari blocks sound until then. Later songs start by themselves.
- **The screen must stay on.** Phones stop YouTube when the page is hidden or locked.
- **Speakers add their own delay** that a browser cannot measure, Bluetooth above all. That is what the Timing slider is for.
- **Ads** can play on one phone and not another. That phone catches up afterwards.
- **No API key needed.** Typing a song name opens YouTube's own search; paste the link back. On a phone, leaving the page pauses that phone until it returns.
- **Search inside Aux is optional** and needs a YouTube Data API key, kept on the host's device. Google allows about 100 searches a day.

## Demo music

- Alan Walker - Dreamer (BEAUZ & Heleen Remix) [NCS Release], https://ncs.io/bh_dreamer
- Egzod, Maestro Chives, Neoni - Royalty [NCS Release], https://ncs.io/royalty

Music provided by NoCopyrightSounds.

## License

[MIT](LICENSE) for the code. The songs belong to their owners.
