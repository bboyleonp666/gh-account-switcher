"""Bump the extension version in place and print the new version.

Usage: bump_version.py patch|minor|major
"""
import json
import re
import sys
from pathlib import Path

MANIFEST = Path(__file__).resolve().parents[2] / 'extension' / 'manifest.json'


def bump(version, part):
    major, minor, patch = map(int, version.split('.'))
    return {
        'major': f'{major + 1}.0.0',
        'minor': f'{major}.{minor + 1}.0',
        'patch': f'{major}.{minor}.{patch + 1}',
    }[part]


def main(part):
    text = MANIFEST.read_text()
    old = json.loads(text)['version']
    new = bump(old, part)
    # Rewrite only the two values, so the manifest keeps its formatting.
    text = re.sub(r'("version(?:_name)?":\s*")' + re.escape(old), r'\g<1>' + new, text)
    if json.loads(text)['version'] != new:
        sys.exit(f'Could not set the version to {new} in {MANIFEST}')
    MANIFEST.write_text(text)
    print(new)


if __name__ == '__main__':
    main(sys.argv[1])
