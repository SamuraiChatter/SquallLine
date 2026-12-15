# The game as the shared server serves it: nginx with the game's files, as
# they are, since there is no build step. .dockerignore keeps out what is not
# the game. README.md, "On the server", says how to run it.
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY . /usr/share/nginx/html
