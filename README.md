<div align="center">

<img src="images/nosflare.png" alt="Nosflare" width="480">

**A fast, serverless [Nostr](https://github.com/nostr-protocol/nostr) relay that runs on your own Cloudflare account.**

[![Release](https://img.shields.io/github/v/release/Spl0itable/nosflare?style=flat-square&color=ff6a1f)](https://github.com/Spl0itable/nosflare/releases)
[![License](https://img.shields.io/badge/license-MIT-ff6a1f?style=flat-square)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-ff6a1f?style=flat-square&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![Nostr NIPs](https://img.shields.io/badge/nostr-21%20NIPs-ff6a1f?style=flat-square)](#supported-nips)

<a href="https://deploy.nosflare.com/"><img src="images/button-deploy.svg" alt="Deploy in One Click" height="44"></a>
<a href="#manual-setup"><img src="images/button-setup.svg" alt="Manual Setup" height="44"></a>
<a href="#how-it-works"><img src="images/button-architecture.svg" alt="How It Works" height="44"></a>
<a href="https://relay.nosflare.com"><img src="images/button-relay.svg" alt="Try the Live Relay" height="44"></a>

[Features](#features) · [How It Works](#how-it-works) · [One-click Deploy](#one-click-deploy) · [Manual Setup](#manual-setup) · [Configuration](#configuration) · [Pay to Relay](#pay-to-relay) · [Pricing](#cost-analysis--pricing)

</div>

Nosflare runs on [Cloudflare Workers](https://workers.cloudflare.com/), [Durable Objects](https://developers.cloudflare.com/durable-objects/) and a [D1](https://developers.cloudflare.com/d1/) database, so there is no server to maintain. To try a live, paid version, add `wss://relay.nosflare.com` to your relay list.

## Features

| Feature | What you get |
|---|---|
| **Global** | Connections are held in 9 regions, and new events reach clients in every region right away. |
| **Built for surges** | Events are saved and acknowledged in the region that receives them, then written to the database in batches. |
| **Grows past 10GB** | The oldest events move to an archive instead of being deleted, and clients can still request them. |
| **Hardened** | Every signature is checked, limits are enforced, and private messages are only served to the people in them. |
| **Pay to relay** | Charge for access in Bitcoin over Lightning, with payments verified by the relay. |
| **Spam control** | Block or allow pubkeys, kinds, tags, words and domains, limit rates, and reject duplicate notes. |
| **Nostr addresses** | Hand out `username@your-domain.com` names with [NIP-05](https://github.com/nostr-protocol/nips/blob/master/05.md). |

## How It Works

<p align="center">
  <img src="images/architecture.svg" alt="Nostr clients connect to a Cloudflare Worker, which sends each connection to Durable Objects in one of 9 regions. New events are shared between regions and written to D1 in batches. The oldest events move from D1 to archive objects." width="830">
</p>

**When someone publishes an event**

1. The Worker sends the connection to a Durable Object in the closest region.
2. That object checks the signature, the limits and whether the author may publish.
3. The event is saved to the object's own durable storage, and the client gets its `OK`.
4. The event is sent to every matching subscription, in all regions.
5. In the background, events are written to D1 in batches. If D1 is slow or briefly unavailable, they wait in the buffer.

**When someone requests events**

1. Results come from D1, using [read replicas](https://developers.cloudflare.com/d1/best-practices/read-replication/) near the region when replication is enabled.
2. Events that are still waiting to be written are added to the results.
3. The archive is only asked when the request needs older events.

**As the relay grows**

- When a region's connections exceed `MAX_CONNECTIONS_PER_SHARD`, it starts additional Durable Objects.
- When D1 reaches `DB_SIZE_THRESHOLD_GB`, the oldest events move to archive objects, which are SQLite-backed Durable Objects. Profiles, contact lists and every other replaceable event stay in D1.
- Idle connections use the [WebSocket Hibernation API](https://developers.cloudflare.com/durable-objects/best-practices/websockets/#websocket-hibernation-api), so they don't add duration charges while nothing is happening.

## Supported NIPs

[1](https://github.com/nostr-protocol/nips/blob/master/01.md), [2](https://github.com/nostr-protocol/nips/blob/master/02.md), [4](https://github.com/nostr-protocol/nips/blob/master/04.md), [5](https://github.com/nostr-protocol/nips/blob/master/05.md), [9](https://github.com/nostr-protocol/nips/blob/master/09.md), [11](https://github.com/nostr-protocol/nips/blob/master/11.md), [12](https://github.com/nostr-protocol/nips/blob/master/12.md), [13](https://github.com/nostr-protocol/nips/blob/master/13.md), [15](https://github.com/nostr-protocol/nips/blob/master/15.md), [16](https://github.com/nostr-protocol/nips/blob/master/16.md), [17](https://github.com/nostr-protocol/nips/blob/master/17.md), [20](https://github.com/nostr-protocol/nips/blob/master/20.md), [22](https://github.com/nostr-protocol/nips/blob/master/22.md), [25](https://github.com/nostr-protocol/nips/blob/master/25.md), [28](https://github.com/nostr-protocol/nips/blob/master/28.md), [33](https://github.com/nostr-protocol/nips/blob/master/33.md), [40](https://github.com/nostr-protocol/nips/blob/master/40.md), [42](https://github.com/nostr-protocol/nips/blob/master/42.md), [57](https://github.com/nostr-protocol/nips/blob/master/57.md), [59](https://github.com/nostr-protocol/nips/blob/master/59.md), [70](https://github.com/nostr-protocol/nips/blob/master/70.md)

## One-click Deploy

Don't know how to code or operate a server but still want to run your own Nostr relay? Nosflare Deploy is the easiest, no-code, one-click deployment of your very own relay using your own Cloudflare account for a one-time setup fee of 21,420 sats!

You can even make as many updates to your relay as you like after it has been deployed at no extra cost. This is truly democratizing relay ownership!

<p align="center">
  <a href="https://deploy.nosflare.com/"><img src="images/button-deploy.svg" alt="Deploy in One Click" height="44"></a>
</p>

## Manual Setup

### 1. Install

You need a [Cloudflare](https://www.cloudflare.com/plans/) account (the paid Workers plan is recommended, but the free tier works) and [Node.js](https://nodejs.org/) with npm.

Fork this repo so you can deploy from your own copy, clone it, then install the dependencies:

```bash
npm install
```

### 2. Configure

Open `src/config.ts` and edit `relayInfo` and any other settings you want to change. See [Configuration](#configuration).

### 3. Build

```bash
npm run build
```

This bundles your settings into `worker.js`. Run it again after every change.

### 4. Create the database

1. In the Cloudflare dashboard, go to **Storage & Databases > D1 SQL Database** and click **Create Database**. Pick any name and select the region.
2. Open the new database, go to **Settings** and click **Enable read replication**. Ignore the warning, Nosflare supports it. The relay also works with replication disabled.
3. Put the database name and id in `wrangler.toml`. The id is the **UUID** shown on the D1 dashboard. You can also change the Worker's name in this file.

### 5. Deploy

**From a git repo (recommended):** go to **Compute (Workers)**, create a Worker and import your repo. Every push then updates the relay, and the bindings and Cron Trigger are set from `wrangler.toml`.

**With Wrangler:**

```bash
npx wrangler deploy
```

**With the dashboard editor:** create a "Hello World" Worker and paste in the contents of `worker.js`. Then bind `RELAY_DATABASE` to your D1 database on the **Bindings** tab, and add a Cron Trigger of `*/15 * * * *` in **Settings > Trigger Events**.

### 6. Finish

1. Visit the relay's URL in a browser. This creates the database tables, or upgrades those of an earlier version.
2. Add a custom domain in **Settings > Domains & Routes**. This is your relay's address.

> [!IMPORTANT]
> The Cron Trigger moves old events to the archive before D1 fills up, so make sure it is set.

## Configuration

All settings are in `src/config.ts`.

| Setting | What it does |
|---|---|
| `relayInfo` | Name, description, icon, contact and the other details clients see. |
| `relayInfo.limitation` | Limits the relay advertises and enforces: message size, subscriptions, query limit (up to 500), tags, content length, proof of work and how far in the future an event may be dated. |
| `PAY_TO_RELAY_ENABLED`, `relayNpub`, `RELAY_ACCESS_PRICE_SATS` | Charge for access. See [Pay to Relay](#pay-to-relay). Enabled by default. |
| `AUTH_REQUIRED` | Require clients to sign in with NIP-42. Enabled by default. |
| `PROTECTED_READ_KINDS` | Kinds only served to their author and tagged recipients while `AUTH_REQUIRED` is enabled. |
| `nip05Users` | Usernames and hex pubkeys for NIP-05 addresses on your domain. |
| `blockedPubkeys`, `allowedPubkeys` | Block or allow pubkeys. |
| `blockedEventKinds`, `allowedEventKinds` | Block or allow [event kinds](https://github.com/nostr-protocol/nips#event-kinds). |
| `blockedTags`, `allowedTags` | Block or allow [tags](https://github.com/nostr-protocol/nips?tab=readme-ov-file#standardized-tags). |
| `blockedContent` | Block words and phrases. |
| `PUBKEY_RATE_LIMIT`, `REQ_RATE_LIMIT`, `MESSAGE_RATE_LIMIT`, `excludedRateLimitKinds` | Rate limits, and kinds that are exempt from them. |
| `MAX_CONNECTIONS_PER_IP`, `MAX_CONNECTIONS_PER_SHARD`, `MAX_OVERFLOW_SHARDS` | Connection limits and scaling. |
| `DB_SIZE_THRESHOLD_GB`, `DB_PRUNE_TARGET_GB` | When old events leave D1, and how far D1 is reduced. |
| `DB_ARCHIVE_ENABLED`, `ARCHIVE_SHARD_SIZE_GB` | Archive old events, or set to `false` to delete them, and the size of each archive object. |
| `checkValidNip05`, `enableAntiSpam` | Extra spam filtering. See [below](#spam-filtering). |

### Blocklists and allowlists

> If pubkey(s) and event kind(s) and tag(s) are in blocklist, only that pubkey(s) and event kind(s) and tag(s) will be blocked and all others allowed. Conversely, if pubkey(s) and event kind(s) and tag(s) are in allowlist, only that pubkey(s) and event kind(s) and tag(s) will be allowed and all others blocked.

### Landing page

Nosflare shows a default HTML page when someone visits the relay URL in a browser. It accepts payments for access (if enabled) and shows some data about the relay. Customize it as you please in `src/relay-worker.ts`.

### Spam filtering

Nosflare has two optional spam filters, both disabled by default.

**NIP-05 validation.** Set `checkValidNip05` to `true` to only accept events from people with a valid Nostr address. Use `allowedNip05Domains` and `blockedNip05Domains` to choose the domains.

**Duplicate content.** Set `enableAntiSpam` to `true` to reject a note when the same pubkey has already published the same content. Choose the kinds to check with `antiSpamKinds`. Set `enableGlobalDuplicateCheck` to `true` to reject content that anyone has already published, which helps when attackers post the same text from disposable pubkeys (such as the "ReplyGuy" attack).

## Pay to Relay

Accept Bitcoin Lightning payments for access to your relay, at any price you choose. Once enabled, every event's author is checked to see if they've paid.

<p align="center">
  <img src="images/ptr.gif" alt="Paying for relay access" width="420">
</p>

The relay requests each invoice from the Lightning address in the Nostr profile of `relayNpub`, and grants access once your Lightning provider confirms that exact invoice was paid. For this to work:

- The profile must have a Lightning address whose provider supports Nostr zaps.
- People must pay through your relay's landing page. An ordinary zap to your profile doesn't grant access.

To grant access manually, add the hex pubkey to the `paid_pubkeys` table in D1.

## Cost Analysis & Pricing

Nosflare typically costs **75-90% less** than traditional relay hosting while providing **better performance**, **global scale**, and **zero maintenance**.

View detailed pricing → [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/), [D1 database](https://developers.cloudflare.com/d1/platform/pricing/)

## Recommended Cloudflare Settings

Set "CPU time limit" to `300000` in the Worker's settings, create a Page Rule with a "cache everything" rule and a long edge TTL, and enable rate limiting to protect the relay from abuse.

<details>
<summary>Show examples</summary>

![Cache Rule](images/cache-setting.jpeg)

![Rate Limiting](images/rate-limit.jpeg)

</details>

## Roadmap

- [NIP-50](https://github.com/nostr-protocol/nips/blob/master/50.md) for full searchable text
- [NIP-65](https://github.com/nostr-protocol/nips/blob/master/65.md) for replaceable events

## Send It "Blaster"

This repo also includes `send-it.js`, the code for the `wss://sendit.nosflare.com` relay that "blasts" your note to as many online relays as possible, using [NIP-66](https://github.com/nostr-protocol/nips/blob/master/66.md).

## Contributing

Contributions are welcome! Please submit issues, feature requests, or pull requests through the project's [GitHub repo](https://github.com/Spl0itable/nosflare). See [releases](https://github.com/Spl0itable/nosflare/releases) for the changelog.

## License

Nosflare is open-sourced software licensed under the [MIT license](LICENSE).

`nostr-login.js`, which handles sign-in on the relay's page, is a maintained copy of the MIT-licensed [nostr-login](https://github.com/nostrband/nostr-login) with services that no longer respond removed.

## Contact

For inquiries related to Nosflare, open an issue on GitHub or reach out on Nostr:

<div align="center">

<img src="https://github.com/user-attachments/assets/a6fa97ed-f855-409f-b356-583ad0728160" alt="npub16jdfqgazrkapk0yrqm9rdxlnys7ck39c7zmdzxtxqlmmpxg04r0sd733sv" width="200px" height="auto"></img>    
 
`npub16jdfqgazrkapk0yrqm9rdxlnys7ck39c7zmdzxtxqlmmpxg04r0sd733sv`

</div>
