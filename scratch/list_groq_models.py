import os
import requests
from dotenv import load_dotenv

load_dotenv()

key = os.environ.get("GROQ_API_KEY") or os.environ.get("GROQ_API_KEY_FALLBACK")
if not key:
    for env_name, env_val in os.environ.items():
        if env_name.startswith("GROQ_API_KEY") and env_val:
            key = env_val
            break

if not key:
    print("No Groq API key found.")
else:
    headers = {"Authorization": f"Bearer {key}"}
    r = requests.get("https://api.groq.com/openai/v1/models", headers=headers)
    if r.ok:
        models = [m["id"] for m in r.json().get("data", [])]
        print("Available Groq Models:")
        for m in sorted(models):
            print(" -", m)
    else:
        print("Error fetching models:", r.status_code, r.text)
