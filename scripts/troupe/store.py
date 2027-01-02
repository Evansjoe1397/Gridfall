"""Keeps the slow sculpting steps between runs, in the folder named by TROUPE_CACHE. Without it nothing is stored."""
import hashlib
import os
import pickle
import sys
from pathlib import Path

WHO = ""  # Set by build.py: whose figure this is.


def kept(name, sources, make):
    """The result of `make`, remade only when a file of this figure or of the shared workshop changed."""
    folder = os.environ.get("TROUPE_CACHE")
    if not folder:
        return make()
    mark = hashlib.sha1()
    for source in (*sources, "look.py", "rig.py"):
        for place in sys.path[:4]:
            if (Path(place) / source).exists():
                mark.update((Path(place) / source).read_bytes())
    path = Path(folder) / f"{WHO}-{name}-{mark.hexdigest()[:12]}.pickle"
    if path.exists():
        return pickle.loads(path.read_bytes())
    path.parent.mkdir(parents=True, exist_ok=True)
    result = make()
    path.write_bytes(pickle.dumps(result))
    return result
