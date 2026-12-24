"""``{pada: freq}`` lexicon for the LexiconSegmenter (#10)."""
import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_lexicon  # noqa: E402


def _analysis(*sutras):
    return {
        str(i): {"words": [{"surface_devanagari": w} for w in words]}
        for i, words in enumerate(sutras)
    }


@pytest.mark.parametrize(
    "analysis, want",
    [
        pytest.param(_analysis(["अथ", "योग"]), {"aTa": 1, "yoga": 1}, id="slp1-keys"),
        pytest.param(_analysis(["च", "च"], ["च"]), {"ca": 3}, id="counts-every-occurrence"),
        pytest.param(_analysis(["निरोधः"]), {"niroDaH": 1}, id="keeps-visarga"),
        pytest.param(_analysis(["", " ", "अथ"]), {"aTa": 1}, id="skips-blank-surface"),
        pytest.param({}, {}, id="empty"),
    ],
)
def test_count_padas(analysis, want):
    assert build_lexicon.count_padas(analysis) == want


def test_committed_lexicon_matches_its_source():
    """Fails when word_analysis.json changes and the lexicon is not rebuilt."""
    analysis = json.loads(build_lexicon.SOURCE.read_text(encoding="utf-8"))
    committed = build_lexicon.OUT.read_text(encoding="utf-8")
    assert committed == build_lexicon.render(build_lexicon.count_padas(analysis))
