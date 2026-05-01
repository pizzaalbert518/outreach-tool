function derivePainHypothesis(lead) {
  const context = String(lead.personalizationContext || "").toLowerCase();
  const industryTag = String(lead.industryTag || "").toLowerCase();
  const company = String(lead.companyName || "").toLowerCase();

  const combined = `${industryTag} ${company} ${context}`;
  const byIndustry = [
    { test: /restaurant|cafe|pub|brasserie|horeca/, pain: "reserveringen, no-shows en piekdrukte in de planning" },
    { test: /bakery|bakker|brood|patisserie/, pain: "dagelijkse productieplanning en bestelling-opvolging" },
    { test: /florist|bloem|flower/, pain: "orderverwerking en last-minute levermomenten" },
    { test: /hairdresser|kapper|barber|beauty/, pain: "afspraakbeheer, reminders en last-minute uitval" },
    { test: /car_repair|garage|autoservice|werkplaats/, pain: "werkplaatsplanning en statusupdates naar klanten" },
    { test: /plumber|loodgieter|electrician|elektricien|installat/, pain: "intake van storingen en slimme taakplanning per monteur" },
    { test: /dentist|physiotherapist|fysio|praktijk/, pain: "afspraakbevestigingen en administratieve follow-up" },
    { test: /laundry|wasserette|stomerij/, pain: "ordertracking en geautomatiseerde klantnotificaties" },
    { test: /tailor|kleermaker|naai/, pain: "inmeetafspraken en voortgangscommunicatie met klanten" }
  ];
  for (const rule of byIndustry) {
    if (rule.test.test(combined)) return rule.pain;
  }

  if (/afspraak|reserver|booking|agenda|planning/.test(combined)) {
    return "het plannen en opvolgen van afspraken";
  }
  if (/offerte|aanvraag|intake|formulier/.test(combined)) {
    return "het sneller verwerken van aanvragen en intakeverzoeken";
  }
  if (/factuur|administratie|betaling|invoice/.test(combined)) {
    return "administratie en facturatieprocessen";
  }

  return "terugkerende operationele taken in jullie dagelijkse proces";
}

function shortContextLine(lead) {
  const clean = lead.personalizationContext
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const punct = clean.match(/^(.{40,220}?[.!?])\s/);
  if (punct?.[1]) return punct[1];
  return clean.length > 220 ? `${clean.slice(0, 217)}...` : clean;
}

export function buildEmailDrafts(leads, runtimeConfig) {
  return leads.map((lead) => {
    const painPoint = derivePainHypothesis(lead);
    const subject = `${runtimeConfig.criteria.subjectPrefix} Automatisering voor ${lead.companyName}`;

    const body = [
      `Beste team van ${lead.companyName},`,
      "",
      "Wij zijn Builders Lab, een studentenorganisatie van Tilburg University met een groep AI-gedreven builders.",
      `Op basis van jullie website (${lead.website}) vermoeden we dat jullie vooral winst kunnen pakken op ${painPoint}.`,
      "",
      "Wij bouwen praktische automatisaties op maat voor kleinere teams, zodat er minder handwerk is en meer tijd overblijft voor klanten.",
      "",
      "Interesse om kort te sparren over een concrete use-case voor jullie bedrijf?",
      "",
      "---",
      "TEST METADATA (voor validatie):",
      `Bedrijf: ${lead.companyName}`,
      `Bedrijfswebsite: ${lead.website}`,
      `Bedrijfsmail (beoogde echte ontvanger): ${lead.intendedCompanyEmail}`,
      `Email bron: ${lead.emailSource}`,
      `Lead query: ${lead.query}`,
      `Korte contextmatch: ${shortContextLine(lead)}`,
      "---"
    ]
      .join("\n");

    return {
      lead,
      email: {
        intendedTo: lead.intendedCompanyEmail,
        to: runtimeConfig.criteria.testInbox,
        subject,
        body
      }
    };
  });
}
