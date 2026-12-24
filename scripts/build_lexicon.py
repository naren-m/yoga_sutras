"""Build the ``{pada: freq}`` lexicon for sanskrit_analyzer's LexiconSegmenter (#10).

Counts the word splits in ``data/word_analysis.json`` as SLP1 pausa forms and
writes ``backend/app/data/lexicon/yogasutras.json``. A compound counts as its
members (``citta``, ``vftti``, ``niroDaH``), because that is how the source
splits it.

The splits come from ``sanskrit_analyzer`` and no scholar has checked them.
Scoring a segmenter on these same sutras would therefore be circular.

Usage (from the repo root):
  python scripts/build_lexicon.py
"""
import json
import logging
from collections import Counter
from pathlib import Path

from sanskrit_analyzer.models.scripts import Script
from sanskrit_analyzer.segment.lexicon_segmenter import pausa
from sanskrit_analyzer.utils import to_slp1

logger = logging.getLogger(__name__)

REPO = Path(__file__).resolve().parent.parent
SOURCE = REPO / "data" / "word_analysis.json"
OUT = REPO / "backend" / "app" / "data" / "lexicon" / "yogasutras.json"


def count_padas(analysis: dict) -> dict[str, int]:
    """SLP1 pausa form -> occurrences over every sutra's word splits."""
    return dict(
        Counter(
            pausa(to_slp1(word["surface_devanagari"], Script.DEVANAGARI))
            for sutra in analysis.values()
            for word in sutra["words"]
            if word["surface_devanagari"].strip()
        )
    )


def render(lexicon: dict[str, int]) -> str:
    return json.dumps(lexicon, ensure_ascii=False, sort_keys=True, indent=0) + "\n"


def main() -> None:
    lexicon = count_padas(json.loads(SOURCE.read_text(encoding="utf-8")))
    if not lexicon:
        raise SystemExit(f"no words in {SOURCE}; {OUT} left untouched")
    OUT.write_text(render(lexicon), encoding="utf-8")
    logger.info(
        "wrote %s: %d padas, %d occurrences", OUT, len(lexicon), sum(lexicon.values())
    )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    main()
