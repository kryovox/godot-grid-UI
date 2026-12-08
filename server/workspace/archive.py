"""Bounded ZIP import/export for the private Grid workspace."""
from pathlib import Path, PurePosixPath
import json
import shutil
import stat
import sys
import zipfile

MAX_BYTES = 1024 * 1024 * 1024
MAX_FILES = 20000
root = Path(sys.argv[2]).resolve()
if sys.argv[1] == "import":
    with zipfile.ZipFile(sys.argv[3]) as archive:
        infos = archive.infolist()
        if len(infos) > MAX_FILES or sum(i.file_size for i in infos) > MAX_BYTES:
            raise ValueError("Архив превышает лимит: 1 ГБ или 20 000 файлов")
        for info in infos:
            name = PurePosixPath(info.filename.replace("\\", "/"))
            if name.is_absolute() or ".." in name.parts or ":" in str(name) or stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError("Недопустимый путь или ссылка в архиве")
            if any(part in {".godot", ".git", "node_modules"} for part in name.parts):
                continue
            target = root.joinpath(*name.parts)
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(info) as source, target.open("wb") as destination:
                    shutil.copyfileobj(source, destination)
    projects = sorted(root.rglob("project.godot"))
    if len(projects) != 1:
        raise ValueError("В архиве должен быть ровно один project.godot")
    print(json.dumps({"relative": projects[0].parent.relative_to(root).as_posix()}))
elif sys.argv[1] == "export":
    with zipfile.ZipFile(sys.stdout.buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in root.rglob("*"):
            relative = path.relative_to(root)
            if path.is_file() and not path.is_symlink() and not any(p in {".godot", ".git", "node_modules"} for p in relative.parts):
                archive.write(path, relative.as_posix())
