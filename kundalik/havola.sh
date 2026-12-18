#!/usr/bin/env sh
# Cloudflare ishlamaganda: boshqa (localhost.run) havola beradi.
# Ishlatish:  sh ~/kundalik/havola.sh      (avval: pkg install openssh)
cd "$(dirname "$0")" || exit 1
if ! pgrep -f "node server.js" >/dev/null 2>&1; then
  nohup node server.js >> server.log 2>&1 &
  sleep 2
fi
echo "Quyida https://....lhr.life ko'rinishidagi havolani nusxalang (har safar yangi bo'ladi):"
ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:localhost:3000 nokey@localhost.run
