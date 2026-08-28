import os
import shutil
import subprocess
import json
import sys

CONFIG_FILE = os.path.expanduser("~/.wealth_analyser_config.json")

class ClaudeIntegration:
    @staticmethod
    def get_config():
        """Retrieve stored configuration (e.g., custom Claude CLI path)."""
        if os.path.exists(CONFIG_FILE):
            try:
                with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass
        return {}

    @staticmethod
    def save_config(config):
        """Save configuration (e.g., custom Claude CLI path) locally."""
        try:
            with open(CONFIG_FILE, "w", encoding="utf-8") as f:
                json.dump(config, f, indent=4)
        except Exception as e:
            print(f"[ClaudeIntegration] Failed to save config: {e}")

    @classmethod
    def get_claude_path(cls):
        """Detect or retrieve the configured path for the Claude CLI executable."""
        config = cls.get_config()
        custom_path = config.get("claude_path")
        if custom_path and os.path.exists(custom_path):
            return custom_path

        # 1. Search in PATH
        for cmd in ["claude", "claude.exe", "anthropic", "anthropic.exe"]:
            resolved = shutil.which(cmd)
            if resolved:
                return resolved

        # 2. Check standard Node AppData paths
        appdata = os.environ.get("APPDATA")
        if appdata:
            npm_claude = os.path.join(appdata, "npm", "claude.cmd")
            if os.path.exists(npm_claude):
                return npm_claude
            
        userprofile = os.environ.get("USERPROFILE")
        if userprofile:
            npm_claude_user = os.path.join(userprofile, "AppData", "Roaming", "npm", "claude.cmd")
            if os.path.exists(npm_claude_user):
                return npm_claude_user

        return None

    @classmethod
    def check_connection(cls, path=None):
        """
        Verify if the Claude CLI is available and authenticated.
        Returns a tuple: (is_connected, details_string)
        """
        exec_path = path or cls.get_claude_path()
        if not exec_path:
            return False, "Claude CLI executable not detected on this machine. Please install npm @anthropic-ai/claude-cli or configure path."

        try:
            # Run simple test command (e.g., --version or a quick pipe check)
            res = subprocess.run(
                [exec_path, "--version"],
                capture_output=True,
                text=True,
                shell=True if sys.platform == "win32" else False,
                timeout=5
            )
            if res.returncode == 0:
                return True, f"Connected successfully (using {os.path.basename(exec_path)})"
            
            # If --version is not supported, try running a quick test prompt
            test_prompt = "Say 'OK'"
            res = subprocess.run(
                [exec_path],
                input=test_prompt,
                capture_output=True,
                text=True,
                shell=True if sys.platform == "win32" else False,
                timeout=5
            )
            if res.returncode == 0 and "ok" in res.stdout.lower():
                return True, "Connected successfully (Active Connection)"
            
            return False, f"CLI found at {exec_path} but test execution returned exit code {res.returncode}. Make sure it is authenticated."
        except subprocess.TimeoutExpired:
            return False, "CLI request timed out. Make sure the local Claude CLI is authenticated and active."
        except Exception as e:
            return False, f"Connection failed: {str(e)}"

    @classmethod
    def generate_analysis(cls, prompt_text, progress_callback=None):
        """
        Sends the prompt to the locally installed Claude CLI and returns the raw string response.
        """
        exec_path = cls.get_claude_path()
        if not exec_path:
            raise FileNotFoundError("Claude CLI executable not found.")

        if progress_callback:
            progress_callback("Analysing your financial position...")

        try:
            # We start the process and pipe the prompt to it via stdin
            if progress_callback:
                progress_callback("Building your 20-year projection...")

            # Note: For Windows command files (.cmd, .bat), shell=True is highly recommended
            process = subprocess.Popen(
                [exec_path],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                shell=True if sys.platform == "win32" else False,
                encoding="utf-8"
            )

            if progress_callback:
                progress_callback("Preparing your Wealth Report...")

            stdout, stderr = process.communicate(input=prompt_text, timeout=90)

            if process.returncode != 0:
                err_snippet = stderr[:200] if stderr else "No error details"
                raise RuntimeError(f"Claude CLI exited with code {process.returncode}: {err_snippet}")

            if not stdout or not stdout.strip():
                raise ValueError("Received empty response from local Claude CLI.")

            return stdout.strip()

        except subprocess.TimeoutExpired:
            if 'process' in locals():
                process.kill()
            raise TimeoutError("The analysis request timed out. Please ensure the local Claude CLI is authenticated and responsive.")
        except Exception as e:
            raise e
