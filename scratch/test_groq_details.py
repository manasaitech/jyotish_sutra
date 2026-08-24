import os
import requests
import sys
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from dotenv import load_dotenv
load_dotenv()

from services.llm.groq import GroqClient

groq = GroqClient()
keys = groq._get_all_keys()
print(f"Found {len(keys)} Groq keys.")

# Get available models
key = keys[0] if keys else None
headers = {"Authorization": f"Bearer {key}"}
r = requests.get("https://api.groq.com/openai/v1/models", headers=headers)
available = [m["id"] for m in r.json().get("data", [])] if r.ok else []

print("\nAvailable models count:", len(available))

# Test generation with top candidates
test_models = [m for m in available if "whisper" not in m and "guard" not in m]
print("Candidate chat models:", test_models)

for m in test_models:
    print(f"\n--- Testing model: {m} ---")
    url = "https://api.groq.com/openai/v1/chat/completions"
    data = {
        "model": m,
        "messages": [
            {"role": "system", "content": "You are a helpful assistant."},
            {"role": "user", "content": "Hello! Reply with 'OK'."}
        ],
        "max_tokens": 50
    }
    resp = requests.post(url, headers=headers, json=data, timeout=15)
    print(f"Status: {resp.status_code}")
    if resp.ok:
        print("Success:", resp.json()["choices"][0]["message"]["content"])
        break
    else:
        print("Error:", resp.text[:200])
