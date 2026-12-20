#!/usr/bin/env python3
"""
Tạo file âm thanh MP3 giọng neural tiếng Việt (edge-tts) kèm file timings.json
để đồng bộ karaoke theo từng đoạn văn mà KHÔNG cần ffmpeg.

Cơ chế tối ưu:
- Chia mỗi chương thành các batch 6 đoạn văn, chạy tối đa 3 batch song song.
- Dùng inactivity timeout 30s cho từng chunk nhận từ websocket (không bị cắt ngang
  khi chương dài đang stream đều).
- Dùng SentenceBoundary + bộ tách frame MPEG Layer III thuần Python để ghép MP3
  sạch sẽ và tính offset thời gian chuẩn đến mili-giây.

Cách dùng:
  py -3 -u scripts/generate-tts.py
  py -3 -u scripts/generate-tts.py --story tan-tro --chapter 1
  py -3 -u scripts/generate-tts.py --voices vi-VN-NamMinhNeural,vi-VN-HoaiMyNeural --force
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Iterable

try:
    import edge_tts
except ImportError:
    print(
        "[LỖI] Chưa cài thư viện edge-tts. Hãy chạy: py -3 -m pip install edge-tts",
        file=sys.stderr,
    )
    sys.exit(1)

ROOT_DIR = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT_DIR / "content" / "stories"
AUDIO_DIR = ROOT_DIR / "public" / "audio"

DEFAULT_VOICES = ["vi-VN-NamMinhNeural", "vi-VN-HoaiMyNeural"]
TICKS_PER_SECOND = 10_000_000.0

# MPEG audio tables (bitrate kbps)
BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
SAMPLERATES = {
    3: [44100, 48000, 32000, 0],  # MPEG 1
    2: [22050, 24000, 16000, 0],  # MPEG 2
    0: [11025, 12000, 8000, 0],   # MPEG 2.5
}


def parse_mp3_frames(data: bytes) -> tuple[bytes, float]:
    """
    Tách toàn bộ MPEG Layer III audio frames hợp lệ (bỏ qua ID3v2 / ID3v1 / Xing/Info/VBRI)
    và trả về (raw_frames_bytes, duration_seconds).
    """
    n = len(data)
    pos = 0

    if n >= 10 and data[:3] == b"ID3":
        size = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        pos = min(n, 10 + size)

    end_limit = n
    if n >= 128 and data[n - 128 : n - 125] == b"TAG":
        end_limit = n - 128

    out_chunks: list[bytes] = []
    total_duration = 0.0

    while pos + 4 <= end_limit:
        if data[pos] != 0xFF or (data[pos + 1] & 0xE0) != 0xE0:
            pos += 1
            continue

        b1 = data[pos + 1]
        b2 = data[pos + 2]

        version_id = (b1 >> 3) & 0x03
        layer = (b1 >> 1) & 0x03
        bitrate_idx = (b2 >> 4) & 0x0F
        sample_idx = (b2 >> 2) & 0x03
        padding = (b2 >> 1) & 0x01

        if version_id == 1 or layer != 1 or bitrate_idx in (0, 15) or sample_idx == 3:
            pos += 1
            continue

        sample_rate = SAMPLERATES[version_id][sample_idx]
        if sample_rate == 0:
            pos += 1
            continue

        if version_id == 3:  # MPEG 1
            bitrate = BITRATES_V1_L3[bitrate_idx] * 1000
            samples_per_frame = 1152
            frame_len = (144 * bitrate) // sample_rate + padding
        else:  # MPEG 2 / 2.5
            bitrate = BITRATES_V2_L3[bitrate_idx] * 1000
            samples_per_frame = 576
            frame_len = (72 * bitrate) // sample_rate + padding

        if frame_len < 4 or pos + frame_len > end_limit:
            break

        frame_bytes = data[pos : pos + frame_len]
        pos += frame_len

        header_slice = frame_bytes[:48]
        if b"Xing" in header_slice or b"Info" in header_slice or b"VBRI" in header_slice:
            continue

        out_chunks.append(frame_bytes)
        total_duration += samples_per_frame / sample_rate

    return b"".join(out_chunks), total_duration


def strip_inline_markdown(text: str) -> str:
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"__(.+?)__", r"\1", text)
    text = re.sub(r"\*(.+?)\*", r"\1", text)
    text = re.sub(r"_(.+?)_", r"\1", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"~~(.+?)~~", r"\1", text)
    text = re.sub(r"^>\s?", "", text, flags=re.MULTILINE)
    text = re.sub(r"^#{1,6}\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def normalize_for_match(text: str) -> str:
    return re.sub(r"[^\w\d]+", "", text.lower())


def parse_chapter_markdown(md_path: Path) -> tuple[int, str, list[tuple[int, str]]]:
    raw = md_path.read_text(encoding="utf-8")
    title = md_path.stem
    number = int(re.sub(r"\D+", "", md_path.stem) or "1")
    body = raw

    if raw.startswith("---"):
        parts = raw.split("---", 2)
        if len(parts) == 3:
            frontmatter = parts[1]
            body = parts[2]
            m_num = re.search(r"^number:\s*(\d+)", frontmatter, re.MULTILINE)
            if m_num:
                number = int(m_num.group(1))
            m_title = re.search(
                r'^title:\s*["\']?(.+?)["\']?\s*$', frontmatter, re.MULTILINE
            )
            if m_title:
                title = m_title.group(1).strip()

    blocks = [
        b.strip() for b in re.split(r"\r?\n\s*\r?\n+", body.strip()) if b.strip()
    ]
    paragraphs: list[tuple[int, str]] = []
    for idx, block in enumerate(blocks):
        if re.match(r"^(-{3,}|\*{3,}|_{3,})$", block):
            continue
        plain = strip_inline_markdown(block)
        if plain.startswith("—"):
            plain = plain.lstrip("—").strip()
        if plain:
            paragraphs.append((idx, plain))

    return number, title, paragraphs


async def synth_batch(
    batch_items: list[tuple[int, str]],
    voice: str,
    retries: int = 4,
    chunk_timeout: float = 30.0,
) -> tuple[bytes, float, list[dict[str, float | int]]]:
    """
    Tổng hợp 1 batch nhỏ các đoạn văn bản với inactivity timeout 30s cho mỗi chunk.
    Trả về (raw_mp3_frames, batch_duration_sec, relative_segments).
    """
    batch_text = "\n\n".join(text for _, text in batch_items)
    last_err: Exception | None = None

    for attempt in range(retries):
        try:
            communicate = edge_tts.Communicate(
                batch_text, voice, boundary="SentenceBoundary"
            )
            audio_chunks: list[bytes] = []
            boundaries: list[dict[str, float | str]] = []

            aiter = communicate.stream().__aiter__()
            while True:
                try:
                    chunk = await asyncio.wait_for(aiter.__anext__(), timeout=chunk_timeout)
                except StopAsyncIteration:
                    break

                ctype = chunk["type"]
                if ctype == "audio":
                    audio_chunks.append(chunk["data"])
                elif ctype == "SentenceBoundary":
                    start = float(chunk["offset"]) / TICKS_PER_SECOND
                    dur = float(chunk["duration"]) / TICKS_PER_SECOND
                    boundaries.append(
                        {
                            "start": start,
                            "end": start + dur,
                            "text": str(chunk.get("text", "")),
                        }
                    )

            raw_mp3 = b"".join(audio_chunks)
            frames_bytes, actual_dur = parse_mp3_frames(raw_mp3)
            if not frames_bytes or actual_dur <= 0:
                raise RuntimeError("Không nhận được frame MP3 hợp lệ từ luồng batch")

            # Ánh xạ từng SentenceBoundary vào đúng paragraph trong batch
            norm_items = [
                (p_idx, normalize_for_match(p_text)) for p_idx, p_text in batch_items
            ]
            para_ranges: dict[int, list[float]] = {}
            cur_pos = 0
            rem = norm_items[0][1] if norm_items else ""

            for b in boundaries:
                b_norm = normalize_for_match(str(b["text"]))
                if not b_norm:
                    continue
                probe = b_norm[: min(18, len(b_norm))]
                while cur_pos < len(norm_items) - 1 and probe not in rem:
                    cur_pos += 1
                    rem = norm_items[cur_pos][1]

                if probe in rem:
                    pos_in_rem = rem.find(probe)
                    rem = rem[pos_in_rem + len(b_norm) :]

                p_idx = norm_items[cur_pos][0]
                b_start = min(actual_dur, float(b["start"]))
                b_end = min(actual_dur, float(b["end"]))
                if p_idx not in para_ranges:
                    para_ranges[p_idx] = [b_start, b_end]
                else:
                    para_ranges[p_idx][1] = max(para_ranges[p_idx][1], b_end)

            rel_segments: list[dict[str, float | int]] = []
            last_end = 0.0
            for i, (p_idx, _) in enumerate(batch_items):
                if p_idx in para_ranges:
                    s, e = para_ranges[p_idx]
                    s = max(last_end, min(s, actual_dur))
                    e = max(s, min(e, actual_dur))
                    last_end = e
                    rel_segments.append(
                        {"paragraphIndex": p_idx, "start": s, "end": e}
                    )
                else:
                    approx_end = actual_dur if i == len(batch_items) - 1 else last_end + 0.3
                    rel_segments.append(
                        {
                            "paragraphIndex": p_idx,
                            "start": last_end,
                            "end": min(actual_dur, approx_end),
                        }
                    )
                    last_end = min(actual_dur, approx_end)

            return frames_bytes, actual_dur, rel_segments
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            wait_sec = 1.5 * (attempt + 1)
            print(
                f"    [Thử lại batch {attempt + 1}/{retries}] lỗi: {repr(exc)} (đợi {wait_sec:.1f}s)",
                flush=True,
            )
            await asyncio.sleep(wait_sec)

    raise RuntimeError(f"Batch thất bại sau {retries} lần thử: {last_err}")


async def generate_for_chapter(
    slug: str,
    md_path: Path,
    voices: Iterable[str],
    batch_size: int = 6,
    concurrency: int = 3,
    force: bool = False,
) -> None:
    number, title, paragraphs = parse_chapter_markdown(md_path)
    padded = str(number).zfill(3)
    out_dir = AUDIO_DIR / slug
    out_dir.mkdir(parents=True, exist_ok=True)

    content_sig = hashlib.sha256(
        json.dumps(
            {"title": title, "paragraphs": paragraphs}, ensure_ascii=False
        ).encode("utf-8")
    ).hexdigest()[:16]

    items = [(-1, title)] + paragraphs
    batches = [items[i : i + batch_size] for i in range(0, len(items), batch_size)]

    for voice in voices:
        mp3_path = out_dir / f"ch-{padded}-{voice}.mp3"
        timings_path = out_dir / f"ch-{padded}-{voice}.timings.json"

        if not force and mp3_path.exists() and timings_path.exists():
            try:
                existing = json.loads(timings_path.read_text(encoding="utf-8"))
                if existing.get("contentHash") == content_sig:
                    print(
                        f"  [Bỏ qua] {slug} Chương {number} ({voice}) — đã có bản mới nhất.",
                        flush=True,
                    )
                    continue
            except Exception:
                pass

        print(
            f"  [Đang tạo] {slug} Chương {number} ({voice}) — {len(paragraphs)} đoạn ({len(batches)} batch, đồng thời {concurrency})...",
            flush=True,
        )

        sem = asyncio.Semaphore(concurrency)

        async def _run_batch(idx: int, b_items: list[tuple[int, str]]):
            async with sem:
                res = await synth_batch(b_items, voice)
                print(
                    f"    ✓ Batch {idx + 1}/{len(batches)} xong ({res[1]:.1f}s)",
                    flush=True,
                )
                return res

        batch_results = await asyncio.gather(
            *[_run_batch(i, b) for i, b in enumerate(batches)]
        )

        all_frames: list[bytes] = []
        segments: list[dict[str, float | int]] = []
        cursor = 0.0

        for frames_bytes, batch_dur, rel_segments in batch_results:
            all_frames.append(frames_bytes)
            for seg in rel_segments:
                segments.append(
                    {
                        "paragraphIndex": seg["paragraphIndex"],
                        "start": round(cursor + float(seg["start"]), 3),
                        "end": round(cursor + float(seg["end"]), 3),
                    }
                )
            cursor += batch_dur

        mp3_path.write_bytes(b"".join(all_frames))
        timings_data = {
            "voice": voice,
            "contentHash": content_sig,
            "duration": round(cursor, 3),
            "segments": segments,
        }
        timings_path.write_text(
            json.dumps(timings_data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(
            f"  [Xong] {mp3_path.relative_to(ROOT_DIR)} ({cursor:.1f}s)",
            flush=True,
        )


async def main_async(args: argparse.Namespace) -> None:
    voices = [v.strip() for v in args.voices.split(",") if v.strip()]
    if not CONTENT_DIR.exists():
        print(f"Không tìm thấy thư mục: {CONTENT_DIR}", flush=True)
        return

    story_dirs = sorted(p for p in CONTENT_DIR.iterdir() if p.is_dir())
    if args.story:
        story_dirs = [p for p in story_dirs if p.name == args.story]

    if not story_dirs:
        print("Không tìm thấy bộ truyện phù hợp.", flush=True)
        return

    for story_dir in story_dirs:
        chapters_dir = story_dir / "chapters"
        if not chapters_dir.exists():
            continue
        md_files = sorted(chapters_dir.glob("*.md"))
        for md_file in md_files:
            raw_head = md_file.read_text(encoding="utf-8")[:500]
            if re.search(r'^kind:\s*["\']?afterword["\']?\s*$', raw_head, re.MULTILINE):
                continue
            num, _, _ = parse_chapter_markdown(md_file)
            if args.chapter is not None and num != args.chapter:
                continue
            await generate_for_chapter(
                story_dir.name,
                md_file,
                voices,
                batch_size=args.batch_size,
                concurrency=args.concurrency,
                force=args.force,
            )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Sinh audio TTS tiếng Việt cho My Lane"
    )
    parser.add_argument("--story", type=str, default=None, help="Chỉ tạo cho 1 slug truyện")
    parser.add_argument("--chapter", type=int, default=None, help="Chỉ tạo cho 1 số chương")
    parser.add_argument(
        "--voices",
        type=str,
        default=",".join(DEFAULT_VOICES),
        help="Danh sách giọng edge-tts cách nhau bởi dấu phẩy",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=6,
        help="Số đoạn văn gộp trong 1 batch (mặc định 6)",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=3,
        help="Số batch chạy đồng thời (mặc định 3)",
    )
    parser.add_argument(
        "--force", action="store_true", help="Tạo lại kể cả khi đã có file"
    )
    args = parser.parse_args()

    asyncio.run(main_async(args))


if __name__ == "__main__":
    main()
