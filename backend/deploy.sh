#!/bin/sh
# Builds the Go API as WebAssembly and deploys it to Cloudflare Workers.
set -e
cd "$(dirname "$0")"
go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=go
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o ./build/app.wasm .
npx wrangler deploy
