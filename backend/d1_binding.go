//go:build js && wasm

package main

import (
	"context"
	"encoding/json"
	"errors"
	"syscall/js"

	"github.com/syumai/workers-go/cloudflare"
)

// On Cloudflare Workers the database is reached through the "DB" binding in
// wrangler.jsonc. Cloudflare connects the Worker to D1 itself, so no API token is
// needed here. Locally, d1_http.go is used instead. Same function, same results.

func configureD1(getenv func(string) string) error { return nil }

// d1Query runs one SQL statement and returns the rows as patients.
// Values go in through bind(), matched to ?1, ?2... in the SQL, so user input is
// never pasted into the SQL text (no SQL injection).
func d1Query(ctx context.Context, sql string, params ...any) ([]Patient, error) {
	db := cloudflare.GetBinding("DB")
	if db.IsUndefined() {
		return nil, errors.New("the D1 binding DB is missing (see wrangler.jsonc)")
	}

	result, err := await(db.Call("prepare", sql).Call("bind", params...).Call("all"))
	if err != nil {
		return nil, err
	}

	// result.results is a JavaScript array of row objects. Going through JSON is
	// the simplest way to turn it into Go structs, using the Patient JSON keys.
	text := js.Global().Get("JSON").Call("stringify", result.Get("results")).String()
	var rows []Patient
	err = json.Unmarshal([]byte(text), &rows)
	return rows, err
}

// await waits for a JavaScript Promise and returns its value or its error.
func await(promise js.Value) (js.Value, error) {
	done := make(chan struct{})
	var value js.Value
	var err error

	onSuccess := js.FuncOf(func(_ js.Value, args []js.Value) any {
		value = args[0]
		close(done)
		return nil
	})
	onFailure := js.FuncOf(func(_ js.Value, args []js.Value) any {
		err = errors.New(args[0].Call("toString").String())
		close(done)
		return nil
	})
	defer onSuccess.Release()
	defer onFailure.Release()

	promise.Call("then", onSuccess, onFailure)
	<-done
	return value, err
}
