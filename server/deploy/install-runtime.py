"""Install task-local Node and .NET runtimes without replacing host runtimes."""
from pathlib import Path
import hashlib
import json
import subprocess
import tarfile
import urllib.request

base = Path('/opt/godot-grid')
(base/'runtime').mkdir(parents=True, exist_ok=True)
if not (base/'runtime/node/bin/node').exists():
    url = 'https://nodejs.org/dist/latest-v24.x/'
    lines = urllib.request.urlopen(url+'SHASUMS256.txt',timeout=40).read().decode().splitlines()
    checksum, name = next(line.split() for line in lines if line.endswith('-linux-x64.tar.xz'))
    archive = base/'runtime/node.tar.xz'
    urllib.request.urlretrieve(url+name,archive)
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==checksum
    with tarfile.open(archive) as source:
        source.extractall(base/'runtime',filter='data')
    (base/'runtime'/name.removesuffix('.tar.xz')).rename(base/'runtime/node')
    archive.unlink()
if not (base/'runtime/dotnet/dotnet').exists():
    script=base/'runtime/dotnet-install.sh'
    urllib.request.urlretrieve('https://dot.net/v1/dotnet-install.sh',script)
    subprocess.run(['bash',str(script),'--channel','10.0','--install-dir',str(base/'runtime/dotnet'),'--no-path'],check=True)
subprocess.run([str(base/'runtime/node/bin/node'),'--version'],check=True)
subprocess.run([str(base/'runtime/dotnet/dotnet'),'--version'],check=True)
