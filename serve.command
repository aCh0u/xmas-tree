#!/bin/bash
# 双击运行：起本地服务器并打开页面（摄像头需要 localhost 或 https）
cd "$(dirname "$0")" || exit 1
PORT=8000
python3 -m http.server "$PORT" >/tmp/xmas-serve.log 2>&1 &
sleep 1
open "http://localhost:$PORT/index.html"
echo "已启动：http://localhost:$PORT/index.html （关闭本终端即停止）"
wait
