/* Sitzungszustand: wer lernt, welche Sammlung, welche Darstellung.
 *
 * Im Browser gemerkt, damit das iPad nicht bei jedem Öffnen nach dem Profil
 * fragt. Die Lerndaten selbst liegen ausschließlich auf dem Server. */

const SCHLUESSEL = 'vokabeltrainer.zustand';

const anfang = {
  benutzerId: null,
  sammlungId: null,
  lektionId: null,
  // Der Lernmodus — {wortart: [...], formgruppe: [...]} — steht
  // ABSICHTLICH nicht in der Liste, die unten gespeichert wird: wer
  // heute »nur Verben« übt, soll morgen nicht unbemerkt immer noch
  // darin hängen und sich wundern, wo die Substantive sind. Er gilt
  // für diese Sitzung und ist danach weg.
  lernmodus: null,
  // Beim Lesen die Übersetzung daneben statt eingeklappt darunter.
  // Wird GEMERKT, anders als der Lernmodus: wer mittelhochdeutsche
  // Verse liest, will das beim nächsten Text wieder so — es ist eine
  // Lesegewohnheit und keine Sitzungslaune.
  textNebeneinander: false,
};

function laden() {
  try {
    return { ...anfang, ...JSON.parse(localStorage.getItem(SCHLUESSEL) || '{}') };
  } catch {
    return { ...anfang };
  }
}

export const zustand = laden();

export function merken(aenderungen = {}) {
  Object.assign(zustand, aenderungen);
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify({
      benutzerId: zustand.benutzerId,
      sammlungId: zustand.sammlungId,
      lektionId: zustand.lektionId,
      textNebeneinander: zustand.textNebeneinander,
    }));
  } catch { /* privates Fenster o.ä. — dann eben ohne Gedächtnis */ }
}

/* ------------------------------------------------- Darstellung einstellen */

/** Überträgt die Legasthenie-Einstellungen in die CSS-Variablen.
 *
 * Der Zeichenabstand ist die am besten belegte Maßnahme und darum der
 * Hauptschalter; die Schriftart ist nur ein Angebot. */
/** Die gewählte Farbstimmung — unabhängig vom Legastheniemodus.
 *
 * Zwei Dinge schreiben auf `data-grund`: die eigene Wahl und der
 * Legastheniemodus, der einen ruhigen Grund ableitet. Die Regel ist
 * dieselbe wie bei Retention und Tagesdosis: **eine ausdrückliche
 * Wahl sticht die Ableitung.** Wer Rosa eingestellt hat, behält Rosa,
 * auch wenn der Modus Creme vorschlüge; wer nichts gewählt hat,
 * bekommt, was der Modus ableitet.
 *
 * Steht hier als eigene Veränderliche und nicht im Zustand, der
 * gespeichert wird: sie kommt vom Server und gehört ihm.
 */
let farbstimmung = 'vorgabe';

export function farbstimmungSetzen(wert) {
  farbstimmung = wert || 'vorgabe';
  darstellungSetzen(letzteLegasthenie);
}

let letzteLegasthenie = null;

function grundAnlegen(wurzel, ausLegasthenie) {
  // »vorgabe« heißt: gar kein Attribut — dann entscheidet das Gerät
  // über hell und dunkel, so wie es ohne jede Einstellung wäre.
  const gewaehlt = farbstimmung !== 'vorgabe' ? farbstimmung : null;
  const grund = gewaehlt || ausLegasthenie || null;
  if (grund) wurzel.setAttribute('data-grund', grund);
  else wurzel.removeAttribute('data-grund');
}

export function darstellungSetzen(lg) {
  letzteLegasthenie = lg;
  const wurzel = document.documentElement;
  const aus = !lg || !lg.aktiv;
  if (aus) {
    for (const name of ['--mass', '--zeichenabstand', '--wortabstand',
                        '--zeilenhoehe', '--schrift-wort']) {
      wurzel.style.removeProperty(name);
    }
    wurzel.removeAttribute('data-legasthenie');
    // Die Farbstimmung bleibt: sie hängt nicht am Modus.
    grundAnlegen(wurzel, null);
    return;
  }
  wurzel.setAttribute('data-legasthenie', 'an');
  wurzel.style.setProperty('--mass', String(lg.schriftgroesse ?? 1.25));
  wurzel.style.setProperty('--zeichenabstand', `${lg.zeichenabstand ?? 0.12}em`);
  wurzel.style.setProperty('--wortabstand', `${lg.wortabstand ?? 0.16}em`);
  wurzel.style.setProperty('--zeilenhoehe', String(lg.zeilenhoehe ?? 1.9));
  grundAnlegen(wurzel, lg.hintergrund);

  const schriften = {
    grotesk: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    serifenlos: 'Verdana, Tahoma, "DejaVu Sans", sans-serif',
    opendyslexic: '"OpenDyslexic", "Open Dyslexic", Verdana, sans-serif',
  };
  wurzel.style.setProperty('--schrift-wort',
    schriften[lg.schriftart] || schriften.grotesk);
}
