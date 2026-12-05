#!/usr/bin/env python3
"""CDP 截图工具：稳定截取 WebGL 页面，支持执行 JS 切换状态。"""
import base64
import json
import sys
import time
import urllib.parse
import urllib.request

import websocket

PORT = 9222


def http(path, method="GET"):
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", method=method)
    return json.load(urllib.request.urlopen(req, timeout=20))


class Tab:
    def __init__(self, url):
        target = http("/json/new?" + urllib.parse.quote(url, safe=""), method="PUT")
        self.id = target["id"]
        self.ws = websocket.create_connection(target["webSocketDebuggerUrl"], timeout=120)
        self.msg_id = 0
        self.send("Page.enable")
        self.send("Runtime.enable")
        self.send("Network.enable")
        self.send("Network.setCacheDisabled", {"cacheDisabled": True})

    def send(self, method, params=None):
        self.msg_id += 1
        self.ws.send(json.dumps({"id": self.msg_id, "method": method, "params": params or {}}))
        while True:
            data = json.loads(self.ws.recv())
            if data.get("id") == self.msg_id:
                if "error" in data:
                    raise RuntimeError(data["error"])
                return data.get("result", {})

    def eval(self, expr):
        res = self.send(
            "Runtime.evaluate",
            {"expression": expr, "returnByValue": True, "awaitPromise": True},
        )
        return res.get("result", {}).get("value")

    def wait_ready(self, timeout=40):
        end = time.time() + timeout
        while time.time() < end:
            try:
                if self.eval("!!window.__xmas") and self.eval(
                    "document.getElementById('loader').classList.contains('is-done')"
                ):
                    return True
            except Exception:
                pass
            time.sleep(0.4)
        return False

    def viewport(self, w, h, scale=1):
        self.send(
            "Emulation.setDeviceMetricsOverride",
            {"width": w, "height": h, "deviceScaleFactor": scale, "mobile": False},
        )

    def shot(self, path):
        data = self.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        with open(path, "wb") as f:
            f.write(base64.b64decode(data["data"]))
        return path

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass
        try:
            http(f"/json/close/{self.id}")
        except Exception:
            pass


def shoot(url, out, width=1600, height=900, actions=(), settle=1.2, scale=1):
    tab = Tab(url)
    try:
        tab.viewport(width, height, scale)
        time.sleep(0.3)
        ok = tab.wait_ready()
        time.sleep(settle)
        for js, pause in actions:
            tab.eval(js)
            time.sleep(pause)
        err = tab.eval("(document.getElementById('errbox')||{}).textContent || ''")
        tab.shot(out)
        return ok, err
    finally:
        tab.close()


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("out")
    ap.add_argument("--w", type=int, default=1600)
    ap.add_argument("--h", type=int, default=900)
    ap.add_argument("--js", action="append", default=[])
    args = ap.parse_args()
    actions = [(js, 1.0) for js in args.js]
    ok, err = shoot(args.url, args.out, args.w, args.h, actions)
    print("ready:", ok, "| err:", (err or "none")[:400])
