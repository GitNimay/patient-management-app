package main

import (
	"net/http"
	"testing"
	"time"
)

// Tokens are made and checked with the password TestMain sets: "test-password".

func TestValidTokenRoundTrip(t *testing.T) {
	now := time.Now()
	token := makeToken(now.Add(time.Hour))

	if !validToken(token, now) {
		t.Errorf("validToken(%q) = false, want true", token)
	}
}

func TestExpiredTokenRejected(t *testing.T) {
	now := time.Now()
	token := makeToken(now.Add(-time.Minute)) // expired a minute ago

	if validToken(token, now) {
		t.Errorf("validToken(%q) = true for an expired token, want false", token)
	}
}

func TestTamperedTokenRejected(t *testing.T) {
	now := time.Now()
	token := makeToken(now.Add(time.Hour))

	// Change the last character of the signature, so the expiry still parses
	// but the HMAC no longer matches.
	last := token[len(token)-1]
	swapped := byte('a')
	if last == 'a' {
		swapped = 'b'
	}
	tampered := token[:len(token)-1] + string(swapped)

	if validToken(tampered, now) {
		t.Errorf("validToken(%q) = true for a tampered token, want false", tampered)
	}
}

func TestMalformedTokensRejected(t *testing.T) {
	now := time.Now()

	for _, token := range []string{"", "abc", "123.", ".", "123.zz"} {
		if validToken(token, now) {
			t.Errorf("validToken(%q) = true, want false", token)
		}
	}
}

func TestTokenFromAnotherPasswordRejected(t *testing.T) {
	now := time.Now()

	original := adminPassword
	adminPassword = "a-different-password"
	token := makeToken(now.Add(time.Hour))
	adminPassword = original
	t.Cleanup(func() { adminPassword = original })

	if validToken(token, now) {
		t.Errorf("validToken(%q) = true for a token signed with another password, want false", token)
	}
}

func TestLoginSuccess(t *testing.T) {
	rec := serve(newMux(), http.MethodPost, "/api/login",
		`{"username":"admin","password":"test-password"}`)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200, body = %s", rec.Code, rec.Body)
	}
	var body struct {
		Token string `json:"token"`
	}
	decodeBody(t, rec, &body)
	if body.Token == "" {
		t.Fatal("token was empty")
	}
	if !validToken(body.Token, time.Now()) {
		t.Errorf("the token from a successful login is not accepted")
	}
}

func TestLoginWrongPassword(t *testing.T) {
	rec := serve(newMux(), http.MethodPost, "/api/login",
		`{"username":"admin","password":"wrong"}`)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
	var body map[string]string
	decodeBody(t, rec, &body)
	if body["error"] != "Wrong username or password" {
		t.Errorf("error = %q, want Wrong username or password", body["error"])
	}
}

func TestLoginWrongUsername(t *testing.T) {
	rec := serve(newMux(), http.MethodPost, "/api/login",
		`{"username":"someone","password":"test-password"}`)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
	var body map[string]string
	decodeBody(t, rec, &body)
	if body["error"] != "Wrong username or password" {
		t.Errorf("error = %q, want Wrong username or password", body["error"])
	}
}

func TestLoginMalformedJSON(t *testing.T) {
	rec := serve(newMux(), http.MethodPost, "/api/login", `{"username":"admin"`)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	var body map[string]string
	decodeBody(t, rec, &body)
	if body["error"] != "Request body must be valid JSON" {
		t.Errorf("error = %q, want Request body must be valid JSON", body["error"])
	}
}

func TestPatientsNeedLogin(t *testing.T) {
	mux := newMux()

	for _, authorization := range []string{"", "Bearer not-a-real-token"} {
		t.Run("authorization "+authorization, func(t *testing.T) {
			rec := serveWithAuth(mux, http.MethodGet, "/api/patients", "", authorization)

			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401", rec.Code)
			}
			var body map[string]string
			decodeBody(t, rec, &body)
			if body["error"] != "Please log in" {
				t.Errorf("error = %q, want Please log in", body["error"])
			}
		})
	}
}
