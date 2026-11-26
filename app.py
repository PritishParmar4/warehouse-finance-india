from __future__ import annotations
import csv
import io
import json
import os
import sqlite3
from pathlib import Path
from functools import wraps
from flask import Flask, jsonify, render_template, request, session, redirect, url_for, make_response

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "warehouse_finance.db"
SEED_PATH = DATA_DIR / "seed_data.json"

app = Flask(__name__)
app.secret_key = os.environ.get("WAREHOUSE_SECRET_KEY", "local-demo-secret-change-before-deployment")
ADMIN_PASSWORD = os.environ.get("WAREHOUSE_ADMIN_PASSWORD", "warehouse-demo")


def db_conn():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def init_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    con = db_conn()
    con.executescript("""
        CREATE TABLE IF NOT EXISTS metrics (
            metric_key TEXT PRIMARY KEY,
            section TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL DEFAULT '',
            value TEXT NOT NULL DEFAULT '',
            unit TEXT NOT NULL DEFAULT '',
            period_or_as_of TEXT NOT NULL DEFAULT '',
            description TEXT NOT NULL DEFAULT '',
            source_id TEXT NOT NULL DEFAULT '',
            confidence TEXT NOT NULL DEFAULT '',
            display_on_site TEXT NOT NULL DEFAULT 'Yes'
        );
        CREATE TABLE IF NOT EXISTS pledge_series (
            financial_year TEXT PRIMARY KEY,
            value REAL NOT NULL,
            source_id TEXT NOT NULL DEFAULT '',
            note TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS sources (
            source_id TEXT PRIMARY KEY,
            institution TEXT NOT NULL DEFAULT '',
            title TEXT NOT NULL DEFAULT '',
            date TEXT NOT NULL DEFAULT '',
            source_type TEXT NOT NULL DEFAULT '',
            url TEXT NOT NULL DEFAULT '',
            usage_note TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS slide_audit (
            slide_page TEXT PRIMARY KEY,
            claim_in_slide TEXT NOT NULL DEFAULT '',
            website_treatment TEXT NOT NULL DEFAULT '',
            reason TEXT NOT NULL DEFAULT ''
        );
    """)
    has_metrics = con.execute("SELECT COUNT(*) FROM metrics").fetchone()[0]
    if not has_metrics:
        seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))
        con.executemany("""INSERT INTO metrics VALUES (:metric_key,:section,:title,:value,:unit,:period_or_as_of,:description,:source_id,:confidence,:display_on_site)""", seed["metrics"])
        con.executemany("INSERT INTO pledge_series VALUES (:financial_year,:value,:source_id,:note)", seed["pledge_series"])
        con.executemany("INSERT INTO sources VALUES (:source_id,:institution,:title,:date,:source_type,:url,:usage_note)", seed["sources"])
        con.executemany("INSERT INTO slide_audit VALUES (:slide_page,:claim_in_slide,:website_treatment,:reason)", seed["slide_audit"])
    con.commit()
    con.close()


def row_list(con, table, order_by):
    return [dict(r) for r in con.execute(f"SELECT * FROM {table} ORDER BY {order_by}").fetchall()]


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not session.get("admin_logged_in"):
            return jsonify({"error": "Admin login required."}), 401
        return fn(*args, **kwargs)
    return wrapper


@app.get("/")
def home():
    return render_template("index.html")


@app.get("/admin")
def admin():
    return render_template("admin.html", logged_in=bool(session.get("admin_logged_in")))


@app.get("/api/data")
def api_data():
    con = db_conn()
    payload = {
        "metrics": row_list(con, "metrics", "section, metric_key"),
        "pledge_series": row_list(con, "pledge_series", "financial_year"),
        "sources": row_list(con, "sources", "source_id"),
        "slide_audit": row_list(con, "slide_audit", "slide_page"),
    }
    con.close()
    return jsonify(payload)


@app.post("/api/admin/login")
def admin_login():
    body = request.get_json(silent=True) or {}
    password = str(body.get("password", ""))
    if password != ADMIN_PASSWORD:
        return jsonify({"error": "Incorrect password."}), 403
    session["admin_logged_in"] = True
    return jsonify({"ok": True})


@app.post("/api/admin/logout")
def admin_logout():
    session.clear()
    return jsonify({"ok": True})


@app.get("/api/admin/metrics")
@admin_required
def admin_metrics():
    con = db_conn()
    records = row_list(con, "metrics", "section, metric_key")
    sources = row_list(con, "sources", "source_id")
    con.close()
    return jsonify({"metrics": records, "sources": sources})


