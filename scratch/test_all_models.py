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

models_to_test = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
    "qwen/qwen3.6-27b",
    "groq/compound-mini"
]

for m in models_to_test:
    print(f"\n--- Testing model: {m} ---")
    for key in keys:
        headers = {"Authorization": f"Bearer {key}"}
        url = "https://api.groq.com/openai/v1/chat/completions"
        data = {
            "model": m,
            "messages": [
                {"role": "system", "content": "You are a helpful assistant."},
                {"role": "user", "content": "Hello! Reply in 3 words."}
            ],
            "max_tokens": 20
        }
        try:
            resp = requests.post(url, headers=headers, json=data, timeout=10)
            if resp.ok:
                print(f"Key ending ...{key[-6:]}: SUCCESS -> {resp.json()['choices'][0]['message']['content'].strip()}")
                break
            else:
                err_msg = resp.json().get("error", {}).get("message", resp.text)
                print(f"Key ending ...{key[-6:]}: HTTP {resp.status_code} -> {err_msg[:120]}")
        except Exception as e:
            print(f"Key ending ...{key[-6:]}: EXCEPTION -> {str(e)}")
