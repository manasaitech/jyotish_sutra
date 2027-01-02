import os
from services.llm.claude import AnthropicClient
from services.llm.groq import GroqClient

class HybridClient:
    def __init__(self, api_key: str = None, prefer_fast: bool = False):
        self.api_key = api_key
        self.prefer_fast = prefer_fast
        self.claude_client = AnthropicClient(api_key=api_key)
        self.groq_client = GroqClient(api_key=api_key)

    def _has_groq_keys(self) -> bool:
        if self.api_key:
            self.groq_client.api_key = self.api_key
        return bool(self.groq_client._get_all_keys())

    def generate(self, system_prompt: str, user_prompt: str, max_tokens: int = 4000, fast_chat: bool = False, **kwargs) -> str:
        use_fast_groq = self.prefer_fast or fast_chat
        if use_fast_groq and self._has_groq_keys():
            try:
                res = self.groq_client.generate(
                    system_prompt,
                    user_prompt,
                    max_tokens=max_tokens,
                    fast_chat=True,
                    **kwargs,
                )
                if res and "cosmic connection failed" not in res.lower():
                    return res
            except Exception as e:
                print(f"[HybridClient] Fast Groq chat path failed: {e}. Falling back to Claude...")

        # Primary / fallback Claude path
        claude_key = self.api_key or os.environ.get("Claude_API") or os.environ.get("ANTHROPIC_API_KEY")
        if claude_key:
            try:
                self.claude_client.api_key = claude_key
                from anthropic import Anthropic
                self.claude_client.client = Anthropic(api_key=claude_key)

                print("[HybridClient] Attempting Claude request...")
                res = self.claude_client.generate(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    max_tokens=max_tokens if max_tokens else 4000,
                    raise_on_error=True
                )
                return res
            except Exception as e:
                print(f"[HybridClient] Claude API request failed completely: {e}. Falling back to Groq API keys...")
        else:
            print("[HybridClient] No Claude API key configured. Skipping Claude...")

        if self.api_key:
            self.groq_client.api_key = self.api_key
        return self.groq_client.generate(
            system_prompt,
            user_prompt,
            max_tokens=max_tokens,
            fast_chat=use_fast_groq,
            **kwargs,
        )

    def stream_generate(self, system_prompt: str, user_prompt: str, max_tokens: int = 1200, fast_chat: bool = True, **kwargs):
        """Yield incremental text chunks with Groq LPU fast streaming primary and Claude fallback."""
        use_fast_groq = self.prefer_fast or fast_chat
        if use_fast_groq and self._has_groq_keys():
            yielded = False
            try:
                for chunk in self.groq_client.stream_generate(
                    system_prompt,
                    user_prompt,
                    max_tokens=max_tokens,
                    fast_chat=True,
                ):
                    if chunk:
                        yielded = True
                        yield chunk
                if yielded:
                    return
            except Exception as e:
                if yielded:
                    return
                print(f"[HybridClient] Groq stream failed: {e}. Falling back to Claude stream...")

        claude_key = self.api_key or os.environ.get("Claude_API") or os.environ.get("ANTHROPIC_API_KEY")
        if claude_key:
            yielded = False
            try:
                self.claude_client.api_key = claude_key
                from anthropic import Anthropic
                self.claude_client.client = Anthropic(api_key=claude_key)
                for chunk in self.claude_client.stream_generate(
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    max_tokens=max_tokens,
                    raise_on_error=True,
                ):
                    if chunk:
                        yielded = True
                        yield chunk
                if yielded:
                    return
            except Exception as e:
                if yielded:
                    return
                print(f"[HybridClient] Claude stream failed: {e}. Falling back to Groq...")

        if self.api_key:
            self.groq_client.api_key = self.api_key
        for chunk in self.groq_client.stream_generate(
            system_prompt,
            user_prompt,
            max_tokens=max_tokens,
            fast_chat=use_fast_groq,
        ):
            if chunk:
                yield chunk


class LLMFactory:
    @staticmethod
    def get_client(provider: str = None, prefer_fast: bool = False):
        """Factory method to resolve the active LLM provider, prioritizing fast Groq LPU when prefer_fast=True."""
        return HybridClient(prefer_fast=prefer_fast)
            
def generate_response(system_prompt: str, user_prompt: str, provider: str = None) -> str:
    client = LLMFactory.get_client(provider)
    return client.generate(system_prompt, user_prompt)
