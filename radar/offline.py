"""Translate bibliographic text locally with fixed model weights and no remote code."""

import logging
import re
from functools import lru_cache
from .analysis import CONTRIBUTION, sentences

MODEL = "Sams200/opus-mt-en-zh"
REVISION = "b86e9540537d109f999f23f0f6de71b99bd9ad0a"


@lru_cache(maxsize=1)
def engine():
    try:
        import ctranslate2
        import sentencepiece
        from huggingface_hub import snapshot_download
        from pathlib import Path

        root = Path(
            snapshot_download(
                MODEL,
                revision=REVISION,
                allow_patterns=[
                    "model.bin",
                    "config.json",
                    "shared_vocabulary.json",
                    "source.spm",
                    "target.spm",
                ],
            )
        )
        model = ctranslate2.Translator(
            str(root), device="cpu", compute_type="int8", intra_threads=2
        )
        return model, *[
            sentencepiece.SentencePieceProcessor(model_file=str(root / f"{side}.spm"))
            for side in ("source", "target")
        ]
    except Exception as exc:
        logging.warning("离线翻译模型不可用，使用规则分析 (%s)", type(exc).__name__)
        return None


def acceptable(source, translated):
    """Reject known telecom mistranslations and lost standard identifiers."""
    if (
        not re.search("[\u3400-\u9fff]", translated)
        or len(translated) > 2 * len(source) + 25
    ):
        return False
    if re.search(
        "海事组织|近战|变压器|捍卫民主|跨银行|海峡|MOIMMO|MIMMO", translated, re.I
    ):
        return False
    equivalents = {
        "MIMO": ("mimo", "多输入多输出"),
        "CSI": ("csi", "信道状态信息"),
        "FDD": ("fdd", "频分双工"),
        "Transformer": ("transformer",),
        "precoding": ("预编码",),
        "beamforming": ("波束成形", "波束赋形", "波束形成"),
        "OFDM": ("ofdm", "正交频分复用"),
        "codebook": ("码本",),
    }
    return all(
        term.lower() not in source.lower()
        or any(v in translated.lower() for v in options)
        for term, options in equivalents.items()
    )


def localize(row):
    runtime = engine()
    if not runtime:
        return
    model, src, tgt = runtime
    abstract = row.get("abstract", "")
    lines = sentences(abstract) if abstract else []
    selected = list(
        dict.fromkeys(
            lines[:1]
            + [s for s in lines if re.search(CONTRIBUTION, s, re.I)][:1]
            + lines[-1:]
        )
    )
    texts = [row["title"], *selected]
    texts = [
        re.sub(r"channel state information(?: \(CSI\))?", "CSI", t, flags=re.I)
        for t in texts
    ]
    result = model.translate_batch(
        [src.encode(t, out_type=str)[:480] + ["</s>"] for t in texts],
        beam_size=4,
        no_repeat_ngram_size=3,
        max_decoding_length=300,
    )
    zh = [tgt.decode(r.hypotheses[0]) for r in result]
    if acceptable(texts[0], zh[0]):
        row["title_zh"] = zh[0]
        row["translation"] = "离线机器翻译 · 原文待核对"
    if selected and all(acceptable(en, cn) for en, cn in zip(texts[1:], zh[1:])):
        row["summary_zh"] = "".join(zh[1:])
