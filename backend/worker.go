//go:build js && wasm

package main

import (
	"log"
	"net/http"
	"sync"

	"github.com/syumai/workers-go"
	"github.com/syumai/workers-go/cloudflare"
)

func main() {
	var setup sync.Once
	var setupErr error
	api := corsMiddleware(newMux())

	workers.Serve(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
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
