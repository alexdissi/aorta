//! The two things done to a secret before it touches the database.
//!
//! **Encryption** (AES-256-GCM) for what the server reads back — Google's
//! tokens. **Keyed hashing** (HMAC-SHA256) for what it only has to recognise —
//! the session cookie and Claude's MCP token. Both keys are derived from
//! `SESSION_SECRET` with HKDF, domain-separated. Rotating the secret is the
//! kill switch: every session, MCP link and stored Google grant dies at once.

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::URL_SAFE_NO_PAD as B64;
use base64::Engine;
use hkdf::Hkdf;
use hmac::{Hmac, Mac};
use rand::RngCore;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

pub const TOKEN_PREFIX: &str = "aor_";

struct Keys {
    encryption: [u8; 32],
    token_hash: [u8; 32],
}

static KEYS: OnceLock<Keys> = OnceLock::new();

fn keys() -> &'static Keys {
    KEYS.get_or_init(|| {
        let secret = &crate::config::get().session_secret;
        let hk = Hkdf::<Sha256>::new(Some(b"aorta.v1"), secret.as_bytes());
        let mut encryption = [0u8; 32];
        let mut token_hash = [0u8; 32];
        hk.expand(b"encryption", &mut encryption).expect("hkdf");
        hk.expand(b"token-hash", &mut token_hash).expect("hkdf");
        Keys { encryption, token_hash }
    })
}

/// `iv.tag.ciphertext`, each part base64url.
pub fn encrypt_secret(plain: &str) -> String {
    let cipher = Aes256Gcm::new_from_slice(&keys().encryption).expect("key");
    let mut iv = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut iv);
    let sealed = cipher.encrypt(Nonce::from_slice(&iv), plain.as_bytes()).expect("encrypt");
    // aes-gcm appends the 16-byte tag; store it separately like the original.
    let (body, tag) = sealed.split_at(sealed.len() - 16);
    format!("{}.{}.{}", B64.encode(iv), B64.encode(tag), B64.encode(body))
}

/// `None` when written under another secret, or tampered with.
pub fn decrypt_secret(value: &str) -> Option<String> {
    let parts: Vec<&str> = value.split('.').collect();
    if parts.len() != 3 {
        return None;
    }
    let iv = B64.decode(parts[0]).ok()?;
    let tag = B64.decode(parts[1]).ok()?;
    let mut body = B64.decode(parts[2]).ok()?;
    if iv.len() != 12 || tag.len() != 16 {
        return None;
    }
    body.extend_from_slice(&tag);
    let cipher = Aes256Gcm::new_from_slice(&keys().encryption).ok()?;
    let plain = cipher.decrypt(Nonce::from_slice(&iv), body.as_ref()).ok()?;
    String::from_utf8(plain).ok()
}

/// 256 bits of randomness, prefixed so a leaked string is identifiable.
pub fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    format!("{TOKEN_PREFIX}{}", B64.encode(bytes))
}

pub fn hash_token(token: &str) -> String {
    let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(&keys().token_hash).expect("hmac");
    mac.update(token.as_bytes());
    hex(&mac.finalize().into_bytes())
}

/// `aor_ab12cd34…wxyz` — names a token in a list, useless as one.
pub fn preview_token(token: &str) -> String {
    let body = token.strip_prefix(TOKEN_PREFIX).unwrap_or(token);
    let chars: Vec<char> = body.chars().collect();
    let head: String = chars.iter().take(8).collect();
    let tail: String = chars[chars.len().saturating_sub(4)..].iter().collect();
    format!("{TOKEN_PREFIX}{head}…{tail}")
}

/// PKCE: base64url(32 random bytes) and its S256 challenge.
pub fn pkce_pair() -> (String, String) {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let verifier = B64.encode(bytes);
    let challenge = B64.encode(Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

pub fn random_state() -> String {
    let mut bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut bytes);
    B64.encode(bytes)
}

pub fn constant_eq(a: &str, b: &str) -> bool {
    use subtle::ConstantTimeEq;
    a.len() == b.len() && bool::from(a.as_bytes().ct_eq(b.as_bytes()))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
