"""Keeps the slow sculpting steps between runs, in the folder named by LOGAN_CACHE. Without it nothing is stored."""
import hashlib
import os
import pickle
from pathlib import Path


def kept(name, sources, make):
    """The result of `make`, remade only when one of the `sources` changed."""
    folder = os.environ.get("LOGAN_CACHE")
    if not folder:
        return make()
    here = Path(__file__).resolve().parent
    mark = hashlib.sha1(b"".join((here / s).read_bytes() for s in sources)).hexdigest()[:12]
    path = Path(folder) / f"{name}-{mark}.pickle"
    if path.exists():
        return pickle.loads(path.read_bytes())
    path.parent.mkdir(parents=True, exist_ok=True)
    result = make()
    path.write_bytes(pickle.dumps(result))
    return result
