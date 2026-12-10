"""Build local artifacts only. Requires installed pinned Node build dependencies and setuptools>=77."""
import os, pathlib, subprocess, sys
root=pathlib.Path(__file__).resolve().parents[1]; release=root/'release'; release.mkdir(exist_ok=True)
npm='npm.cmd' if os.name=='nt' else 'npm'
subprocess.run([npm,'run','build'],cwd=root,check=True)
subprocess.run([npm,'pack','--ignore-scripts','--pack-destination',str(release)],cwd=root,check=True)
subprocess.run([sys.executable,'-c',f'from setuptools.build_meta import build_wheel, build_sdist; print(build_wheel({str(release)!r})); print(build_sdist({str(release)!r}))'],cwd=root/'sdk/python',check=True)
subprocess.run([sys.executable,str(root/'scripts/verify-release.py')],cwd=root,check=True)
