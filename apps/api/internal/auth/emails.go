package auth

import (
	"aorta/internal/platform/mail"
	"fmt"
	"html"
)

type codeKind int

const (
	codeSignup codeKind = iota
	codeReset
)

type noticeKind int

const (
	noticePasswordChanged noticeKind = iota
	noticePasskeyAdded
)

type emailCopy struct{ subject, lead, body string }

var codeCopy = map[string]map[codeKind]emailCopy{
	"fr": {
		codeSignup: {"Ton code Aorta", "Bienvenue sur Aorta", "Saisis ce code pour créer ton compte. Il expire dans 10 minutes."},
		codeReset:  {"Réinitialise ton mot de passe Aorta", "Mot de passe oublié", "Saisis ce code pour choisir un nouveau mot de passe. Il expire dans 10 minutes."},
	},
	"en": {
		codeSignup: {"Your Aorta code", "Welcome to Aorta", "Enter this code to create your account. It expires in 10 minutes."},
		codeReset:  {"Reset your Aorta password", "Forgot your password", "Enter this code to choose a new password. It expires in 10 minutes."},
	},
}

var noticeCopy = map[string]map[noticeKind]emailCopy{
	"fr": {
		noticePasswordChanged: {"Ton mot de passe Aorta a changé", "Mot de passe modifié", "Ton mot de passe vient d'être changé et tes autres sessions ont été fermées. Si ce n'est pas toi, réinitialise-le tout de suite."},
		noticePasskeyAdded:    {"Nouvelle passkey sur ton compte Aorta", "Passkey ajoutée", "Une nouvelle passkey a été ajoutée à ton compte. Si ce n'est pas toi, supprime-la depuis tes réglages."},
	},
	"en": {
		noticePasswordChanged: {"Your Aorta password changed", "Password changed", "Your password was just changed and your other sessions were signed out. If this wasn't you, reset it right away."},
		noticePasskeyAdded:    {"New passkey on your Aorta account", "Passkey added", "A new passkey was added to your account. If this wasn't you, remove it from your settings."},
	},
}

var existsCopy = map[string]emailCopy{
	"fr": {"Tu as déjà un compte Aorta", "Ton compte existe déjà", "Quelqu'un a essayé de créer un compte avec cette adresse. Si c'est toi, connecte-toi ou réinitialise ton mot de passe."},
	"en": {"You already have an Aorta account", "Your account already exists", "Someone tried to create an account with this address. If it was you, sign in or reset your password."},
}

func pick[K comparable](m map[string]map[K]emailCopy, locale string, kind K) emailCopy {
	if byKind, ok := m[locale]; ok {
		return byKind[kind]
	}
	return m["fr"][kind]
}

func render(to string, c emailCopy, highlight, link string) mail.Message {
	text := c.lead + "\n\n" + c.body
	body := fmt.Sprintf(`<h1 style="font:600 20px system-ui">%s</h1><p style="font:15px system-ui;color:#5e554d">%s</p>`, html.EscapeString(c.lead), html.EscapeString(c.body))
	if highlight != "" {
		text += "\n\n" + highlight
		body += fmt.Sprintf(`<p style="font:600 32px ui-monospace,monospace;letter-spacing:6px">%s</p>`, html.EscapeString(highlight))
	}
	if link != "" {
		text += "\n\n" + link
		body += fmt.Sprintf(`<p><a href="%s" style="font:15px system-ui;color:#d92f52">%s</a></p>`, html.EscapeString(link), html.EscapeString(link))
	}
	return mail.Message{To: to, Subject: c.subject, Text: text, HTML: body}
}

func codeEmail(to, locale string, kind codeKind, code string) mail.Message {
	return render(to, pick(codeCopy, locale, kind), code, "")
}

func noticeEmail(to, locale string, kind noticeKind, appURL string) mail.Message {
	return render(to, pick(noticeCopy, locale, kind), "", appURL+"/app/settings")
}

func accountExistsEmail(to, locale, appURL string) mail.Message {
	c, ok := existsCopy[locale]
	if !ok {
		c = existsCopy["fr"]
	}
	return render(to, c, "", appURL+"/app/")
}
