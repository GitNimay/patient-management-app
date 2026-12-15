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

var (
	d1URL      string
	d1APIToken string
	httpClient = &http.Client{Timeout: 15 * time.Second}
)

func configureD1(getenv func(string) string) error {
	account, database := getenv("D1_ACCOUNT_ID"), getenv("D1_DATABASE_ID")
	d1APIToken = getenv("D1_API_TOKEN")
	if account == "" || database == "" || d1APIToken == "" {
		return errors.New("D1_ACCOUNT_ID, D1_DATABASE_ID and D1_API_TOKEN are required (see .env.example)")
	}
	d1URL = "https://api.cloudflare.com/client/v4/accounts/" + account + "/d1/database/" + database + "/query"
	return nil
}

func d1Query(ctx context.Context, sql string, params ...any) ([]Patient, error) {
	if params == nil {
		params = []any{}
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
