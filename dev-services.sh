#!/bin/sh
# Starts what the bot and the plugins need to run locally: Redis (in Docker) and Caddy.
# Safe to run again: leaves what's already running alone. Stop them with `./dev-services.sh stop`
set -eu
cd "$(dirname "$0")"

REDIS=globibot-dev-redis

if [ "${1:-}" = stop ]; then
  docker stop "$REDIS" || true
  caddy stop || true
  exit
fi

mkdir -p .dev/redis
# Starts from the dump of an older local Redis, if there is one
if [ ! -e .dev/redis/dump.rdb ] && [ -e dump.rdb ]; then
  cp dump.rdb .dev/redis/
fi

docker start "$REDIS" 2>/dev/null ||
  docker run -d --name "$REDIS" -p 127.0.0.1:6379:6379 -v "$PWD/.dev/redis:/data" redis:8

tries=0
until docker exec "$REDIS" redis-cli ping 2>/dev/null | grep -q PONG; do
  tries=$((tries + 1))
  if [ "$tries" -ge 50 ]; then
    echo "Redis didn't start, see: docker logs $REDIS" >&2
    exit 1
  fi
  sleep 0.2
done

# The LLM plugin doesn't start without a personality
if [ -z "$(docker exec "$REDIS" redis-cli --scan --pattern 'llm_personality:*')" ]; then
  docker exec "$REDIS" redis-cli set llm_personality:default 'You are Globibot, a playful Discord bot.'
fi

# Not reloaded when it's running: that would drop the routes the plugins registered
if ! curl -sf -o /dev/null http://localhost:2019/config/; then
  # Its output goes to a file: Caddy would keep the terminal or pipe of this script open
  if ! caddy start --config Caddyfile >.dev/caddy.log 2>&1; then
    cat .dev/caddy.log >&2
    exit 1
  fi
fi

echo "Redis and Caddy are up"
