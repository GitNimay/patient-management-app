//go:build js && wasm

package main

import (
	"log"
	"net/http"
	"sync"

	"github.com/syumai/workers-go"
	"github.com/syumai/workers-go/cloudflare"
)

// main for Cloudflare Workers. The Go code is compiled to WebAssembly and
// workers-go hands each incoming request to the same router the local server uses.
func main() {
	var setup sync.Once
	var setupErr error
	api := corsMiddleware(newMux())

	workers.Serve(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Worker settings and secrets can only be read while a request is running,
		// so the first request loads them and makes sure the table exists.
		setup.Do(func() {
			if setupErr = loadConfig(cloudflare.Getenv); setupErr == nil {
				setupErr = createTable(r.Context())
			}
		})
		if setupErr != nil {
			log.Println("setup:", setupErr)
			writeError(w, http.StatusInternalServerError, msgServer)
			return
		}
		api.ServeHTTP(w, r)
	}))
}
