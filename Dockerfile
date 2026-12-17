# The game as the shared server serves it: nginx with the game's files, as
# they are, since there is no build step. .dockerignore lets in only the game.
# README.md, "On the server", says how to run it.

# Pinned by version and digest, so what runs only changes when this line does.
# To update: README.md, "Updating nginx".
FROM nginx:1.31.11-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8

# The image's own site, plus headers. The proxy in front does the HTTPS and
# the gzip.
# - Cache-Control: the browser asks again on every load and gets a 304 when
#   nothing has changed, so a refresh after a deploy shows it. Without it, a
#   browser guesses how long to keep each file from its age, and can go on
#   using an old one for hours.
# - The rest let the pages run the game's own scripts and nothing else, and
#   stop other sites framing them. The game is the same site as the apps
#   people sign in to, so a script that got in here could reach them. Styles
#   may be inline for the <style>s in design.html and tornado.html; images
#   may be data: for the pages' empty icon. The only scripts written inside
#   a page are the import maps in index.html and tornado.html, let in by
#   their hashes: src/csp.test.js fails when a hash is out of date, and
#   gives the new one.
# - absolute_redirect off: nginx sees plain HTTP from the proxy, so a redirect
#   it writes out in full (/src to /src/) would send the browser to http://.
# - The content folders hold pictures, sounds and data, never scripts or
#   pages, so a script slipped in with the art (say, one an SVG loads) is
#   never served. The game's own scripts are src/ and tuning.js.
COPY <<'EOF' /etc/nginx/conf.d/default.conf
server {
    listen 80;
    root /usr/share/nginx/html;
    server_tokens off;
    absolute_redirect off;
    add_header Cache-Control no-cache;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'sha256-IbJifQYMnPrJwLCTDDcm75Cwxprwr4zChG1k9VBHtkU=' 'sha256-o1Mu6qRrfmUvviNgZ6oFQTzGxuk/mS3A8jLGazHao1Q='; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    location ~* ^/(art|data|sounds|storms)/.*\.(m?js|s?html?|xhtml|xml)$ {
        return 404;
    }
}
EOF

COPY . /usr/share/nginx/html
