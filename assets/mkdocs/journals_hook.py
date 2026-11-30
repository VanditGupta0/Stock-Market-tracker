"""mkdocs hook: publish the top-level journals/ folder as journals/ in the docs site.

The template links docs/journals to ../journals with a symlink. Symlinks don't survive a Windows
checkout, so this hook adds the files at build time instead.
"""
from pathlib import Path

from mkdocs.structure.files import File

ROOT = Path(__file__).resolve().parents[2]
JOURNALS = ROOT / "journals"


def on_files(files, config):
    for path in sorted(JOURNALS.rglob("*")):
        if path.is_file():
            files.append(File(
                path.relative_to(ROOT).as_posix(),
                src_dir=str(ROOT),
                dest_dir=config["site_dir"],
                use_directory_urls=config["use_directory_urls"],
            ))
    return files
