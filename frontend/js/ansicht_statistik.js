/* Der eigene Lernfortschritt.
 *
 * »Und eine Statistik zu meinem Lernfortschritt, das braucht es
 * natürlich auch.«
 *
 * Die Diagramme sind von Hand gezeichnetes SVG, keine Bibliothek. Das
 * Frontend hat bewusst keinen Bauschritt, und eine Diagrammbibliothek
 * wäre das größte Paket im ganzen Werkzeug — für vier Balkenbilder.
 *
 * Zugeschnitten auf WENIG Daten: beim Bauen standen 101 Antworten an
 * zwei Tagen im Protokoll. Jede Kachel muss damit etwas sagen und darf
 * nicht erst nach einem halben Jahr aufwachen. Was ohne Daten nichts
 * aussagt, wird nicht als leeres Gerüst gezeigt, sondern durch einen
 * Satz ersetzt, der sagt, was fehlt.
 */

import { api } from './api.js';
import { h, leeren, anfuegen, svg } from './hilfen.js';
import { zustand, merken } from './zustand.js';

const FARBE = {
  richtig: 'var(--richtig)',
  fast: 'var(--fast)',
  falsch: 'var(--falsch)',
  neu: 'var(--akzent)',
  lernen: 'var(--fast)',
  reif: 'var(--richtig)',
  verlernt: 'var(--falsch)',
};

const TYPNAME = {
  bedeutung_fremd_deutsch: 'Bedeutung erkennen',
  bedeutung_deutsch_fremd: 'Wort bilden',
  form_bilden: 'Form bilden',
  form_bestimmen: 'Form bestimmen',
  formenreihe: 'Ganze Reihe',
  stammformen: 'Stammformen',
  klasse: 'Klasse bestimmen',
  genus: 'Artikel',
};


export async function zeichnen(behaelter) {
  const el = leeren(behaelter);
  el.append(h('h1', { text: 'Dein Fortschritt' }));

  let d;
  let sammlungen = [];
  let spielstand = null;
  try {
    [d, sammlungen, spielstand] = await Promise.all([
      api.statistik(zustand.benutzerId, zustand.statistikSammlung || null),
      api.sammlungen(zustand.benutzerId).catch(() => []),
      api.spiel(zustand.benutzerId).catch(() => null),
    ]);
  } catch (fehler) {
    el.append(h('p', { class: 'leise', text: fehler.message }));
    return;
  }

  anfuegen(el, teilAuswahl(behaelter, sammlungen));

  if (!d.gesamt.antworten) {
    el.append(h('div', { class: 'karte' },
      h('p', { text: 'Noch keine Antwort in den letzten '
                   + `${d.gesamt.tage_betrachtet} Tagen. Sobald du lernst, `
                   + 'steht hier, wie es läuft.' })));
    anfuegen(el, teilWortschatz(d));
    return;
  }

  anfuegen(el, teilStufe(spielstand), teilZahlen(d), teilTaetigkeit(d),
           teilVorschau(d), teilWortschatz(d), teilTempo(d));
}


function teilAuswahl(behaelter, sammlungen) {
  if (!sammlungen.length) return null;
  const wahl = h('select', {},
    h('option', { value: '', text: 'Alle Sammlungen, die du lernst' }),
    sammlungen.filter((s) => s.lerne_ich)
      .map((s) => h('option', { value: String(s.id), text: s.name })));
  wahl.value = zustand.statistikSammlung ? String(zustand.statistikSammlung) : '';
  wahl.addEventListener('change', () => {
    merken({ statistikSammlung: wahl.value ? Number(wahl.value) : null });
    zeichnen(behaelter);
  });
  return h('p', {}, wahl);
}


/** Stufe und Punkte.
 *
 * Steht ÜBER den Zahlen, aber als schmale Karte: die Punkte sind das
 * Spiel, die Zahlen darunter sind die Sache. Wer nur die Punkte
 * ansieht, soll wenigstens an den Zahlen vorbeikommen.
 *
 * Der Balken zeigt den Weg zur nächsten Stufe. Auf der letzten gibt es
 * keinen — ein Balken, der nie voll wird, ist eine Enttäuschung mit
 * Ansage.
 */
