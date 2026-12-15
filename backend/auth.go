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

var (
	adminUsername = "admin"
	adminPassword = ""
)

const (
	msgWrongLogin  = "Wrong username or password"
	msgPleaseLogIn = "Please log in"
)

const tokenLifetime = 12 * time.Hour

func sign(expiry string) string {
	mac := hmac.New(sha256.New, []byte(adminPassword))
	mac.Write([]byte(expiry))
	return hex.EncodeToString(mac.Sum(nil))
}

func makeToken(expiry time.Time) string {
	seconds := strconv.FormatInt(expiry.Unix(), 10)
	return seconds + "." + sign(seconds)
}

func validToken(token string, now time.Time) bool {
	expiry, signature, found := strings.Cut(token, ".")
	if !found {
		return false
	}

	if !hmac.Equal([]byte(sign(expiry)), []byte(signature)) {
		return false
	}

	seconds, err := strconv.ParseInt(expiry, 10, 64)
	if err != nil {
		return false
	}
	return now.Unix() < seconds
}

func handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, msgBadJSON)
		return
	}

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
