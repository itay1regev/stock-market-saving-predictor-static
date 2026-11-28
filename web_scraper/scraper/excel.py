"""Small helpers for writing XLSX workbooks with openpyxl."""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Iterable, Sequence

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

_INVALID = re.compile(r"[\[\]\*\?/\\:]")
HEADER_FONT = Font(bold=True)
HEADER_FILL = PatternFill("solid", fgColor="E2E8F0")


class Sheet:
    def __init__(self, title: str, headers: Sequence[str], rows: Iterable[Sequence[Any]], rtl: bool = False):
        self.title = title
        self.headers = list(headers)
        self.rows = [list(r) for r in rows]
        self.rtl = rtl


def safe_sheet_title(title: str, used: set[str]) -> str:
    base = _INVALID.sub("-", title).strip("'") or "Sheet"
    base = base[:31]
    name, n = base, 2
    while name.lower() in used:
        suffix = f" ({n})"
        name = base[: 31 - len(suffix)] + suffix
        n += 1
    used.add(name.lower())
    return name


def write_workbook(path: Path, sheets: Sequence[Sheet]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    wb = Workbook()
    wb.remove(wb.active)
    used: set[str] = set()
    for sheet in sheets:
        ws = wb.create_sheet(safe_sheet_title(sheet.title, used))
        ws.sheet_view.rightToLeft = sheet.rtl
        ws.append(sheet.headers)
        for cell in ws[1]:
            cell.font = HEADER_FONT
            cell.fill = HEADER_FILL
        for row in sheet.rows:
            ws.append(row)
        ws.freeze_panes = "A2"
        for idx, header in enumerate(sheet.headers, start=1):
            sample = [header] + [r[idx - 1] for r in sheet.rows[:200] if idx - 1 < len(r)]
            width = max((len(str(v)) for v in sample if v is not None), default=8)
            ws.column_dimensions[get_column_letter(idx)].width = min(max(width + 2, 8), 60)
    wb.save(path)
    return path


def to_number(text: Any) -> Any:
    """'1,234' -> 1234, '-5.2%' -> -5.2, '—' -> None; anything else is returned unchanged."""
    if text is None:
        return None
    if isinstance(text, (int, float)):
        return text
    s = str(text).strip().replace(",", "").replace("%", "").replace("‏", "").replace("‎", "")
    if s in ("", "—", "-", "--", "N/A"):
        return None
    try:
        return float(s) if any(c in s for c in ".eE") else int(s)
    except ValueError:
        return str(text).strip()