function teilStufe(spielstand) {
  if (!spielstand) return null;
  const p = spielstand.punkte;
  const st = p.stufe;
  const karte = h('div', { class: 'karte' },
    h('div', { class: 'stufe-kopf' },
      h('b', { class: 'stufe-name', text: `Stufe ${st.nummer}: ${st.name}` }),
      h('span', { class: 'leise',
                  text: `${p.gesamt.toLocaleString('de-DE')} Punkte` })));
  if (st.anteil !== null) {
    karte.append(
      h('div', { class: 'zielbalken' },
        h('i', { style: `width:${Math.round(st.anteil * 100)}%` })),
      h('p', { class: 'leise', style: 'margin:.3rem 0 0',
               text: `Noch ${(st.naechste - p.gesamt).toLocaleString('de-DE')}`
                   + ' Punkte bis zur nächsten Stufe.' }));
  }
  karte.append(h('p', { class: 'leise', style: 'margin:.5rem 0 0',
    text: 'Punkte gibt es fürs Drankommen, nicht fürs Richtigliegen: je '
        + 'Aufgabe und Tag einmal, egal wie es ausging. Am meisten bringt, '
        + 'was dauerhaft sitzt — und dorthin führt kein Nachmittag, '
        + 'sondern nur Zeit.' }));
  return karte;
}


/** Die vier Zahlen, die man ohne Diagramm versteht. */
function teilZahlen(d) {
  const g = d.gesamt;
  return h('div', { class: 'karte' },
    h('div', { class: 'zahlen' },
      zahl(g.antworten, `Antworten in ${g.tage_betrachtet} Tagen`),
      zahl(g.quote === null ? '—' : `${g.quote} %`, 'auf Anhieb richtig'),
      zahl(g.aktive_tage, 'Tage gelernt'),
      zahl(g.straehne, g.straehne === 1 ? 'Tag am Stück' : 'Tage am Stück')),
    // Was die Strähne bedeutet, muss dabeistehen. »4 Tage am Stück« las
    // sich früher als »an vier Tagen etwas getippt« — und genau so war
    // es auch gerechnet. Jetzt ist es das Tagesziel, und das ist eine
    // andere Aussage.
    h('p', { class: 'leise', style: 'margin:.6rem 0 0' },
      `Ein Tag zählt, wenn das Tagesziel von ${g.straehne_ziel} `
      + `${g.straehne_ziel === 1 ? 'Frage' : 'Fragen'} aufgeht — oder `
      + 'wenn nichts mehr fällig war.',
      g.straehne_laengste > g.straehne
        ? ` Am längsten waren es ${g.straehne_laengste} Tage.` : '',
      g.straehne_joker?.length
        ? ` ${g.straehne_joker.length === 1
             ? 'Ein Fehltag ist dabei überbrückt'
             : `${g.straehne_joker.length} Fehltage sind dabei überbrückt`}`
          + ' — zwei im Monat trägt die Strähne mit, der dritte reißt sie.'
          + ' Ein geschenkter Joker trägt einen weiteren, vier Wochen lang.'
        : ''),
    g.fast
      ? h('p', { class: 'leise', style: 'margin:.6rem 0 0',
                 text: `Dazu ${g.fast}× »fast« — ein Zeichen daneben, beim `
                     + 'zweiten Versuch richtig. Das zählt nicht als Fehler.' })
      : null);
}

function zahl(wert, beschriftung) {
  return h('div', { class: 'zahl' },
    h('b', { text: String(wert) }), h('span', { text: beschriftung }));
}


/** Eine Zeile unter dem Diagramm, die sagt, was man angetippt hat.
 *
 * Die Zahlen hingen bisher ausschließlich in `<title>`-Elementen —
 * also im Mouseover. Auf dem iPad und dem Handy, wo die Statistik
 * tatsächlich angesehen wird, gibt es kein Mouseover: das Diagramm
 * war dort ein stummes Bild.
 *
 * Der durchsichtige Treffbereich über jedem Balken war schon da; er
 * bekommt jetzt auch ein onclick. Das `<title>` bleibt für die Maus.
 */
function ablesezeile() {
  const zeile = h('p', { class: 'leise ablesung',
                         text: 'Tippe einen Balken an.' });
  return {
    zeile,
    zeigen: (text) => { zeile.textContent = text; },
  };
}


