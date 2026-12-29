from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import json
import math
import sqlite3
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
DB = ROOT / "portfolio_data.db"
PORT = int(os.environ.get("PORT", "8000"))
ASSETS = {
    "Nifty_50": {"label": "Nifty 50", "group": "Indexes", "unit": "index points"},
    "Bank_Nifty": {"label": "Bank Nifty", "group": "Indexes", "unit": "index points"},
    "Gold": {"label": "Gold", "group": "Metals", "unit": "INR per 10 grams"},
    "Silver": {"label": "Silver", "group": "Metals", "unit": "INR per kilogram"},
    "Bitcoin": {"label": "Bitcoin", "group": "Crypto", "unit": "INR per coin"},
    "Ethereum": {"label": "Ethereum", "group": "Crypto", "unit": "INR per coin"},
}


def config():
    with sqlite3.connect(DB) as db:
        first, last = db.execute("SELECT MIN(date(Date)), MAX(date(Date)) FROM daily_returns").fetchone()
    return {"assets": ASSETS, "firstDate": first, "lastDate": last}


def calculate(data):
    weights = {key: float(value) for key, value in data.get("weights", {}).items() if float(value) > 0}
    start, end = data.get("startDate", ""), data.get("endDate", "")
    starting = float(data.get("startingValue", 10000))
    if not weights or any(key not in ASSETS for key in weights):
        raise ValueError("Choose one or more assets.")
    if abs(sum(weights.values()) - 100) > 0.01:
        raise ValueError("Weights must add up to 100%.")
    if not start or not end or start > end or starting <= 0:
        raise ValueError("Check the dates and starting value.")
    cols = ", ".join('"' + key + '"' for key in weights)
    sql = f"SELECT date(Date) AS Date, {cols} FROM daily_returns WHERE date(Date) BETWEEN date(?) AND date(?) ORDER BY date(Date)"
    price_sql = f"SELECT date(Date) AS Date, {cols} FROM close_prices WHERE date(Date) BETWEEN date(?) AND date(?) ORDER BY date(Date)"
    with sqlite3.connect(DB) as db:
        db.row_factory = sqlite3.Row
        rows = db.execute(sql, (start, end)).fetchall()
        price_rows = db.execute(price_sql, (start, end)).fetchall()
    if len(rows) < 2:
        raise ValueError("Not enough shared dates in this range.")
    prices_by_date = {row["Date"]: row for row in price_rows}
    value = starting
    peak = starting
    max_drawdown = 0.0
    daily = []
    history = []
    chart = [{"date": rows[0]["Date"], "value": value}]
    for row in rows:
        change = sum(float(row[key] or 0) * weights[key] / 100 for key in weights)
        daily.append(change)
        value *= 1 + change
        peak = max(peak, value)
        max_drawdown = min(max_drawdown, value / peak - 1)
        chart.append({"date": row["Date"], "value": value})
        price_row = prices_by_date.get(row["Date"])
        history.append({
            "date": row["Date"],
            "portfolioReturn": change,
            "portfolioValue": value,
            "assetReturns": {key: float(row[key] or 0) for key in weights},
            "assetPrices": {key: (float(price_row[key]) if price_row and price_row[key] is not None else None) for key in weights},
        })
    days = max((date.fromisoformat(rows[-1]["Date"]) - date.fromisoformat(start)).days, 1)
    years = days / 365.25
    mean = sum(daily) / len(daily)
    variance = sum((x - mean) ** 2 for x in daily) / max(len(daily) - 1, 1)
    volatility = math.sqrt(variance) * math.sqrt(252)
    return {"metrics": {
        "endingValue": value, "totalReturn": value / starting - 1,
        "cagr": (value / starting) ** (1 / years) - 1,
        "volatility": volatility, "sharpe": mean * 252 / volatility if volatility else 0,
        "maxDrawdown": max_drawdown
    }, "chart": chart, "rows": len(rows), "history": history}


class Handler(BaseHTTPRequestHandler):
    def json_reply(self, value, status=200):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/config":
            try:
                self.json_reply(config())
            except Exception as error:
                self.json_reply({"error": str(error)}, 500)
            return
        relative = "index.html" if path == "/" else path.lstrip("/")
        file = (WEB / relative).resolve()
        if WEB.resolve() not in file.parents or not file.is_file():
            self.send_error(404)
            return
        types = {".html": "text/html", ".css": "text/css", ".js": "application/javascript"}
        body = file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", types.get(file.suffix, "text/plain") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(size))
            self.json_reply(calculate(data))
        except (ValueError, TypeError, json.JSONDecodeError) as error:
            self.json_reply({"error": str(error)}, 400)

    def log_message(self, fmt, *args):
        print(fmt % args)


if __name__ == "__main__":
    print(f"Open http://127.0.0.1:{PORT} in your browser")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()