@app.post("/api/admin/metrics")
@admin_required
def save_metric():
    body = request.get_json(silent=True) or {}
    required = ["metric_key", "title", "value", "unit"]
    if any(not str(body.get(k, "")).strip() for k in required):
        return jsonify({"error": "Metric key, title, value and unit are required."}), 400
    body = {k: str(body.get(k, "")) for k in ["metric_key", "section", "title", "value", "unit", "period_or_as_of", "description", "source_id", "confidence", "display_on_site"]}
    body["display_on_site"] = body["display_on_site"] or "Yes"
    con = db_conn()
    try:
        con.execute("""INSERT INTO metrics(metric_key,section,title,value,unit,period_or_as_of,description,source_id,confidence,display_on_site)
            VALUES (:metric_key,:section,:title,:value,:unit,:period_or_as_of,:description,:source_id,:confidence,:display_on_site)
            ON CONFLICT(metric_key) DO UPDATE SET section=excluded.section,title=excluded.title,value=excluded.value,unit=excluded.unit,
            period_or_as_of=excluded.period_or_as_of,description=excluded.description,source_id=excluded.source_id,confidence=excluded.confidence,display_on_site=excluded.display_on_site""", body)
        con.commit()
    except sqlite3.Error as exc:
        con.close()
        return jsonify({"error": str(exc)}), 400
    con.close()
    return jsonify({"ok": True})


@app.delete("/api/admin/metrics/<metric_key>")
@admin_required
def delete_metric(metric_key):
    con = db_conn()
    con.execute("DELETE FROM metrics WHERE metric_key=?", (metric_key,))
    con.commit()
    con.close()
    return jsonify({"ok": True})


@app.get("/api/admin/export.csv")
@admin_required
def export_csv():
    con = db_conn()
    rows = row_list(con, "metrics", "section, metric_key")
    con.close()
    fields = ["metric_key", "section", "title", "value", "unit", "period_or_as_of", "description", "source_id", "confidence", "display_on_site"]
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    writer.writerows(rows)
    response = make_response("\ufeff" + output.getvalue())
    response.headers["Content-Type"] = "text/csv; charset=utf-8"
    response.headers["Content-Disposition"] = "attachment; filename=warehouse_finance_metrics.csv"
    return response


@app.post("/api/admin/import-csv")
@admin_required
def import_csv():
    uploaded = request.files.get("file")
    if not uploaded or not uploaded.filename.lower().endswith(".csv"):
        return jsonify({"error": "Choose a CSV file exported from the Metrics sheet."}), 400
    try:
        content = uploaded.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(content))
        expected = {"metric_key", "title", "value", "unit"}
        if not expected.issubset(set(reader.fieldnames or [])):
            return jsonify({"error": "CSV headers must include metric_key, title, value and unit. Export the Metrics sheet as CSV UTF-8."}), 400
        records = []
        allowed = ["metric_key", "section", "title", "value", "unit", "period_or_as_of", "description", "source_id", "confidence", "display_on_site"]
        for row in reader:
            if not row.get("metric_key", "").strip():
                continue
            record = {k: (row.get(k) or "").strip() for k in allowed}
            record["display_on_site"] = record["display_on_site"] or "Yes"
            records.append(record)
        con = db_conn()
        con.executemany("""INSERT INTO metrics(metric_key,section,title,value,unit,period_or_as_of,description,source_id,confidence,display_on_site)
            VALUES (:metric_key,:section,:title,:value,:unit,:period_or_as_of,:description,:source_id,:confidence,:display_on_site)
            ON CONFLICT(metric_key) DO UPDATE SET section=excluded.section,title=excluded.title,value=excluded.value,unit=excluded.unit,
            period_or_as_of=excluded.period_or_as_of,description=excluded.description,source_id=excluded.source_id,confidence=excluded.confidence,display_on_site=excluded.display_on_site""", records)
        con.commit()
        con.close()
        return jsonify({"ok": True, "imported": len(records)})
    except Exception as exc:
        return jsonify({"error": f"Could not import CSV: {exc}"}), 400


@app.get("/api/admin/series")
@admin_required
def admin_series():
    con = db_conn()
    records = row_list(con, "pledge_series", "financial_year")
    con.close()
    return jsonify({"pledge_series": records})


@app.post("/api/admin/series")
@admin_required
def save_series():
    body = request.get_json(silent=True) or {}
    fy = str(body.get("financial_year", "")).strip()
    if not fy or body.get("value") in (None, ""):
        return jsonify({"error": "Financial year and amount are required."}), 400
    try:
        value = float(body["value"])
        if value < 0:
            raise ValueError("Amount cannot be negative.")
    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc) or "Amount must be numeric."}), 400
    con = db_conn()
    con.execute("""INSERT INTO pledge_series(financial_year,value,source_id,note) VALUES (?,?,?,?)
        ON CONFLICT(financial_year) DO UPDATE SET value=excluded.value,source_id=excluded.source_id,note=excluded.note""",
        (fy, value, str(body.get("source_id", "")), str(body.get("note", ""))))
    con.commit()
    con.close()
    return jsonify({"ok": True})


@app.delete("/api/admin/series/<financial_year>")
@admin_required
def delete_series(financial_year):
    con = db_conn()
    con.execute("DELETE FROM pledge_series WHERE financial_year=?", (financial_year,))
    con.commit()
    con.close()
    return jsonify({"ok": True})


