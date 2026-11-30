package secure

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"runtime"
	"strings"

	"golang.org/x/crypto/argon2"
)

var ErrInvalidHash = errors.New("password hash is not a supported argon2id PHC string")

type argonParams struct {
	memory  uint32
	time    uint32
	threads uint8
	keyLen  uint32
	saltLen uint32
}

var defaultParams = argonParams{memory: 19 * 1024, time: 2, threads: 1, keyLen: 32, saltLen: 16}

var slots = make(chan struct{}, runtime.GOMAXPROCS(0))

func idKey(password, salt []byte, p argonParams) []byte {
	slots <- struct{}{}
	defer func() { <-slots }()
	return argon2.IDKey(password, salt, p.time, p.memory, p.threads, p.keyLen)
}

const maxMemory = 256 * 1024

func HashPassword(plain string) (string, error) {
	p := defaultParams
	salt := make([]byte, p.saltLen)
	_, err := rand.Read(salt)
	if err != nil {
		return "", fmt.Errorf("generate salt: %w", err)
	}
	key := idKey([]byte(plain), salt, p)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s", argon2.Version, p.memory, p.time, p.threads,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key)), nil
}

func VerifyPassword(plain, encoded string) (bool, error) {
	p, salt, key, err := decode(encoded)
	if err != nil {
		return false, err
	}
	p.keyLen = defaultParams.keyLen
	other := idKey([]byte(plain), salt, p)
	return subtle.ConstantTimeCompare(key, other) == 1, nil
}

var equalizer = func() string {
	h, _ := HashPassword("aorta-timing-equalizer")
	return h
}()

func EqualizePasswordTiming() {
	_, _ = VerifyPassword("aorta-timing-equalizer-miss", equalizer)
}

func decode(encoded string) (argonParams, []byte, []byte, error) {
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 || parts[1] != "argon2id" {
		return argonParams{}, nil, nil, ErrInvalidHash
	}
	var version int
	_, err := fmt.Sscanf(parts[2], "v=%d", &version)
	if err != nil || version != argon2.Version {
		return argonParams{}, nil, nil, ErrInvalidHash
	}
	var p argonParams
	_, err = fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &p.memory, &p.time, &p.threads)
	if err != nil || p.memory == 0 || p.memory > maxMemory || p.time == 0 || p.time > 10 || p.threads == 0 {
		return argonParams{}, nil, nil, ErrInvalidHash
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil || len(salt) < 8 {
		return argonParams{}, nil, nil, ErrInvalidHash
	}
	key, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil || len(key) != int(defaultParams.keyLen) {
		return argonParams{}, nil, nil, ErrInvalidHash
	}
	return p, salt, key, nil
}

func NeedsRehash(encoded string) bool {
	p, _, _, err := decode(encoded)
	return err == nil && (p.memory != defaultParams.memory || p.time != defaultParams.time || p.threads != defaultParams.threads)
}
