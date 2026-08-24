import os
import sys

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from dotenv import load_dotenv
load_dotenv()

from services.llm.groq import GroqClient

def test_groq_fallback():
    print("Testing GroqClient fallback...")
    groq = GroqClient()
    
    response = groq.generate(
        system_prompt="You are a helpful assistant.",
        user_prompt="Say 'Cosmic connection active' in 5 words."
    )
    print("Response received:")
    print(response.encode("ascii", errors="replace").decode("ascii"))

if __name__ == "__main__":
    test_groq_fallback()
