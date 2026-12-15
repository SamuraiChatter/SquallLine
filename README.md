# SquallLine

A storm-chasing game for the browser, at https://squall.samuraichatter.com.

## On the server

The game runs on the shared server, behind the proxy in the `infra` repo: an
nginx container holding the game's files, on its own network to the proxy,
with no ports of its own. Start the proxy first. It creates the
`proxy-squall` network, and without it the game stops with `network
proxy-squall declared as external, but could not be found`.

The first time, from your home folder:

```bash
git clone https://github.com/SamuraiChatter/SquallLine.git
cd SquallLine
docker compose up -d --build
```

The repo is public, so it needs no deploy key.

After a merge:

```bash
cd ~/SquallLine
git pull
docker compose up -d --build
```

The game's files are built into the image, so `--build` is what puts the
change live. Players see it on their next refresh: every file is checked
with the server on each load.

To check it:

- `https://squall.samuraichatter.com` loads the game.
- `docker ps` shows `80/tcp` against `squallline-game-1` but no `->`. That
  means the port is not published.
- `docker network inspect proxy-squall -f '{{range .Containers}}{{.Name}} {{end}}'`
  names `infra-caddy-1` and `squallline-game-1` and nothing else.

The monthly rebuild in the infra README's "Server upkeep" applies here too.

## Cost to date at API prices

About **$169** as of 9 Oct 2026.

This project is built with Claude Code on a subscription. The figure is what the same usage would have cost at Anthropic's API list prices. It is an estimate, priced from the token counts in the Claude Code session transcripts on one machine, and covers 4 Oct to 9 Oct 2026. Cloud sessions and work on other machines are not counted.