/** Antworten je Tag, gestapelt nach Urteil. */
function teilTaetigkeit(d) {
  const tage = d.taetigkeit;
  const hoechst = Math.max(...tage.map((t) => t.gesamt), 1);
  const breite = 100 / tage.length;

  const ablesen = ablesezeile();
  const balken = tage.map((t, i) => {
    const x = i * breite;
    let unten = 0;
    const stuecke = ['richtig', 'fast', 'falsch'].map((art) => {
      if (!t[art]) return null;
      const hoch = (t[art] / hoechst) * 100;
      const y = 100 - unten - hoch;
      unten += hoch;
      return svg('rect', { x: x + breite * 0.15, y,
                           width: breite * 0.7, height: hoch,
                           fill: FARBE[art] });
    }).filter(Boolean);
    // Auch leere Tage bekommen eine Fläche — sonst gäbe es nichts,
    // worauf der Hinweistext hängen könnte.
    const feld = svg('rect', { x, y: 0, width: breite, height: 100,
                               fill: 'transparent', class: 'ablesefeld' });
    const satz = t.gesamt
      ? `${datumKurz(t.tag)}: ${t.gesamt} `
        + `${t.gesamt === 1 ? 'Antwort' : 'Antworten'} · ${t.richtig} richtig`
        + (t.fast ? `, ${t.fast} fast` : '')
        + (t.falsch ? `, ${t.falsch} daneben` : '')
      : `${datumKurz(t.tag)}: nichts gelernt`;
    feld.append(svg('title', {}, satz));
    feld.addEventListener('click', () => ablesen.zeigen(satz));
    return [...stuecke, feld];
  }).flat();

  return h('div', { class: 'karte' },
    h('h2', { style: 'margin-top:0', text: 'Was du getan hast' }),
    h('p', { class: 'leise', style: 'margin:0 0 .6rem',
             text: `Antworten je Tag, letzte ${tage.length} Tage. `
                 + 'Grün richtig, gelb fast, rot daneben.' }),
    diagramm(balken),
    h('div', { class: 'diagramm-achse' },
      h('span', { text: datumKurz(tage[0].tag) }),
      h('span', { text: 'heute' })),
    ablesen.zeile);
}


function datumKurz(iso) {
  const [, m, t] = (iso || '').split('-');
  return m ? `${Number(t)}.${Number(m)}.` : iso;
}


/** Was in den nächsten Wochen fällig wird. */
function teilVorschau(d) {
  const reihe = d.vorschau;
  const hoechst = Math.max(...reihe.map((v) => v.n), 1);
  const breite = 100 / reihe.length;
  const summe = reihe.reduce((a, v) => a + v.n, 0);

  if (!summe) {
    return h('div', { class: 'karte' },
      h('h2', { style: 'margin-top:0', text: 'Was auf dich zukommt' }),
      h('p', { class: 'leise',
               text: 'Noch nichts terminiert — Termine entstehen, sobald du '
                   + 'ein Wort zum ersten Mal beantwortet hast.' }));
  }

  const ablesen = ablesezeile();
  const balken = reihe.map((v, i) => {
    // Der Server beschriftet die Vorschau mit »MM-TT« (tag[5:]) — als
    // Achsenmarke knapp genug, als Satz gelesen aber ein Rätsel
    // (»12-20: 0 Aufgaben«). Hier steht Platz zur Verfügung.
    const wann = v.tag ? datumKurz(v.tag) : v.beschriftung;
    const satz = v.n
      ? `${wann}: ${v.n} ${v.n === 1 ? 'Aufgabe' : 'Aufgaben'} fällig`
      : `${wann}: nichts fällig`;
    const stuecke = [];
    if (v.n) {
      const hoch = (v.n / hoechst) * 100;
      stuecke.push(svg('rect', {
        x: i * breite + breite * 0.15, y: 100 - hoch,
        width: breite * 0.7, height: hoch,
        // Überfälliges ist Rückstand, nicht Zukunft.
        fill: i === 0 ? 'var(--falsch)' : 'var(--akzent)' }));
    }
    // Auch der leere Tag bekommt eine Fläche — sonst lässt sich die
    // Lücke nicht abfragen, und gerade die will man verstehen.
    const feld = svg('rect', { x: i * breite, y: 0, width: breite, height: 100,
                               fill: 'transparent', class: 'ablesefeld' });
    feld.append(svg('title', {}, satz));
    feld.addEventListener('click', () => ablesen.zeigen(satz));
    stuecke.push(feld);
    return stuecke;
  }).flat();

  return h('div', { class: 'karte' },
    h('h2', { style: 'margin-top:0', text: 'Was auf dich zukommt' }),
    h('p', { class: 'leise', style: 'margin:0 0 .6rem',
             text: 'Wann die Wörter wieder dran sind. Der rote Balken ganz '
                 + 'links ist überfällig — der kommt heute mit.' }),
    diagramm(balken),
    h('div', { class: 'diagramm-achse' },
      h('span', { text: 'überfällig · heute' }),
      // `reihe.length - 2`: der erste Eintrag ist »überfällig«, der
      // zweite »heute«. Vorher stand hier dieselbe Rechnung ohne
      // diesen Satz, und bei einer kürzeren Reihe stand eine falsche
      // Zahl da.
      h('span', { text: `in ${Math.max(0, reihe.length - 2)} Tagen` })),
    ablesen.zeile);
}


