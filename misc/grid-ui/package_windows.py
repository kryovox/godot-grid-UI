#!/usr/bin/env python3
"""Validate and package a tested Windows .NET Actions artifact for portable use."""

import argparse
import hashlib
import json
import shutil
import stat
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--run-url", required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="godot-grid-package-") as temporary:
        temporary_root = Path(temporary)
        extracted = temporary_root / "extracted"
        extracted.mkdir()
        with ZipFile(args.artifact) as archive:
            if archive.testzip() is not None:
                raise SystemExit("The downloaded artifact has a ZIP integrity error")
            for entry in archive.infolist():
                destination = (extracted / entry.filename).resolve()
                if not destination.is_relative_to(extracted.resolve()):
                    raise SystemExit("Unsafe archive path")
                if stat.S_ISLNK(entry.external_attr >> 16):
                    raise SystemExit("Unexpected symlink in the Windows artifact")
            archive.extractall(extracted)

        executables = list(extracted.rglob("*.mono.exe"))
        if len(executables) != 1:
            raise SystemExit(f"Expected one Windows .NET editor, found {executables}")
        original_executable = executables[0]
        source_root = original_executable.parent
        if original_executable.read_bytes()[:2] != b"MZ":
            raise SystemExit("The editor is not a Windows executable")
        for required in ["GodotSharp.dll", "GodotTools.dll"]:
            if not list((source_root / "GodotSharp").rglob(required)):
                raise SystemExit(f"Missing managed assembly: {required}")

        package_root = temporary_root / "Godot_Grid_UI_Windows_NET"
        shutil.copytree(source_root, package_root)
        (package_root / original_executable.name).rename(package_root / "Godot_Grid.exe")
        # Godot's supported self-contained mode gives this build its own fresh
        # Grid/Mirage profile beside the executable, including on an existing PC.
        (package_root / "_sc_").write_bytes(b"")
        (package_root / "Start_Grid.cmd").write_bytes(b'@echo off\r\nstart "" "%~dp0Godot_Grid.exe" %*\r\n')
        (package_root / "README_RU.txt").write_text(
            "GODOT GRID UI — WINDOWS x64 / .NET\n\n"
            "1. Распакуйте всю папку в доступное для записи место.\n"
            "2. Запустите Godot_Grid.exe или Start_Grid.cmd.\n"
            "3. Для разработки на C# установите .NET 10 SDK:\n"
            "   https://dotnet.microsoft.com/download/dotnet/10.0\n\n"
            "Оформление: Grid Light, Grid Mirage, Grid Dark.\n"
            "Стартовая тема: Grid Mirage. Шрифты: Golos Text и JetBrains Mono.\n"
            "Темы выбираются в настройках редактора: Interface → Theme.\n\n"
            "Папка GodotSharp должна оставаться рядом с EXE.\n"
            "Файл _sc_ включает переносимый профиль. Настройки появятся в editor_data\n"
            "рядом с редактором. Для GDScript отдельный .NET SDK не требуется.\n"
            "База форка: Godot 4.8 RC. Шаблоны экспорта устанавливаются отдельно.\n\n"
            f"Исходники: https://github.com/kryovox/godot-grid-UI/tree/{args.commit}\n"
            f"Проверки сборки: {args.run_url}\n",
            encoding="utf-8-sig",
        )
        manifest = {
            "product": "Godot Grid UI",
            "platform": "Windows x86_64",
            "variant": ".NET / GDScript + C#",
            "engine": "Godot 4.8 RC",
            "source_commit": args.commit,
            "verified_workflow": args.run_url,
            "portable_profile": True,
            "default_theme": "Grid Mirage",
        }
        (package_root / "BUILD.json").write_text(json.dumps(manifest, indent=2) + "\n")
        checksums = []
        for path in sorted(package_root.rglob("*")):
            if path.is_file():
                checksums.append(
                    f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.relative_to(package_root).as_posix()}"
                )
        (package_root / "SHA256SUMS.txt").write_text("\n".join(checksums) + "\n")
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with ZipFile(args.output, "w", ZIP_DEFLATED, compresslevel=6) as archive:
            for path in sorted(package_root.rglob("*")):
                if path.is_file():
                    archive.write(path, path.relative_to(temporary_root).as_posix())
        with ZipFile(args.output) as archive:
            if archive.testzip() is not None:
                raise SystemExit("The packaged ZIP failed verification")
        checksum = hashlib.sha256(args.output.read_bytes()).hexdigest()
        args.output.with_suffix(".zip.sha256").write_text(f"{checksum}  {args.output.name}\n")
        print(json.dumps({"file": str(args.output.resolve()), "bytes": args.output.stat().st_size, "sha256": checksum}))


if __name__ == "__main__":
    main()
