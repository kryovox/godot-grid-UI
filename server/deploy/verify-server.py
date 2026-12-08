"""Verify deployed Grid Studio with persistent demo projects (run as godotgrid)."""
import json
from pathlib import Path
import subprocess
import time
import urllib.request

BASE = "http://127.0.0.1:18770"


def api(route, body=None):
    request = urllib.request.Request(
        BASE + route,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


status = api("/api/status")
assert status["editorReady"], "Editor binary is not installed"
items = api("/api/projects")
editor = "/opt/godot-grid/editor/Godot_Grid"
for name, kind in [("Grid Studio — демо", "gdscript"), ("Grid Studio — C# демо", "csharp")]:
    project = next((p for p in items if p["name"] == name and p["kind"] == kind), None)
    if project is None:
        project = api("/api/projects", {"name": name, "kind": kind})
    root = Path("/var/lib/godot-grid/projects") / project["id"]
    info = json.loads((root / "meta.json").read_text())
    directory = root / info["relative"]
    if kind == "csharp":
        job = api(f"/api/projects/{project['id']}/build", {})
        for attempt in range(100):
            result = api("/api/builds/" + job["id"])
            if result["status"] != "running":
                break
            time.sleep(2)
        print(result["log"], flush=True)
        assert result["status"] == "success", "C# build failed"
    run = subprocess.run(
        [editor, "--headless", "--path", str(directory), "--quit-after", "60"],
        capture_output=True, text=True, timeout=45, cwd=directory,
    )
    print(run.stdout, run.stderr, flush=True)
    assert run.returncode == 0 and "Grid Studio:" in run.stdout, "Project execution failed"
    if kind == "gdscript" and api("/api/status")["session"] is None:
        session = api(f"/api/projects/{project['id']}/open", {})["session"]
        time.sleep(5)
        current = api("/api/status")["session"]
        assert current and current["id"] == session, "Native editor did not remain open"
        api("/api/session/stop", {"confirm": True})
        for attempt in range(30):
            if api("/api/status")["session"] is None:
                break
            time.sleep(0.2)
        print("VPS_NATIVE_EDITOR_OK", flush=True)
print("VPS_GDSCRIPT_CSHARP_OK", flush=True)
