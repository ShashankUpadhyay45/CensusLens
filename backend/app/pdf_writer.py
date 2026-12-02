"""Pure-Python PDF 1.4 report generator with Indian number formatting and multi-page support."""
from pathlib import Path
from typing import List, Sequence


def format_indian_number(value: int | float) -> str:
    n = int(round(value))
    neg = n < 0
    s = str(abs(n))
    if len(s) <= 3:
        res = s
    else:
        last3 = s[-3:]
        rest = s[:-3]
        groups = []
        while len(rest) > 2:
            groups.append(rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.append(rest)
        res = ",".join(reversed(groups)) + "," + last3
    return f"-{res}" if neg else res


def _escape_pdf_text(text: str) -> str:
    # Keep printable ASCII for Helvetica Type1 reliability
    cleaned = "".join(ch if 32 <= ord(ch) <= 126 else " " for ch in text)
    return cleaned.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def write_census_pdf(
    output_path: Path,
    title: str,
    subtitle: str,
    metadata_lines: Sequence[str],
    summary_kpis: Sequence[tuple[str, str]],
    table_headers: Sequence[str],
    table_rows: Sequence[Sequence[str]],
    col_widths: Sequence[int],
    source_attribution: str,
) -> None:
    """Writes a clean multi-page A4 PDF report using standard PDF 1.4 Helvetica streams."""
    page_w, page_h = 595, 842
    margin_x = 40
    pages_cmds: List[List[str]] = []

    def new_page(page_num: int) -> List[str]:
        cmds = [
            # Top teal header bar
            "0.051 0.580 0.533 rg",
            f"0 {page_h - 62} {page_w} 62 re f",
            "BT /F2 15 Tf 1 1 1 rg 40 804 Td (CensusLens - Indian Census Analytics Portal) Tj ET",
            f"BT /F1 9 Tf 0.85 0.98 0.96 rg 40 788 Td ({_escape_pdf_text(subtitle)}) Tj ET",
            # Footer
            "0.886 0.910 0.941 RG 0.8 w 40 42 m 555 42 l S",
            f"BT /F1 8 Tf 0.392 0.455 0.545 rg 40 28 Td ({_escape_pdf_text(source_attribution)}) Tj ET",
            f"BT /F1 8 Tf 0.392 0.455 0.545 rg 515 28 Td (Page {page_num}) Tj ET",
        ]
        return cmds

    cmds = new_page(1)
    y = 752

    # Report Title
    cmds.append(f"BT /F2 16 Tf 0.059 0.090 0.165 rg {margin_x} {y} Td ({_escape_pdf_text(title)}) Tj ET")
    y -= 18
    for line in metadata_lines:
        cmds.append(f"BT /F1 9 Tf 0.392 0.455 0.545 rg {margin_x} {y} Td ({_escape_pdf_text(line)}) Tj ET")
        y -= 13

    y -= 8
    # KPI Summary boxes (2 rows of 3 or 4)
    if summary_kpis:
        box_w = 165
        box_h = 38
        for idx, (label, val) in enumerate(summary_kpis):
            col = idx % 3
            row = idx // 3
            bx = margin_x + col * (box_w + 10)
            by = y - (row * (box_h + 8)) - box_h
            cmds.append("0.973 0.980 0.988 rg")
            cmds.append(f"{bx} {by} {box_w} {box_h} re f")
            cmds.append("0.886 0.910 0.941 RG 0.6 w")
            cmds.append(f"{bx} {by} {box_w} {box_h} re S")
            cmds.append(f"BT /F1 8 Tf 0.392 0.455 0.545 rg {bx + 8} {by + 24} Td ({_escape_pdf_text(label)}) Tj ET")
            cmds.append(f"BT /F2 11 Tf 0.059 0.090 0.165 rg {bx + 8} {by + 9} Td ({_escape_pdf_text(val)}) Tj ET")
        kpi_rows = (len(summary_kpis) + 2) // 3
        y -= kpi_rows * (box_h + 8) + 14

    def draw_table_header(cur_cmds: List[str], cur_y: int) -> int:
        cur_cmds.append("0.945 0.961 0.976 rg")
        cur_cmds.append(f"{margin_x} {cur_y - 18} {page_w - 2 * margin_x} 20 re f")
        cur_cmds.append("0.886 0.910 0.941 RG 0.6 w")
        cur_cmds.append(f"{margin_x} {cur_y - 18} {page_w - 2 * margin_x} 20 re S")
        cx = margin_x + 6
        for h_txt, w in zip(table_headers, col_widths):
            cur_cmds.append(
                f"BT /F2 8 Tf 0.059 0.090 0.165 rg {cx} {cur_y - 11} Td ({_escape_pdf_text(h_txt)}) Tj ET"
            )
            cx += w
        return cur_y - 22

    y = draw_table_header(cmds, y)
    page_num = 1
    for r_idx, row in enumerate(table_rows):
        if y < 72:
            pages_cmds.append(cmds)
            page_num += 1
            cmds = new_page(page_num)
            y = 752
            y = draw_table_header(cmds, y)
        if r_idx % 2 == 1:
            cmds.append("0.973 0.980 0.988 rg")
            cmds.append(f"{margin_x} {y - 14} {page_w - 2 * margin_x} 16 re f")
        cx = margin_x + 6
        for cell, w in zip(row, col_widths):
            max_chars = max(6, int(w / 5.2))
            truncated = cell if len(cell) <= max_chars else cell[: max_chars - 2] + ".."
            cmds.append(
                f"BT /F1 8 Tf 0.059 0.090 0.165 rg {cx} {y - 9} Td ({_escape_pdf_text(truncated)}) Tj ET"
            )
            cx += w
        y -= 16

    pages_cmds.append(cmds)

    # Assemble PDF objects
    objects: List[bytes] = []
    # 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    page_obj_nums = []
    font1_id = 3
    font2_id = 4
    next_id = 5
    page_entries = []
    for p_cmds in pages_cmds:
        stream_data = "\n".join(p_cmds).encode("latin-1", errors="replace")
        content_id = next_id
        page_id = next_id + 1
        next_id += 2
        page_obj_nums.append(page_id)
        page_entries.append((content_id, stream_data, page_id))

    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_nums)
    objects.append(f"<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>".encode("latin-1"))
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

    for content_id, stream_data, page_id in page_entries:
        objects.append(
            f"<< /Length {len(stream_data)} >>\nstream\n".encode("latin-1")
            + stream_data
            + b"\nendstream"
        )
        objects.append(
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w} {page_h}] "
                f"/Resources << /Font << /F1 {font1_id} 0 R /F2 {font2_id} 0 R >> >> "
                f"/Contents {content_id} 0 R >>"
            ).encode("latin-1")
        )

    buf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for idx, obj in enumerate(objects, start=1):
        offsets.append(len(buf))
        buf.extend(f"{idx} 0 obj\n".encode("latin-1"))
        buf.extend(obj)
        buf.extend(b"\nendobj\n")

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    buf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("latin-1")
    )
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(bytes(buf))
