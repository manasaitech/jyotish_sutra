import os
import requests
import sys
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from dotenv import load_dotenv
load_dotenv()

from services.llm.groq import GroqClient

groq = GroqClient()
keys = groq._get_all_keys()

working_models = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.6-27b",
    "groq/compound-mini"
]

for m in working_models:
    print(f"\n================ Model: {m} ================")
    headers = {"Authorization": f"Bearer {keys[0]}"}
    url = "https://api.groq.com/openai/v1/chat/completions"
    data = {
        "model": m,
        "messages": [
            {"role": "system", "content": "You are a helpful Vedic astrology assistant."},
            {"role": "user", "content": "Give a 1-sentence horoscope summary for Aries today."}
        ],
        "max_tokens": 100
    }
    resp = requests.post(url, headers=headers, json=data, timeout=15)
    if resp.ok:
        content = resp.json()["choices"][0]["message"]["content"]
        print("Response:\n", content.encode("ascii", errors="replace").decode("ascii"))
    else:
        print("Error:", resp.text)
