# The game as the shared server serves it: nginx with the game's files, as
# they are, since there is no build step. .dockerignore lets in only the game.
# README.md, "On the server", says how to run it.

# Pinned by version and digest, so what runs only changes when this line does.
# To update: README.md, "Updating nginx".
FROM nginx:1.31.11-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8

# The image's own site, plus one header. The proxy in front does the HTTPS and
# the gzip. The browser asks again on every load and gets a 304 when nothing
# has changed, so a refresh after a deploy shows it. Without the header, a
# browser guesses how long to keep each file from its age, and can go on using
# an old one for hours.
COPY <<EOF /etc/nginx/conf.d/default.conf
server {
    listen 80;
    root /usr/share/nginx/html;
    server_tokens off;
    add_header Cache-Control no-cache;
}
EOF

COPY . /usr/share/nginx/html
