#!/usr/bin/env python3
"""Check that no method is called on "this" without being defined.

A call to a method that was renamed or removed elsewhere in the class only
fails when the code path is reached, which can be a long way into a session.
This catches it at lint time instead.
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIRECTORIES = [ROOT / "src"]

# Methods that come from the base class or from GObject rather than from the
# file itself.
INHERITED = {
    "getSettings",
    "initTranslations",
    "openPreferences",
    "add_child",
    "remove_child",
    "set_child_at_index",
    "set_style",
    "get_parent",
    "get_children",
    "get_n_children",
    "connect",
    "connectObject",
    "disconnect",
    "disconnectObject",
    "destroy",
    "set",
    "get",
    "set_property",
    "get_property",
    "notify",
    "bind_property",
    "block_signal_handler",
    "unblock_signal_handler",
}

DEFINED = [
    re.compile(r"^\s+(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{", re.MULTILINE),
    re.compile(r"this\.([A-Za-z_$][\w$]*)\s*="),
    re.compile(r"^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)", re.MULTILINE),
    re.compile(r"^\s*function\s+([A-Za-z_$][\w$]*)", re.MULTILINE),
]

USED = re.compile(r"this\.([A-Za-z_$][\w$]*)\s*\(")


def main():
    problems = []

    for directory in DIRECTORIES:
        for source in sorted(directory.rglob("*.js")):
            text = source.read_text(encoding="utf-8")

            defined = set(INHERITED)
            for pattern in DEFINED:
                defined.update(pattern.findall(text))

            for name in sorted(set(USED.findall(text)) - defined):
                problems.append(f"{source.relative_to(ROOT)}: this.{name}() is not defined")

    for problem in problems:
        print(f"  {problem}")

    if problems:
        print(f"\n{len(problems)} undefined method call(s) found")
        return 1

    print("Method calls resolve")
    return 0


if __name__ == "__main__":
    sys.exit(main())
