#!/bin/bash
cd ~/Claude/live-currency-uz

# Extract bot token from .env
BOT_TOKEN=$(grep "TELEGRAM_BOT_TOKEN=" .env | cut -d'=' -f2-)
printf '%s' "$BOT_TOKEN" > /tmp/.bt

# Write render key
printf '%s' "PLACEHOLDER" > /tmp/.rk

echo "Bot token length: $(wc -c < /tmp/.bt)"
