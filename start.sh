#!/usr/bin/env bash
# Hamma xizmatni ishga tushiradi (Kundalik, xmp.id, xmp.bank, boshqaruv). To'xtab qolsa o'zi qayta yoqadi.
cd "$(dirname "$0")" || exit 1
# Eski o'rnatishdagi Kundalik ma'lumotlari (maktablar, foydalanuvchilar) saqlanib qolishi uchun:
if [ -z "$KUNDALIK_DATA" ] && [ -d "$HOME/kundalik/data" ]; then export KUNDALIK_DATA="$HOME/kundalik/data"; fi
# Tunnel (Cloudflare) orqali ochilsa haqiqiy IP shu sarlavhalardan olinadi; aks holda hamma foydalanuvchi bitta IP bo'lib qoladi.
export TRUST_PROXY="${TRUST_PROXY:-1}"
exec node start-all.js
