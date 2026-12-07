#!/usr/bin/env python3
"""Splice src/parts/*.js into src/template.html between //@@BEGIN name / //@@END name markers (then run update.py)."""
import pathlib, re
here = pathlib.Path(__file__).resolve().parent
p = here / "template.html"; s = p.read_text(encoding="utf-8")
for name in ("exterior", "interior", "zoom"):
    part = (here / "parts" / f"{name}.js").read_text(encoding="utf-8").rstrip("\n")
    pat = re.compile(r"//@@BEGIN %s\n.*?//@@END %s\n" % (name, name), re.S)
    s, n = pat.subn(lambda m: f"//@@BEGIN {name}\n{part}\n//@@END {name}\n", s, count=1)
    assert n == 1, name
p.write_text(s, encoding="utf-8"); print("assembled")
