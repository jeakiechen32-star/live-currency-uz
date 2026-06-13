#!/usr/bin/env python3
"""
Deploy live-currency-uz to Render.com
"""
import requests
import json
import sys

# You'll be prompted for the API key
API_KEY = input("Enter your Render API key: ").strip()
BASE_URL = 'https://api.render.com/v1'

headers = {
    'Authorization': f'Bearer {API_KEY}',
    'Content-Type': 'application/json'
}

print('\n1. Testing API key...')
resp = requests.get(f'{BASE_URL}/owners', headers=headers)
if resp.status_code != 200:
    print(f'❌ Invalid API key: {resp.text}')
    sys.exit(1)

owners = resp.json()
print(f'✅ API key valid! Found {len(owners)} owner(s)')

# Get the first owner ID
owner_id = None
for owner in owners:
    owner_id = owner.get('owner', {}).get('id')
    if owner_id:
        break

if not owner_id:
    print('❌ No owner found')
    sys.exit(1)

print(f'   Owner ID: {owner_id}')

print('\n2. Creating web service...')
service_data = {
    "type": "web_service",
    "name": "live-currency-uz",
    "ownerId": owner_id,
    "repo": "https://github.com/jeakiechen32-star/live-currency-uz",
    "branch": "main",
    "runtime": "node",
    "buildCommand": "npm install",
    "startCommand": "npm start",
    "plan": "free",
    "envVars": [
        {"key": "NODE_ENV", "value": "production"},
        {"key": "REQUIRE_TELEGRAM_AUTH", "value": "false"}
    ]
}

resp = requests.post(f'{BASE_URL}/services', headers=headers, json=service_data)
print(f'Status: {resp.status_code}')

if resp.status_code in [200, 201]:
    service = resp.json()
    service_id = service.get('service', {}).get('id')
    service_name = service.get('service', {}).get('name')
    print(f'✅ Service created: {service_name} (ID: {service_id})')
    
    print('\n3. Adding TELEGRAM_BOT_TOKEN...')
    token_data = {"key": "TELEGRAM_BOT_TOKEN", "value": "*** }
    resp = requests.post(f'{BASE_URL}/services/{service_id}/env-vars', headers=headers, json=token_data)
    if resp.status_code in [200, 201]:
        print('✅ TELEGRAM_BOT_TOKEN added')
    else:
        print(f'⚠️  Could not add token: {resp.text}')
    
    print('\n4. Triggering deploy...')
    resp = requests.post(f'{BASE_URL}/services/{service_id}/deploys', headers=headers, json={})
    if resp.status_code in [200, 201]:
        deploy = resp.json()
        print(f'✅ Deploy triggered: {deploy.get("deploy", {}).get("id")}')
        print(f'\n🎉 Done! Your app will be live at:')
        print(f'   https://live-currency-uz.onrender.com')
        print(f'\n   It may take 2-3 minutes to build and start.')
    else:
        print(f'⚠️  Could not trigger deploy: {resp.text}')
else:
    print(f'❌ Error: {resp.text}')
