#!/usr/bin/env python3
import requests, json, sys, os

render_key = "rnd_0QMHIZpOwY2c5L4OpWDfAVQGhK7d"
bot_token = "8999103600:AAFmIEpxoBdeoW6xQ-NqTYfHYU4F3uS8rnk"

BASE = "https://api.render.com/v1"
H = {"Authorization": f"Bearer {render_key}", "Content-Type": "application/json"}

print("1. Tekshirilmoqda...")
r = requests.get(f"{BASE}/owners", headers=H)
print(f"   Status: {r.status_code}")
if r.status_code != 200:
    print(f"Xato: {r.text}")
    sys.exit(1)
owners = r.json()
oid = owners[0]["owner"]["id"]
print(f"   OK! Owner: {oid}")

print("2. Service yaratilmoqda...")
svc = {
    "type": "web_service",
    "name": "live-currency-uz",
    "ownerId": oid,
    "repo": "https://github.com/jeakiechen32-star/live-currency-uz",
    "branch": "main",
    "runtime": "node",
    "buildCommand": "npm install",
    "startCommand": "npm start",
    "plan": "free",
    "envVars": [
        {"key": "NODE_ENV", "value": "production"},
        {"key": "TELEGRAM_BOT_TOKEN", "value": bot_token},
        {"key": "REQUIRE_TELEGRAM_AUTH", "value": "false"}
    ]
}
r = requests.post(f"{BASE}/services", headers=H, json=svc)
print(f"   Status: {r.status_code}")
if r.status_code not in [200, 201]:
    print(f"Xato: {r.text}")
    sys.exit(1)
data = r.json()
sid = data["service"]["id"]
print(f"   OK! Service ID: {sid}")

print("3. Deploy boshlanmoqda...")
r = requests.post(f"{BASE}/services/{sid}/deploys", headers=H, json={})
print(f"   Status: {r.status_code}")
if r.status_code in [200, 201]:
    did = r.json().get("deploy", {}).get("id", "?")
    print(f"   OK! Deploy ID: {did}")

print()
print("=" * 50)
print("TAYYOR! https://live-currency-uz.onrender.com")
print("2-3 daqiqa kutish kerak.")
print("=" * 50)