/** Wo der Bestand steht.
 *
 * Das Band zeigt nur das ANGEFANGENE. Mit dem Vorrat zusammen wäre es
 * sinnlos: im echten Bestand stehen 10753 »noch nie dran« gegen 61
 * angefangene, und das Band war einfarbig. Gerade am Anfang ist aber
 * die kleine Zahl die interessante — sie ist der Fortschritt. Der
 * Vorrat steht als Satz daneben, wo er hingehört: als Zusammenhang,
 * nicht als Balken, der alles andere plattdrückt.
 */
function teilWortschatz(d) {
  const w = d.wortschatz;
  const angefangen = ['reif', 'lernen', 'verlernt'];
  const namen = { reif: 'sitzt', lernen: 'am Lernen', verlernt: 'verlernt' };
  const summe = angefangen.reduce((a, k) => a + (w[k] || 0), 0);
  const vorrat = w.neu || 0;

  if (!summe) {
    return h('div', { class: 'karte' },
      h('h2', { style: 'margin-top:0', text: 'Wo dein Wortschatz steht' }),
      h('p', { text: vorrat
        ? `${vorrat} Aufgaben warten, angefangen ist noch keine. Sobald du `
          + 'die ersten beantwortet hast, steht hier, wie sie sich verteilen.'
        : 'Noch nichts im Wortschatz.' }));
  }

  const band = h('div', { class: 'band' });
  for (const k of angefangen) {
    if (!w[k]) continue;
    band.append(h('i', {
      style: `width:${(w[k] / summe) * 100}%;background:${FARBE[k]}`,
      title: `${namen[k]}: ${w[k]}`,
    }));
  }

  return h('div', { class: 'karte' },
    h('h2', { style: 'margin-top:0', text: 'Wo dein Wortschatz steht' }),
    h('p', { class: 'leise', style: 'margin:0 0 .5rem',
             text: `${summe} Aufgaben hast du angefangen:` }),
    band,
    h('div', { class: 'bandlegende' },
      ...angefangen.filter((k) => w[k]).map((k) => h('span', {},
        h('i', { style: `background:${FARBE[k]}` }),
        `${namen[k]} ${w[k]}`))),
    h('p', { class: 'leise', style: 'margin:.6rem 0 0',
             text: vorrat
               ? `Dazu ${vorrat} Aufgaben, die noch nie dran waren — das ist `
                 + 'dein Vorrat, keine offene Rechnung. Gezählt in Aufgaben, '
                 + 'nicht in Wörtern: ein Verb bringt viele mit.'
               : 'Gezählt in Aufgaben, nicht in Wörtern — ein Verb bringt '
                 + 'viele mit.' }));
}


/** Wie lange bis zur Antwort, je Aufgabenart. */
function teilTempo(d) {
  if (!d.tempo.length) return null;
  const hoechst = Math.max(...d.tempo.map((t) => t.median_ms));
  const zeilen = d.tempo.map((t) => h('div', { class: 'tempozeile' },
    h('span', { text: TYPNAME[t.typ] || t.typ }),
    h('div', { class: 'tempobalken' },
      h('i', { style: `width:${(t.median_ms / hoechst) * 100}%` })),
    h('span', { class: 'leise',
                text: `${(t.median_ms / 1000).toFixed(1).replace('.', ',')} s`
                    + ` · ${t.anzahl}×` })));

  return h('div', { class: 'karte' },
    h('h2', { style: 'margin-top:0', text: 'Wie schnell du antwortest' }),
    h('p', { class: 'leise', style: 'margin:0 0 .6rem',
             text: 'Zeit bis zum ersten Tastendruck, Mittelwert der Mitte. '
                 + 'Nicht die Gesamtzeit — die misst vor allem, wie schnell '
                 + 'du tippst.' }),
    ...zeilen);
}


// ------------------------------------------------------------------ SVG

/** Der Rahmen. `preserveAspectRatio=none` streckt die Balken auf die
 *  volle Breite — bei einem Balkenbild ist das richtig, die Form der
 *  einzelnen Säule sagt ja nichts aus. */
function diagramm(kinder) {
  const bild = svg('svg', {
    viewBox: '0 0 100 100', preserveAspectRatio: 'none',
    class: 'diagramm', role: 'img',
  });
  for (const k of kinder) bild.append(k);
  return bild;
}
