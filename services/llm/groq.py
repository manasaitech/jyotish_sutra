import json
import os
import requests
import threading

class GroqClient:
    _lock = threading.Lock()
    _rr_index = 0
    FAST_CHAT_MODELS = [
        "llama-3.3-70b-versatile",
        "llama-3.1-8b-instant",
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
    ]
    DEFAULT_MODELS = [
        "openai/gpt-oss-120b",
        "qwen/qwen3.8-27b",
        "openai/gpt-oss-20b",
    ]

   

    def __init__(self, api_key: str = None):
        self.api_key = api_key

    def _get_all_keys(self) -> list:
        raw_keys = []
        if self.api_key:
            raw_keys.append(self.api_key)

        # Gather keys from standard environment variables
        env_keys = [
            os.environ.get("GROQ_API_KEY"),
            os.environ.get("GROQ_API_KEY_FALLBACK"),
            os.environ.get("GROQ_API_KEY_FALLBACK2"),
            os.environ.get("GROQ_API_KEY_FALLBACK3"),
            os.environ.get("GROQ_API_KEY_FALLBACK4"),
            os.environ.get("GROQ_API_KEY_FALLBACK5"),
            os.environ.get("GROQ_API_KEY_FALLBACK6"),
            os.environ.get("GROQ_API_KEY_FALLBACK7"),
            os.environ.get("GROQ_API_KEY_FALLBACK8"),
            os.environ.get("GROQ_API_KEY_FALLBACK9"),
            os.environ.get("GROQ_API_KEY_FALLBACK10"),
        ]

        # Gather any dynamically configured GROQ_API_KEY_* env vars
        for env_name, env_val in os.environ.items():
            if env_name.startswith("GROQ_API_KEY") and env_val:
                raw_keys.append(env_val)

        for k in env_keys:
            if k:
                raw_keys.append(k)

        # Deduplicate while preserving insertion order
        unique_keys = []
        for k in raw_keys:
            if k and k not in unique_keys:
                unique_keys.append(k)
        return unique_keys

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 4000,
        json_mode: bool = False,
        fast_chat: bool = False,
    ) -> str:
        """Call Groq API using thread-safe round-robin across all available API keys with model fallback."""
        keys = self._get_all_keys()
        if not keys:
            return f"Cosmic connection failed: No Groq API keys available.\n\n{self._offline_fallback(user_prompt)}"

        # Get round-robin starting index atomically
        with GroqClient._lock:
            start_idx = GroqClient._rr_index % len(keys)
            GroqClient._rr_index += 1

        # Re-order keys starting from start_idx for full rotation & fallback
        ordered_keys = keys[start_idx:] + keys[:start_idx]

        last_error_message = "No API key configured."
        models = list(self.FAST_CHAT_MODELS if fast_chat else self.DEFAULT_MODELS)
        bad_keys = set()

        for model_name in models:
            model_missing = False
            for key in ordered_keys:
                if not key or key in bad_keys:
                    continue

                try:
                    url = "https://api.groq.com/openai/v1/chat/completions"
                    headers = {
                        "Authorization": f"Bearer {key}",
                        "Content-Type": "application/json",
                    }
                    data = {
                        "model": model_name,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.7,
                        "max_tokens": max_tokens,
                    }
                    if json_mode:
                        data["response_format"] = {"type": "json_object"}

                    response = requests.post(url, headers=headers, json=data, timeout=25)
                    if not response.ok and json_mode and response.status_code == 400 and "response_format" in response.text:
                        data.pop("response_format", None)
                        response = requests.post(url, headers=headers, json=data, timeout=25)

                    if response.ok:
                        res_data = response.json()
                        return res_data["choices"][0]["message"]["content"]

                    last_error_message = f"Model {model_name} with Key ending ...{key[-6:]} HTTP {response.status_code}: {response.text}"
                    if response.status_code == 401:
                        bad_keys.add(key)
                    elif response.status_code == 404 and "model_not_found" in response.text:
                        model_missing = True
                        break
                except Exception as e:
                    last_error_message = f"Model {model_name} with Key ending ...{key[-6:]} Error: {str(e)}"
                    continue
            if model_missing:
                continue

        # If all keys and models fail, log warning and return clean offline interpretation
        print(f"[GroqClient] All keys/models failed: {last_error_message}. Using offline fallback.")
        return self._offline_fallback(user_prompt)

    def stream_generate(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 1200,
        fast_chat: bool = True,
    ):
        """Stream tokens from Groq SSE API with round-robin key rotation and fallback."""
        keys = self._get_all_keys()
        if not keys:
            yield self._offline_fallback(user_prompt)
            return

        with GroqClient._lock:
            start_idx = GroqClient._rr_index % len(keys)
            GroqClient._rr_index += 1

        ordered_keys = keys[start_idx:] + keys[:start_idx]
        models = list(self.FAST_CHAT_MODELS if fast_chat else self.DEFAULT_MODELS)
        bad_keys = set()
        last_error_message = "No API key configured."

        for model_name in models:
            model_missing = False
            for key in ordered_keys:
                if not key or key in bad_keys:
                    continue

                yielded_any = False
                try:
                    url = "https://api.groq.com/openai/v1/chat/completions"
                    headers = {
                        "Authorization": f"Bearer {key}",
                        "Content-Type": "application/json",
                    }
                    payload = {
                        "model": model_name,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.7,
                        "max_tokens": max_tokens,
                        "stream": True,
                    }
                    with requests.post(
                        url,
                        headers=headers,
                        json=payload,
                        stream=True,
                        timeout=(6, 30),
                    ) as response:
                        if not response.ok:
                            err_txt = response.text
                            last_error_message = f"Model {model_name} HTTP {response.status_code}: {err_txt[:160]}"
                            if response.status_code == 401:
                                bad_keys.add(key)
                            elif response.status_code == 404 and "model_not_found" in err_txt:
                                model_missing = True
                                break
                            continue

                        for raw_line in response.iter_lines(decode_unicode=True):
                            if not raw_line:
                                continue
                            line = raw_line.strip()
                            if not line.startswith("data:"):
                                continue
                            data_str = line[5:].strip()
                            if data_str == "[DONE]":
                                break
                            try:
                                chunk = json.loads(data_str)
                                delta = (chunk.get("choices") or [{}])[0].get("delta") or {}
                                content = delta.get("content")
                                if content:
                                    yielded_any = True
                                    yield content
                            except Exception:
                                continue

                        if yielded_any:
                            return
                except Exception as e:
                    last_error_message = f"Stream error ({model_name}): {e}"
                    if yielded_any:
                        return
                    continue

            if model_missing:
                continue

        print(f"[GroqClient] Stream fallback after errors: {last_error_message}")
        yield self._offline_fallback(user_prompt)

    def _offline_fallback(self, user_prompt: str) -> str:
        from services.llm.claude import AnthropicClient
        return AnthropicClient()._offline_vedic_interpretation(user_prompt)
