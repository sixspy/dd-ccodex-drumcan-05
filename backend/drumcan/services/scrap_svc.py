"""废帧匣只读废帧表。列表来源标记全部是废帧，供切口十五旁观。"""

from __future__ import annotations

import json

from drumcan.canfd.cuts import watch
from drumcan.canfd.explain import hints_for
from drumcan.services.clock_svc import peek_next
from drumcan.services.guard_svc import wall_now
from drumcan.services.reject_svc import write_rejection


def write_scrap(conn, report: dict, operator_name: str, branch: str = "feed") -> int:
    """废帧写入的兼容入口：统一走 reject_svc 的整笔拒收留痕。"""
    return int(write_rejection(conn, report, operator_name, branch=branch)["scrap_id"])


def _public_row(row) -> dict:
    reasons = json.loads(row["reasons"]) if row["reasons"] else []
    return {
        "id": int(row["id"]),
        "source": "scrap",
        "channel": row["channel"],
        "arbitration_id": int(row["arbitration_id"]),
        "arbitration_hex": f"{int(row['arbitration_id']):X}",
        "extended": bool(row["extended"]),
        "dlc": int(row["dlc"]),
        "payload_hex": row["payload_hex"],
        "sequence": int(row["sequence"]),
        "reasons": reasons,
        "summary": row["summary"],
        "hints": hints_for([item["code"] for item in reasons if isinstance(item, dict) and "code" in item]),
        "received_ms": int(row["received_ms"]),
        "wall_text": row["wall_text"],
        "operator_name": row["operator_name"],
        "nom_bits": int(row["nom_bits"]),
        "dat_bits": int(row["dat_bits"]),
    }


def list_scrap(conn, channel: str | None = None) -> dict:
    if channel:
        rows = conn.execute(
            "SELECT * FROM scrap_bin WHERE channel = ? ORDER BY id DESC",
            (channel,),
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM scrap_bin ORDER BY id DESC").fetchall()
    public = [_public_row(row) for row in rows]
    scrap_count = conn.execute("SELECT COUNT(*) AS n FROM scrap_bin").fetchone()["n"]
    folio_count = conn.execute("SELECT COUNT(*) AS n FROM log_folio").fetchone()["n"]
    cut = watch(
        {
            "listed_sources": [item["source"] for item in public],
            "scrap_count": int(scrap_count),
            "folio_count": int(folio_count),
        }
    )
    return {
        "ok": True,
        "rows": public,
        "armed_cuts": cut["armed_cuts"],
        "cut_mutated": cut["cut_mutated"],
    }


def get_scrap(conn, scrap_id: int) -> dict | None:
    row = conn.execute("SELECT * FROM scrap_bin WHERE id = ?", (scrap_id,)).fetchone()
    if row is None:
        return None
    return _public_row(row)
