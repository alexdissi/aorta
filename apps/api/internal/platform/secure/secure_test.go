package secure

import (
	"bytes"
	"testing"
)

func TestPassword(t *testing.T) {
	hash, err := HashPassword("correct horse battery")
	if err != nil {
		t.Fatal(err)
	}
	if ok, _ := VerifyPassword("correct horse battery", hash); !ok {
		t.Fatal("expected a match")
	}
	if ok, _ := VerifyPassword("wrong", hash); ok {
		t.Fatal("expected a mismatch")
	}
}

func TestSealer(t *testing.T) {
	root := bytes.Repeat([]byte{7}, 32)
	s, _ := NewSealer(root, "one")
	other, _ := NewSealer(root, "two")
	sealed := s.Seal("refresh-token")
	if plain, err := s.Open(sealed); err != nil || plain != "refresh-token" {
		t.Fatalf("round trip failed: %q %v", plain, err)
	}
	if _, err := other.Open(sealed); err != ErrUnseal {
		t.Fatal("another purpose must not open it")
	}
}
