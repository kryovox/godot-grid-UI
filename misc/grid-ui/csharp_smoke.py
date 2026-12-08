#!/usr/bin/env python3
"""Build and execute a minimal C# scene with a locally built Godot .NET SDK."""

import argparse
import os
import subprocess
import tempfile
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("packages", type=Path)
    args = parser.parse_args()
    packages = args.packages.resolve()
    sdks = list(packages.rglob("Godot.NET.Sdk.*.nupkg"))
    if len(sdks) != 1:
        raise SystemExit(f"Expected one locally built Godot.NET.Sdk package, got {sdks}")
    version = sdks[0].name.removeprefix("Godot.NET.Sdk.").removesuffix(".nupkg")
    with tempfile.TemporaryDirectory(prefix="godot-grid-csharp-") as temporary:
        project = Path(temporary)
        (project / "GridCSharpSmoke.csproj").write_text(
            f'<Project Sdk="Godot.NET.Sdk/{version}"><PropertyGroup>'
            "<TargetFramework>net10.0</TargetFramework><EnableDynamicLoading>true</EnableDynamicLoading>"
            "</PropertyGroup></Project>\n"
        )
        (project / "NuGet.Config").write_text(
            '<?xml version="1.0" encoding="utf-8"?><configuration><packageSources><clear/>'
            f'<add key="local-godot" value="{packages.as_posix()}"/>'
            '<add key="nuget" value="https://api.nuget.org/v3/index.json"/>'
            "</packageSources></configuration>\n"
        )
        (project / "project.godot").write_text(
            'config_version=5\n[application]\nconfig/name="Grid CSharp Smoke"\n'
            'run/main_scene="res://Main.tscn"\nconfig/features=PackedStringArray("C#")\n'
            '[dotnet]\nproject/assembly_name="GridCSharpSmoke"\n'
            '[rendering]\nrenderer/rendering_method="gl_compatibility"\n'
        )
        (project / "Main.tscn").write_text(
            "[gd_scene load_steps=2 format=3]\n"
            '[ext_resource type="Script" path="res://Main.cs" id="1"]\n'
            '[node name="Main" type="Node"]\nscript = ExtResource("1")\n'
        )
        (project / "Main.cs").write_text(
            "using Godot;\npublic partial class Main : Node {\n"
            'public override void _Ready() { GD.Print("GRID_UI_CSHARP_OK"); GetTree().Quit(); }\n}\n'
        )
        env = os.environ.copy()
        subprocess.run(
            ["dotnet", "build", str(project / "GridCSharpSmoke.csproj"), "--configuration", "Debug"],
            cwd=project,
            env=env,
            check=True,
            timeout=180,
        )
        result = subprocess.run(
            [str(args.binary.resolve()), "--headless", "--path", str(project), "--quit-after", "60"],
            cwd=project,
            env=env,
            capture_output=True,
            text=True,
            timeout=90,
        )
        print(result.stdout, end="")
        print(result.stderr, end="")
        if result.returncode or "GRID_UI_CSHARP_OK" not in result.stdout:
            raise SystemExit(result.returncode or 1)


if __name__ == "__main__":
    main()
