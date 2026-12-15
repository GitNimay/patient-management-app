//go:build !js

package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"strings"
)

// main for running the API as a normal Go server, e.g. on your laptop:
// go run .  (worker.go has the main used on Cloudflare Workers)
func main() {
	loadDotEnv()
	if err := loadConfig(os.Getenv); err != nil {
		log.Fatal(err)
	}
	if err := createTable(context.Background()); err != nil {
		log.Fatal("cannot create the patients table: ", err)
	}

	port := valueOr(os.Getenv("PORT"), "8080")
	log.Println("listening on :" + port)
	log.Fatal(http.ListenAndServe(":"+port, corsMiddleware(newMux())))
}

// loadDotEnv copies KEY=value lines from a local .env file (git-ignored) into the
// environment, so `go run .` works without exporting anything. Real env vars win.
func loadDotEnv() {
	data, err := os.ReadFile(".env")
	if err != nil {
		return // no .env file: just use the real environment
	}
	for _, line := range strings.Split(string(data), "\n") {
		key, value, ok := strings.Cut(strings.TrimSpace(line), "=")
		if ok && !strings.HasPrefix(key, "#") && os.Getenv(key) == "" {
			os.Setenv(key, value)
		}
	}
}
