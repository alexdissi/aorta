export type Lang = "fr" | "en"

const fr = {
  meta: {
    title: "Aorta · Tes données Google Health, lues pour toi et ton IA",
    description:
      "Récupération, sommeil, effort et âge santé calculés sur tes données Fitbit et Pixel Watch, comparés à ta propre normale. Et un lien privé pour que Claude, ChatGPT ou Gemini les lisent.",
  },
  nav: { how: "Fonctionnement", science: "Science", ai: "Ton IA", privacy: "Confidentialité", open: "Ouvrir Aorta", theme: "Changer de thème", lang: "Langue" },
  hero: {
    eyebrow: "Pour Fitbit Air",
    title: "Chaque matin, sache jusqu'où aller",
    sub: "Aorta lit tes données Google Health et te dit comment tu as récupéré, quel effort ton corps peut prendre et quand te coucher ce soir.",
    primary: "Connecter Google Health",
    secondary: "Voir l'app",
    scroll: "Défiler",
    card: { label: "Récupération", verdict: "Rythme modéré", body: "Effort conseillé entre 40 et 65", bed: "Couche-toi vers 21:45" },
  },
  manifesto: {
    label: "Notre approche",
    lead: "Ta montre mesure des milliers de signaux par jour. Aorta n'en tire qu'une chose : une décision claire chaque matin.",
    tail: "Tout est comparé à ta propre normale, jamais à une moyenne de population, et chaque score dit d'où il vient.",
  },
  moments: {
    label: "Cinq lectures de ta santé",
    items: [
      { img: "sleep", title: "Sommeil", body: "Phases contre ta plage sur 30 nuits, dette, régularité", stat: "7 h 21 · score 93" },
      { img: "recovery", title: "Récupération", body: "VFC, FC au repos, respiration et SpO₂ face à ta normale", stat: "66 % · VFC 69 ms" },
      { img: "activity", title: "Activité", body: "Effort du jour, minutes actives, charge 7 j contre 28 j", stat: "Effort 67 · cible 40–65" },
      { img: "forest", title: "Longévité", body: "Ton Aorta Age et ce qui le fait bouger, en années", stat: "30,8 ans · 1,8 an de moins" },
    ],
  },
  product: {
    label: "L'app",
    title: "Un avis avant un chiffre",
    body: "Le verdict du jour d'abord, puis ce qui l'explique. Six mois d'historique dès la connexion, une synchro toutes les 20 minutes, sur ordinateur comme sur téléphone.",
    points: ["Lecture seule de Google Health", "6 mois récupérés à la connexion", "Français et anglais, clair et sombre"],
  },
  science: {
    label: "Fondé sur la recherche",
    title: "Des chiffres qui viennent de quelque part",
    items: [
      {
        stat: "22 748",
        unit: "personnes",
        body: "Aorta Age suit le Coachable Health Age de Google Research, validé sur la cohorte All of Us : il prédit mieux les maladies cardiométaboliques que l'âge, le sexe et l'IMC seuls.",
        cite: "Lee, Esmaeilpour et al. · Google Research · 2026",
        href: "https://arxiv.org/abs/2611.08568",
      },
      {
        stat: "8 000",
        unit: "pas par jour",
        body: "Le bénéfice sur la mortalité augmente avec les pas puis se stabilise autour de 6 000 à 8 000 pas après 60 ans, et de 8 000 à 10 000 avant.",
        cite: "Paluch et al. · The Lancet Public Health · 2022",
        href: "https://scholar.google.com/scholar?q=Daily+steps+and+all-cause+mortality+a+meta-analysis+of+15+international+cohorts",
      },
      {
        stat: "60 000",
        unit: "participants",
        body: "Dans la UK Biobank, la régularité du sommeil prédit mieux le risque de mortalité que sa durée. Aorta la mesure chaque nuit.",
        cite: "Windred et al. · SLEEP · 2024",
        href: "https://scholar.google.com/scholar?q=Sleep+regularity+is+a+stronger+predictor+of+mortality+risk+than+sleep+duration",
      },
    ],
  },
  quote: { text: "Le sommeil est la chaîne d'or qui relie la santé et nos corps", author: "Thomas Dekker, 1609" },
  ai: {
    label: "Ton IA",
    title: "Pose la question à ton IA, elle lit tes vraies données",
    body: "Crée un lien MCP privé et ajoute-le comme connecteur personnalisé. Claude, ChatGPT ou Gemini lisent ta santé au moment où tu demandes, et chaque lien se révoque séparément.",
    question: "Je peux faire du fractionné aujourd'hui ?",
    tool: "get_health_summary",
    running: "Lecture de tes données",
    done: "Terminé · 0,4 s",
    result: [
      ["recovery", "66 %"],
      ["hrv", "69 ms · +6 %"],
      ["sleepDebt7d", "6 h 56"],
      ["effortTarget", "40–65"],
    ],
    lead: "Plutôt une journée facile.",
    answer: "Ta VFC est dans ta normale, mais tu traînes 6 h 56 de dette de sommeil sur la semaine et ta récupération plafonne à 66 %.",
    scores: [["Récup.", 66, "mid"], ["Sommeil", 93, "sleep"], ["Effort", 67, "peach"]],
    plan: ["Sortie en zone 2, 40 minutes, effort 40 à 65", "Garde le fractionné pour un matin au-dessus de 67 %", "Couche-toi vers 21 h 45 pour rattraper ta dette"],
    composer: "Réponds à",
    connected: "Aorta connecté",
    tools: "6 outils : résumé santé, journées, nuits, séances, historique des scores, âge santé",
  },
  privacy: {
    label: "Confidentialité",
    title: "Tes données restent les tiennes",
    items: [
      ["Lecture seule", "Aorta ne peut rien écrire dans ton compte Google"],
      ["Jetons chiffrés", "Accès Google chiffrés en AES-256-GCM"],
      ["Un lien par IA", "Chaque lien MCP se révoque en un clic"],
      ["Effaçable", "Supprimer ton compte efface tout, tout de suite"],
    ],
  },
  cta: { title: "Ta prochaine nuit commence ce soir", sub: "Connecte Google Health et lis ta première journée dans quelques minutes.", primary: "Connecter Google Health" },
  footer: { privacy: "Confidentialité", terms: "Conditions", medical: "Aorta n'est pas un dispositif médical. Les scores sont des estimations.", photos: "Photos : Unsplash" },
}

