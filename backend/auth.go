package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// The one admin account. main() fills these in from env (see .env.example).
var (
	adminUsername = "admin"
	adminPassword = ""
)

// Login messages from SPEC.md. The frontend shows them as they are.
const (
	msgWrongLogin  = "Wrong username or password"
	msgPleaseLogIn = "Please log in"
)

// A token lasts 12 hours, i.e. one hospital shift.
const tokenLifetime = 12 * time.Hour

// sign is the HMAC-SHA256 of the expiry, keyed with the admin password.
// The password itself is never sent to the browser: it only signs, so only the
// server can make a token that checks out.
func sign(expiry string) string {
	mac := hmac.New(sha256.New, []byte(adminPassword))
	mac.Write([]byte(expiry))
	return hex.EncodeToString(mac.Sum(nil))
}

// makeToken builds "<expiry unix seconds>.<signature>". The expiry travels in
// clear so the server can check it without storing anything (no sessions table).
func makeToken(expiry time.Time) string {
	seconds := strconv.FormatInt(expiry.Unix(), 10)
	return seconds + "." + sign(seconds)
}

// validToken reports whether token was made by us and has not expired yet.
// now is passed in so tests can pretend what time it is.
func validToken(token string, now time.Time) bool {
	expiry, signature, found := strings.Cut(token, ".")
	if !found {
		return false
	}

	// Recompute the signature with our own password. A forged or foreign token
	// will not match. hmac.Equal compares in constant time, so the answer time
	// does not leak how much of the signature was right.
	if !hmac.Equal([]byte(sign(expiry)), []byte(signature)) {
		return false
	}

	seconds, err := strconv.ParseInt(expiry, 10, 64)
	if err != nil {
		return false
	}
	return now.Unix() < seconds
}

// handleLogin checks the one admin username and password and hands out a token.
//
// ponytail: there is no rate limiting on this route, so someone can guess
// passwords as fast as the server answers. A real deployment would add a limit
// (for example a few tries per minute per IP) or a lockout after some failures.
func handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, msgBadJSON)
		return
	}

	// Both comparisons always run (no && short cut) and both are constant time,
	// so the answer does not reveal which of the two fields was wrong.
	userOK := subtle.ConstantTimeCompare([]byte(body.Username), []byte(adminUsername)) == 1
	passOK := subtle.ConstantTimeCompare([]byte(body.Password), []byte(adminPassword)) == 1
	if !userOK || !passOK {
		writeError(w, http.StatusUnauthorized, msgWrongLogin)
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{
		"token": makeToken(time.Now().Add(tokenLifetime)),
	})
}

// requireAdmin guards a handler: the caller must send "Authorization: Bearer <token>"
// with a token from /api/login. It answers 401 itself, so the handler is not called
// when the token is missing, forged or expired.
func requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || !validToken(token, time.Now()) {
			writeError(w, http.StatusUnauthorized, msgPleaseLogIn)
			return
		}
		next(w, r)
	}
}