@app.get("/api/admin/export-series.csv")
@admin_required
def export_series_csv():
    con = db_conn()
    rows = row_list(con, "pledge_series", "financial_year")
    con.close()
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=["financial_year", "value", "source_id", "note"])
    writer.writeheader()
    writer.writerows(rows)
    response = make_response("\ufeff" + output.getvalue())
    response.headers["Content-Type"] = "text/csv; charset=utf-8"
    response.headers["Content-Disposition"] = "attachment; filename=warehouse_finance_pledge_series.csv"
    return response


@app.post("/api/admin/import-series-csv")
@admin_required
def import_series_csv():
    uploaded = request.files.get("file")
    if not uploaded or not uploaded.filename.lower().endswith(".csv"):
        return jsonify({"error": "Choose a CSV file exported from the Pledge Finance sheet."}), 400
    try:
        content = uploaded.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(content))
        expected = {"financial_year", "value"}
        if not expected.issubset(set(reader.fieldnames or [])):
            return jsonify({"error": "CSV headers must include financial_year and value."}), 400
        records = []
        for row in reader:
            fy = (row.get("financial_year") or "").strip()
            if not fy:
                continue
            records.append((fy, float(row.get("value") or 0), (row.get("source_id") or "").strip(), (row.get("note") or "").strip()))
        con = db_conn()
        con.executemany("""INSERT INTO pledge_series(financial_year,value,source_id,note) VALUES (?,?,?,?)
            ON CONFLICT(financial_year) DO UPDATE SET value=excluded.value,source_id=excluded.source_id,note=excluded.note""", records)
        con.commit()
        con.close()
        return jsonify({"ok": True, "imported": len(records)})
    except Exception as exc:
        return jsonify({"error": f"Could not import series CSV: {exc}"}), 400


@app.get("/api/admin/sources")
@admin_required
def admin_sources():
    con = db_conn()
    records = row_list(con, "sources", "source_id")
    con.close()
    return jsonify({"sources": records})


@app.post("/api/admin/sources")
@admin_required
def save_source():
    body = request.get_json(silent=True) or {}
    required = ["source_id", "institution", "title", "url"]
    if any(not str(body.get(k, "")).strip() for k in required):
        return jsonify({"error": "Source ID, institution, title and URL are required."}), 400
    fields = ["source_id", "institution", "title", "date", "source_type", "url", "usage_note"]
    values = [str(body.get(k, "")).strip() for k in fields]
    con = db_conn()
    con.execute("""INSERT INTO sources(source_id,institution,title,date,source_type,url,usage_note) VALUES (?,?,?,?,?,?,?)
        ON CONFLICT(source_id) DO UPDATE SET institution=excluded.institution,title=excluded.title,date=excluded.date,source_type=excluded.source_type,url=excluded.url,usage_note=excluded.usage_note""", values)
    con.commit()
    con.close()
    return jsonify({"ok": True})


@app.delete("/api/admin/sources/<source_id>")
@admin_required
def delete_source(source_id):
    con = db_conn()
    con.execute("DELETE FROM sources WHERE source_id=?", (source_id,))
    con.commit()
    con.close()
    return jsonify({"ok": True})


@app.get("/api/admin/export-sources.csv")
@admin_required
def export_sources_csv():
    con = db_conn()
    rows = row_list(con, "sources", "source_id")
    con.close()
    fields = ["source_id", "institution", "title", "date", "source_type", "url", "usage_note"]
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    writer.writerows(rows)
    response = make_response("\ufeff" + output.getvalue())
    response.headers["Content-Type"] = "text/csv; charset=utf-8"
    response.headers["Content-Disposition"] = "attachment; filename=warehouse_finance_sources.csv"
    return response


@app.post("/api/admin/import-sources-csv")
@admin_required
def import_sources_csv():
    uploaded = request.files.get("file")
    if not uploaded or not uploaded.filename.lower().endswith(".csv"):
        return jsonify({"error": "Choose a CSV file exported from the Sources sheet."}), 400
    try:
        content = uploaded.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(content))
        expected = {"source_id", "institution", "title", "url"}
        if not expected.issubset(set(reader.fieldnames or [])):
            return jsonify({"error": "CSV headers must include source_id, institution, title and url."}), 400
        fields = ["source_id", "institution", "title", "date", "source_type", "url", "usage_note"]
        records = []
        for row in reader:
            if not (row.get("source_id") or "").strip():
                continue
            records.append(tuple((row.get(k) or "").strip() for k in fields))
        con = db_conn()
        con.executemany("""INSERT INTO sources(source_id,institution,title,date,source_type,url,usage_note) VALUES (?,?,?,?,?,?,?)
            ON CONFLICT(source_id) DO UPDATE SET institution=excluded.institution,title=excluded.title,date=excluded.date,source_type=excluded.source_type,url=excluded.url,usage_note=excluded.usage_note""", records)
        con.commit()
        con.close()
        return jsonify({"ok": True, "imported": len(records)})
    except Exception as exc:
        return jsonify({"error": f"Could not import sources CSV: {exc}"}), 400


@app.get("/health")
def health():
    return jsonify({"ok": True, "database": DB_PATH.name})


init_db()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), debug=False)
