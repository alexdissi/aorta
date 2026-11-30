import { ArrowLeft } from "lucide-react"
import { useI18n } from "@/i18n"
import { Link } from "@/lib/router"

const privacy = {
  fr: {
    title: "Confidentialité",
    back: "Retour",
    sections: [
      ["Ce qu'Aorta lit", "Avec ton accord, Aorta lit en lecture seule tes données Google Health : activité, fréquence cardiaque, variabilité cardiaque, respiration, oxygène, température cutanée, sommeil, séances, VO₂ max et composition corporelle, ainsi que ton nom, ton e-mail et ta photo de profil Google."],
      ["Pourquoi", "Uniquement pour te montrer ton tableau de bord : scores, tendances et recommandations calculés à partir de tes propres données. Rien n'est utilisé pour de la publicité, rien n'est vendu ni partagé avec des tiers."],
      ["Ton IA", "Si tu crées un lien MCP, l'assistant que tu connectes (Claude, ChatGPT, Gemini…) peut lire ces données en lecture seule, chaque fois que tu lui poses une question. Le traitement côté assistant suit les conditions de son éditeur. Chaque lien se révoque à tout moment dans les réglages."],
      ["Où c'est stocké", "Dans la base PostgreSQL de l'instance Aorta que tu utilises. Les jetons Google sont chiffrés (AES-256-GCM) ; les sessions ne sont stockées que sous forme d'empreintes."],
      ["Combien de temps", "Tant que ton compte existe. « Supprimer mon compte » dans les réglages efface immédiatement ton historique, tes réglages et révoque l'accès Google. Tu peux aussi révoquer l'accès depuis ton compte Google à tout moment."],
      ["Ce qu'Aorta n'est pas", "Un dispositif médical. Les scores sont des estimations et ne remplacent pas l'avis d'un professionnel de santé."],
    ],
    google: "L'utilisation des informations reçues des API Google respecte la politique « Google API Services User Data Policy », y compris les exigences d'utilisation limitée.",
  },
  en: {
    title: "Privacy",
    back: "Back",
    sections: [
      ["What Aorta reads", "With your consent, Aorta reads your Google Health data read-only: activity, heart rate, heart rate variability, breathing, oxygen, skin temperature, sleep, workouts, VO₂ max and body composition, plus your Google name, email and profile picture."],
      ["Why", "Only to show you your dashboard: scores, trends and recommendations computed from your own data. Nothing is used for advertising, sold, or shared with third parties."],
      ["Your AI", "If you create an MCP link, the assistant you connect (Claude, ChatGPT, Gemini…) can read this data read-only whenever you ask it something. Processing on the assistant's side follows its provider's terms. Each link can be revoked at any time in Settings."],
      ["Where it is stored", "In the PostgreSQL database of the Aorta instance you use. Google tokens are encrypted (AES-256-GCM); sessions are stored only as keyed hashes."],
      ["How long", "As long as your account exists. \"Delete my account\" in Settings immediately erases your history and settings and revokes Google access. You can also revoke access from your Google account at any time."],
      ["What Aorta is not", "A medical device. Scores are estimates and do not replace advice from a health professional."],
    ],
    google: "Aorta's use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
  },
}

const terms = {
  fr: {
    title: "Conditions d'utilisation",
    back: "Retour",
    sections: [
      ["Le service", "Aorta affiche des scores, tendances et recommandations calculés à partir de tes propres données Google Health, et peut les transmettre à l'IA que tu connectes par un lien MCP privé."],
      ["Ton compte", "Tu te connectes avec ton compte Google. Tu es responsable de l'usage de tes liens MCP : garde-les privés et révoque ceux que tu n'utilises plus dans les réglages."],
      ["Pas un avis médical", "Aorta n'est pas un dispositif médical. Les scores et l'Aorta Age sont des estimations et ne remplacent pas un professionnel de santé. Ne prends aucune décision médicale sur leur seule base."],
      ["Tes données", "Tes données restent les tiennes. Elles sont traitées comme décrit dans la politique de confidentialité, et « Supprimer mon compte » les efface immédiatement."],
      ["Disponibilité", "Aorta est fourni tel quel, sans garantie de disponibilité ni d'exactitude. Le service peut évoluer ou s'arrêter ; tu peux supprimer ton compte à tout moment."],
    ],
    google: "",
  },
  en: {
    title: "Terms of use",
    back: "Back",
    sections: [
      ["The service", "Aorta shows scores, trends and recommendations computed from your own Google Health data, and can pass them to the AI you connect through a private MCP link."],
      ["Your account", "You sign in with your Google account. You are responsible for your MCP links: keep them private and revoke the ones you no longer use in Settings."],
      ["Not medical advice", "Aorta is not a medical device. Scores and Aorta Age are estimates and do not replace a health professional. Do not make medical decisions on them alone."],
      ["Your data", "Your data stays yours. It is handled as described in the privacy policy, and \"Delete my account\" erases it immediately."],
      ["Availability", "Aorta is provided as is, with no guarantee of availability or accuracy. The service may change or stop; you can delete your account at any time."],
    ],
    google: "",
  },
}

export function Terms() {
  return <Legal doc={terms} other={{ to: "/privacy", fr: "Confidentialité", en: "Privacy" }} />
}

export default function Privacy() {
  return <Legal doc={privacy} other={{ to: "/terms", fr: "Conditions d'utilisation", en: "Terms of use" }} />
}

function Legal({ doc, other }: { doc: typeof privacy; other: { to: string; fr: string; en: string } }) {
  const { prefs } = useI18n()
  const c = doc[prefs.locale]
  return (
    <div className="mx-auto max-w-2xl px-6 py-14">
      <Link to="/" className="inline-flex items-center gap-1.5 text-muted-foreground text-sm hover:text-foreground">
        <ArrowLeft className="size-4" /> {c.back}
      </Link>
      <h1 className="mt-8 font-semibold text-4xl tracking-[-0.03em]">{c.title}</h1>
      <div className="mt-10 space-y-8">
        {c.sections.map(([h, b]) => (
          <section key={h}>
            <h2 className="font-semibold text-[17px]">{h}</h2>
            <p className="mt-2 text-foreground/75 leading-relaxed">{b}</p>
          </section>
        ))}
        {c.google && <p className="border-t pt-6 text-muted-foreground text-sm leading-relaxed">{c.google}</p>}
        <Link to={other.to} className="inline-block text-muted-foreground text-sm hover:text-foreground">
          {other[prefs.locale]} →
        </Link>
      </div>
    </div>
  )
}
