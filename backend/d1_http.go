//go:build !js

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"
)

// The database is Cloudflare D1 (hosted SQLite). When the API runs as a normal Go
// server (locally, in tests) it reaches D1 over Cloudflare's HTTP API with a token.
// On Cloudflare Workers, d1_binding.go is used instead. Both values are set by configureD1.
var (
	d1URL      string // https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{db}/query
	d1APIToken string // Cloudflare API token with D1 Edit permission (never committed)
	httpClient = &http.Client{Timeout: 15 * time.Second}
)

// configureD1 reads the D1 settings (see .env.example).
func configureD1(getenv func(string) string) error {
	account, database := getenv("D1_ACCOUNT_ID"), getenv("D1_DATABASE_ID")
	d1APIToken = getenv("D1_API_TOKEN")
	if account == "" || database == "" || d1APIToken == "" {
		return errors.New("D1_ACCOUNT_ID, D1_DATABASE_ID and D1_API_TOKEN are required (see .env.example)")
	}
	d1URL = "https://api.cloudflare.com/client/v4/accounts/" + account + "/d1/database/" + database + "/query"
	return nil
}

// d1Query runs one SQL statement and returns the rows as patients.
// Values go in params and are matched to ?1, ?2... in the SQL, so user input is
// never pasted into the SQL text (no SQL injection).
func d1Query(ctx context.Context, sql string, params ...any) ([]Patient, error) {
	if params == nil {
		params = []any{} // D1 wants [] rather than null
	}
	payload, err := json.Marshal(map[string]any{"sql": sql, "params": params})
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, d1URL, bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+d1APIToken)
	req.Header.Set("Content-Type", "application/json")

	res, err := httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()

	// Shape of D1's answer: {"success":true,"errors":[],"result":[{"results":[ ...rows ]}]}
	var body struct {
		Success bool `json:"success"`
		Errors  []struct {
			Message string `json:"message"`
		} `json:"errors"`
		Result []struct {
			Results []Patient `json:"results"`
		} `json:"result"`
	}
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("D1 returned %s with an unreadable body: %w", res.Status, err)
	}
	if !body.Success || len(body.Result) == 0 {
		return nil, fmt.Errorf("D1 query failed (%s): %v", res.Status, body.Errors)
	}
	return body.Result[0].Results, nil
}
