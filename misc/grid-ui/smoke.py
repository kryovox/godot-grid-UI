#!/usr/bin/env python3
"""Exercise the actual editor theme in a disposable project and settings profile."""

import argparse
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("--screenshots", type=Path, help="Use an X11 display and save real editor screenshots")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    palette = json.loads((root / "editor/themes/grid/palette.json").read_text())
    with tempfile.TemporaryDirectory(prefix="godot-grid-smoke-") as temporary:
        profile = Path(temporary)
        project = profile / "project"
        shutil.copytree(Path(__file__).with_name("fixture"), project)
        (project / "palette.json").write_text(json.dumps(palette))
        env = os.environ.copy()
        env.update({
            "XDG_CONFIG_HOME": str(profile / "config"),
            "XDG_DATA_HOME": str(profile / "data"),
            "XDG_CACHE_HOME": str(profile / "cache"),
        })
        if os.name == "nt":
            env.update({"APPDATA": str(profile / "config"), "LOCALAPPDATA": str(profile / "data")})
        env["GRID_UI_CUSTOM_FONT"] = str(root / "thirdparty/fonts/Inter_Regular.woff2")
        env["GRID_UI_SCREENSHOTS"] = str(args.screenshots.resolve()) if args.screenshots else ""
        if args.screenshots:
            args.screenshots.mkdir(parents=True, exist_ok=True)
        binary = str(args.binary.resolve())
        command = [
            binary,
            "--editor",
            "--path",
            str(project),
            "--rendering-method",
            "gl_compatibility",
            "--resolution",
            "1440x960",
        ]
        if not args.screenshots:
            command.append("--headless")
        # Import resources before enabling the test plugin's final assertions.
        first = subprocess.run(command + ["--import"], env=env, text=True, capture_output=True, timeout=90)
        print(first.stdout, end="", flush=True)
        print(first.stderr, end="", flush=True)
        if first.returncode:
            raise SystemExit(first.returncode)
        try:
            result = subprocess.run(command, env=env, text=True, capture_output=True, timeout=90)
        except subprocess.TimeoutExpired as error:
            print((error.stdout or b"").decode(errors="replace"), flush=True)
            print((error.stderr or b"").decode(errors="replace"), flush=True)
            raise SystemExit("Native editor verification timed out") from error
        print(result.stdout, end="")
        print(result.stderr, end="")
        if result.returncode or "GRID_UI_SMOKE_OK" not in result.stdout:
            raise SystemExit(result.returncode or 1)


if __name__ == "__main__":
    main()