const en: typeof fr = {
  meta: {
    title: "Aorta · Your Google Health data, read for you and your AI",
    description:
      "Recovery, sleep, effort and health age computed from your Fitbit and Pixel Watch data, against your own normal. And a private link so Claude, ChatGPT or Gemini can read them.",
  },
  nav: { how: "How it works", science: "Science", ai: "Your AI", privacy: "Privacy", open: "Open Aorta", theme: "Switch theme", lang: "Language" },
  hero: {
    eyebrow: "For Fitbit Air",
    title: "Every morning, know how far to go",
    sub: "Aorta reads your Google Health data and tells you how well you recovered, how much effort your body can take and when to go to bed tonight.",
    primary: "Connect Google Health",
    secondary: "See the app",
    scroll: "Scroll",
    card: { label: "Recovery", verdict: "Keep it moderate", body: "Suggested effort 40 to 65", bed: "Go to bed around 9:45 pm" },
  },
  manifesto: {
    label: "Our approach",
    lead: "Your watch measures thousands of signals a day. Aorta turns them into one thing: a clear call every morning.",
    tail: "Everything is compared to your own normal, never a population average, and every score says where it comes from.",
  },
  moments: {
    label: "Five readings of your health",
    items: [
      { img: "sleep", title: "Sleep", body: "Stages against your 30-night range, debt, regularity", stat: "7h 21 · score 93" },
      { img: "recovery", title: "Recovery", body: "HRV, resting HR, breathing and SpO₂ against your normal", stat: "66% · HRV 69 ms" },
      { img: "activity", title: "Activity", body: "Today's effort, active minutes, 7-day vs 28-day load", stat: "Effort 67 · target 40–65" },
      { img: "forest", title: "Longevity", body: "Your Aorta Age and what moves it, in years", stat: "30.8 years · 1.8 younger" },
    ],
  },
  product: {
    label: "The app",
    title: "A call before a number",
    body: "Today's verdict first, then what explains it. Six months of history from the first sign-in, a sync every 20 minutes, on desktop and on your phone.",
    points: ["Read-only Google Health access", "Six months pulled at sign-in", "English and French, light and dark"],
  },
  science: {
    label: "Built on research",
    title: "Numbers that come from somewhere",
    items: [
      {
        stat: "22,748",
        unit: "people",
        body: "Aorta Age follows Google Research's Coachable Health Age, validated on the All of Us cohort: it predicts cardiometabolic disease better than age, sex and BMI alone.",
        cite: "Lee, Esmaeilpour et al. · Google Research · 2026",
        href: "https://arxiv.org/abs/2611.08568",
      },
      {
        stat: "8,000",
        unit: "steps a day",
        body: "The mortality benefit grows with steps, then levels off around 6,000 to 8,000 steps after 60, and 8,000 to 10,000 before.",
        cite: "Paluch et al. · The Lancet Public Health · 2022",
        href: "https://scholar.google.com/scholar?q=Daily+steps+and+all-cause+mortality+a+meta-analysis+of+15+international+cohorts",
      },
      {
        stat: "60,000",
        unit: "participants",
        body: "In the UK Biobank, sleep regularity predicts mortality risk better than sleep duration. Aorta measures it every night.",
        cite: "Windred et al. · SLEEP · 2024",
        href: "https://scholar.google.com/scholar?q=Sleep+regularity+is+a+stronger+predictor+of+mortality+risk+than+sleep+duration",
      },
    ],
  },
  quote: { text: "Sleep is that golden chain that ties health and our bodies together", author: "Thomas Dekker, 1609" },
  ai: {
    label: "Your AI",
    title: "Ask your AI, it reads your real data",
    body: "Create a private MCP link and add it as a custom connector. Claude, ChatGPT or Gemini read your health when you ask, and each link is revoked on its own.",
    question: "Can I do intervals today?",
    tool: "get_health_summary",
    running: "Reading your data",
    done: "Done · 0.4 s",
    result: [
      ["recovery", "66%"],
      ["hrv", "69 ms · +6%"],
      ["sleepDebt7d", "6h 56"],
      ["effortTarget", "40–65"],
    ],
    lead: "Make it an easy day.",
    answer: "Your HRV is within your normal, but you carry 6h 56 of sleep debt this week and recovery tops out at 66%.",
    scores: [["Recovery", 66, "mid"], ["Sleep", 93, "sleep"], ["Effort", 67, "peach"]],
    plan: ["Zone 2 run, 40 minutes, effort 40 to 65", "Save intervals for a morning above 67%", "Get to bed around 9:45 pm to pay back the debt"],
    composer: "Reply to",
    connected: "Aorta connected",
    tools: "6 tools: health summary, days, nights, workouts, score history, health age",
  },
  privacy: {
    label: "Privacy",
    title: "Your data stays yours",
    items: [
      ["Read-only", "Aorta cannot write to your Google account"],
      ["Encrypted tokens", "Google access encrypted with AES-256-GCM"],
      ["One link per AI", "Each MCP link is revoked in one click"],
      ["Erasable", "Deleting your account erases everything at once"],
    ],
  },
  cta: { title: "Your next night starts tonight", sub: "Connect Google Health and read your first day in a few minutes.", primary: "Connect Google Health" },
  footer: { privacy: "Privacy", terms: "Terms", medical: "Aorta is not a medical device. Scores are estimates.", photos: "Photos: Unsplash" },
}

export const content = { fr, en }
export type Content = typeof fr
