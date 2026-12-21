<div align="center">

<img src="assets/icon.png" alt="clawpp logo — a lobster claw holding a cigarette" width="160">

# clawpp

**claw · pen · plan** — a pixel-art *open-plan office* for your OpenClaw agents.

Every agent gets a desk cluster, every session a little worker. Watch them type, wait, get stuck,
take the lift, and wander off to the break room — live, right inside the Control UI.

*Yes, it also sounds like* clope *— French for the smoke break. The break room is on the ground floor.*

![OpenClaw](https://img.shields.io/badge/OpenClaw-%E2%89%A5%202026.11.10-e3b341)
![Type](https://img.shields.io/badge/plugin-feature%20%2B%20Control%20UI-3d7bfd)
![Agent tools](https://img.shields.io/badge/agent%20tools-none-22c55e)
![Version](https://img.shields.io/badge/version-0.4.1-9b51e0)

</div>

---

<p align="center">
  <img src="docs/hotel-family-floor.png" alt="A family floor: Make Dev's dev pod, Make Ops and Make Product islands around the central aisle" width="860">
</p>

## Contents

- [What you get](#what-you-get)
- [The building](#the-building)
- [Install](#install)
- [Configuration](#configuration)
- [How sessions are placed](#how-sessions-are-placed)
- [Development](#development)
- [Under the hood](#under-the-hood)

## What you get

A native page in the Control UI sidebar, named after your default agent — **“Whisky Corp”** if your
main agent is Whisky — with a building icon that turns solid when selected.

| | |
|---|---|
| 🏢 **Hotel view** | An isometric, Habbo-style building, one floor at a time, full height on the right. Characters walk with pathfinding, ride the **lift** between floors, enter and leave through the ground-floor door. |
| 📋 **List view** | Every pole (desk cluster) grouped by floor, top floor first and the **ground floor at the bottom**, like a real building. Click a desk to open the session details right under its pole. |
| 🧭 **Agent families** | Group agents by id prefix (`make-…`) into their own floor, each with its own dev pod. Floors are generated from config. |
| 🔗 **Invocation links** | Animated arrows between a session and the sessions it spawned, across agents. |
| ⚡ **Live** | Follows the Gateway's session events, with a 12 s safety refresh. No polling of agents' transcripts. |

> The interface itself is in French (*au travail*, *en pause*, *Pôle libre*…).

## The building

<table>
<tr>
<td width="50%" valign="top">

<img src="docs/hotel-ground-floor.png" alt="Ground floor: glass-walled director's office, lift, bar, Club lounge, ping-pong and foosball">

**Ground floor — Direction & Détente**
The director's glass office (your default agent, a single pole), the entrance, the lift, a bar,
a Club lounge, ping-pong and foosball. Paused sessions from **every** floor come down here to relax.

</td>
<td width="50%" valign="top">

<img src="docs/hotel-open-plan.png" alt="Open plan floor: dev pod near the lift, agent islands on both sides of the central aisle">

**+1 — Open plan**
Agents without a family. A central aisle runs from the lift, with **three islands on each side**.
The first island is the **dev pod** (black desks, dual screens, server rack, rubber duck), held by
the agent named `dev`.

</td>
</tr>
</table>

**+2, +3… — one floor per family**, in config order, each with its own dev pod held by
`<prefix>dev` (e.g. `make-dev`). A group with more agents than poles spills over to the next floor.

**Character states.** Working · waiting · blocked · paused. Working, waiting and blocked sessions
sit at their pole's desks, with a speech bubble and a lit screen. Paused ones head to the break room.
Automations show up as little robots.

## Install

```sh
openclaw plugins install git:github.com/tmreau/clawpp
```

The first install asks you to confirm the source (it is not on ClawHub) and to accept the plugin's
capabilities: one read-only server operation, and no agent tools. The page appears in the sidebar
without restarting the Gateway.

**Update** after a push:

```sh
openclaw plugins install --force git:github.com/tmreau/clawpp
```

You can pin a version with `git:github.com/tmreau/clawpp@<tag-or-commit>`. `dist/` is committed, so
installing from git does not run a build.

> Plugin pages only load over HTTPS or on `localhost` / `127.0.0.1`.

## Configuration

Everything lives under `plugins.entries.clawpp.config`. Changes apply **without reinstalling**: the
page re-reads the config every minute, or immediately on reload. Invalid values are rejected by the
Gateway.

```json5
{
  title: "Whisky Corp",          // page title and sidebar label — default: "<default agent name> Corp"
  polesPerFloor: 6,              // poles per floor, dev pod included (1–6); the director always has one
  openPlanLabel: "Open plan",    // name of floor +1
  families: [
    {
      id: "makeorg",             // stable id
      label: "Make.org",         // floor name
      prefix: "make-",           // agents whose id starts with this prefix
      emoji: "🏢",               // optional, shown before the floor name
      paths: ["/Workspace/makeorg"], // dev work done in these folders goes to this family's dev pod
      polesPerFloor: 6,          // optional, overrides the global value
    },
  ],
}
```

```sh
openclaw config set plugins.entries.clawpp.config \
  '{"families":[{"id":"makeorg","label":"Make.org","prefix":"make-","paths":["/Workspace/makeorg"]}]}' \
  --strict-json
```

| Key | Default | Notes |
|---|---|---|
| `title` | `"<agent> Corp"` | Page title **and** sidebar label. Follows renames of the default agent. |
| `polesPerFloor` | `6` | `1`–`6`. The floor plan has 3 islands on each side of the aisle. |
| `openPlanLabel` | `"Open plan"` | Floor +1. |
| `families[]` | `[]` | Up to 12. The longest matching prefix wins. |

## How sessions are placed

**Floors and poles**

1. **Director.** The Gateway's default agent sits in the glass office on the ground floor.
2. **Families.** An agent whose id starts with a family `prefix` goes to that family's floor.
   Every other agent goes to the open plan (+1).
3. **Dev pod.** The pod on each floor is held by `dev` (open plan) or `<prefix>dev` (family). With
   no such agent, a generic “Pôle dev” takes its place.

**Development sessions** go to a dev pod instead of their agent's pole:

- **Which pod?** The pod of the agent's own family. For the director and family-less agents, it
  goes by folder: the family whose `paths` match the session's working directory, otherwise the
  open plan's pod.
- **What counts as dev work?** Any one of these signs:
  - a worktree or repository is attached;
  - it works in a code folder (`/src/`, `/repos/`, `/worktrees/`, `~/Workspace/`…);
  - it belongs to a session group named “dev”;
  - a `make-*` dev skill, or a precise term (*feature, implémentation, refacto, MR/PR, hotfix,
    bugfix, worktree*), appears in its title;
  - it was spawned by a dev session.
- **Exceptions.** Automations and agents' main sessions never count as dev work.

## Development

```sh
npm install
npm run build      # tsc + server bundle + `openclaw plugins build` + config schema check — commit dist/
npm run validate
openclaw plugins install --force .
```

After a browser-side change, run `npm run build`, then go to **Plugins → Advanced → Customize UI →
Reload plugin UI**.

```
src/
  index.ts          server side: the read-only `layout` operation + config schema
  config-schema.ts  config JSON schema and normalisation (shared)
  layout.ts         pure layout engine: floors, poles, colours, session → pole
  control-ui.ts     page: list view, details, sidebar entry, selected icon
  hotel.ts          isometric hotel view: floors, lift, pathfinding, furniture
scripts/logo.py     pixel-art logo generator → assets/logo.svg
assets/             logo (icon.png, logo.svg) + sidebar icons (outline + selected)
docs/               README images
```

## Under the hood

- **Server side.** A single query, `layout`, returns the normalised config. It needs
  `operator.read`, exposes no agent tool, and writes nothing.
- **Browser side.** The page reads agents and sessions through the Control UI host
  (`host.agents`, `host.sessions.observe`). It can open a session beside the page
  (`host.dock.openSession`) or navigate to it.
- **Icons.** The logo (`assets/icon.png`, generated by `scripts/logo.py`) is the plugin's identity
  icon in OpenClaw's plugin list, settings and install cards. The sidebar keeps a building, because
  sidebar icons are drawn as single-colour masks:

  <img src="docs/icons.png" alt="Sidebar icon — outline and selected" width="96">

  `assets/navigation-icon.svg` is declared as `controlUi.navigationIcon`.
  The solid “selected” variant is applied with a small injected style rule on the active entry.
  If a future host changes its markup, the outline icon stays.

---

<div align="center"><sub>Made with 🦞 pincers by <a href="https://github.com/tmreau">@tmreau</a></sub></div>
