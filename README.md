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

Only the files and folders `.dockerignore` lets in go into the image. A new
one the game loads needs a line there, or the server answers 404 for it.

### Updating nginx

nginx is pinned by version and digest in the `Dockerfile`, so it only
changes when that line does. The infra README's monthly rebuild leaves it as
it is. On that same first weekend of the month, look on Docker Hub for a
newer `1.x.y-alpine` tag of `nginx`. Its digest is the `Digest:` line of
`docker buildx imagetools inspect nginx:<tag>`. Change the tag and digest
together, merge, and follow "After a merge". To go back, revert that commit
and do the same.

## Cost to date at API prices

About **$259** as of 17 Dec 2026.

| Model | Responses | Input (M) | Output (M) | Cache writes (M) | Cache reads (M) | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| claude-opus-5-5 | 2499 | 0.01 | 2.82 | 13.23 | 542.66 | $257.67 |
| claude-sonnet-5-5 | 53 | 0.00 | 0.00 | 0.28 | 4.98 | $1.21 |
| **Total** | 2552 | 0.01 | 2.82 | 13.52 | 547.65 | $258.88 |

This project is built with Claude Code on a subscription. The figures are what the same usage would have cost at Anthropic's API list prices. They are an estimate, priced from the token counts in the Claude Code session transcripts on one machine, and cover 4 Oct 2026 to 17 Dec 2026. Cloud sessions and work on other machines are not counted.
