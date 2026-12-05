/* Einstellungen: was die Sammlung abfragt, wie der Algorithmus terminiert,
 * und der Legastheniemodus. */

import { api } from './api.js';
import { datumText, h, leeren, meldung, zahl, tun } from './hilfen.js';
import { stammdaten } from './stammdaten.js';
import { zustand, merken, darstellungSetzen,
         farbstimmungSetzen } from './zustand.js';

/** Eine einzelne Karte neu zeichnen — nicht die ganze Seite.
 *
 * Die Seite hat vier Karten und in jeder einen Speichern-Knopf. Drei
 * von ihnen riefen danach `zeichnen(behaelter)` auf, und das leert den
 * Behälter vollständig: was in einer ANDEREN Karte eingetippt und noch
 * nicht gespeichert war, entstand aus dem gespeicherten Wert neu und
 * war damit weg. Ohne Nachfrage, ohne Meldung.
 *
 * Nachzustellen war es so: Tagesziel auf 30 ändern, NICHT speichern,
 * dann oben im Lehrwerk eine Lektionsnummer speichern — das Tagesziel
 * stand wieder auf 20.
 *
 * Ein Neuaufbau ist trotzdem nötig: die Karten zeigen abgeleitete
 * Angaben, die sich erst beim Speichern ergeben (die Begründung je
 * Formgruppe, die Zahl der neu angelegten Aufgaben). Also die eine
 * Karte austauschen und die anderen in Ruhe lassen.
 */
async function karteErneuern(behaelter, alt, bauen) {
  const neu = await bauen(behaelter);
  if (!neu || !alt.isConnected) return neu;
  // Eine aufklappbare Karte bleibt offen, wenn sie offen war — sonst
  // klappt das Speichern sie unter den Fingern zu.
  if (alt.tagName === 'DETAILS' && neu.tagName === 'DETAILS') neu.open = alt.open;
  alt.replaceWith(neu);
  return neu;
}


export async function zeichnen(behaelter) {
  const el = leeren(behaelter);
  el.append(h('h1', { text: 'Einstellungen' }));
  el.append(h('p', {},
    h('button', { onclick: () => { location.hash = '#/hilfe'; } },
      'Anleitung — Lernen und Chatprogramm anschließen')));

  const [sammlungen, leute, sprachen] = await Promise.all([
    api.sammlungen(zustand.benutzerId), api.benutzer(),
    stammdaten.sprachen(),
  ]);
  // Eine gemerkte Sammlung, die dieses Profil nicht mehr sehen darf,
  // wird hier verworfen und nicht unten in jeder Karte abgefangen.
  if (zustand.sammlungId
      && !sammlungen.some((s) => s.id === zustand.sammlungId)) {
    merken({ sammlungId: null, lektionId: null });
  }

  // Drei der Karten hängen an der Sammlung, der Rest am Profil. Sie
  // stehen in einem eigenen Behälter, damit ein Wechsel der Sammlung
  // nur sie neu baut: wer unten ein Tagesziel eingetippt und noch
  // nicht gespeichert hat, soll es nicht durch einen Blick in ein
  // anderes Lehrwerk verlieren.
  const gebunden = h('div');
  el.append(teilWahl(behaelter, sammlungen, leute, sprachen, gebunden));
  el.append(gebunden);
  await gebundeneKarten(behaelter, gebunden);

  el.append(await teilLernen(behaelter));
  el.append(await teilDarstellung(behaelter));
  el.append(await teilLegasthenie(behaelter));
  el.append(await teilAussen(behaelter));
  el.append(await teilZugaenge(behaelter));
  el.append(await teilOAuth(behaelter));
  el.append(h('details', { class: 'karte' },
    h('summary', { text: 'Tastatur' }),
    h('ul', {},
      h('li', {}, h('kbd', { text: '1' }), '–', h('kbd', { text: '4' }), ' bewerten'),
      h('li', {}, h('kbd', { text: 'Enter' }), ' prüfen, dann vorgeschlagene Bewertung'),
      h('li', {}, h('kbd', { text: 'l' }), ' lernen, ',
        h('kbd', { text: 'w' }), ' Wortschatz, ', h('kbd', { text: 'u' }), ' Übersicht')),
    // Der Weg zur Belegung gehört hierher und nicht nur in den Hinweis
    // unter dem Antwortfeld: dort steht er erst, wenn man schon mitten
    // in der Abfrage sitzt und sucht.
    h('p', { style: 'margin-bottom:0' },
      h('button', {
        onclick: () => { location.hash = '#/tastatur'; },
      }, 'Fremde Schrift: wo liegt welcher Buchstabe?'))));
}

/* ------------------------------------------- Zugang von außen */

/* Welche Mailadresse zu welchem Profil gehört.
 *
 * Von außen steht Cloudflare Access davor und schickt die geprüfte
 * Mailadresse mit. Kennt der Trainer sie nicht, legt er ein NEUES,
 * leeres Profil an — der eigene Lernstand bleibt dann unsichtbar, und
 * es sieht aus, als sei alles weg. Darum werden die Adressen hier
 * eingetragen, am besten bevor sich jemand zum ersten Mal anmeldet.
 */
async function teilAussen() {
  const kasten = h('details', { class: 'karte' },
    h('summary', { text: 'Zugang von außen (Mailadressen)' }));
  const inhalt = h('div', { style: 'margin-top:.7rem' });
  kasten.append(inhalt);

  inhalt.append(h('p', { class: 'leise',
    text: 'Wer von außen auf den Trainer kommt, meldet sich mit seiner '
        + 'Mailadresse an. Damit er dabei sein eigenes Profil bekommt und '
        + 'nicht ein neues, leeres, muss die Adresse hier stehen — '
        + 'am besten vor der ersten Anmeldung.' }));

  let profile = [];
  try { profile = await api.benutzer(); } catch { /* gleich unten */ }
  if (!profile.length) {
    inhalt.append(h('p', { class: 'leise', text: 'Keine Profile gefunden.' }));
    return kasten;
  }

  for (const p of profile) {
    // Die Adresse selbst gibt nur die Einzelabfrage heraus, und von
    // außen nur fürs eigene Profil. Geht sie nicht, bleibt das Feld
    // leer und der Zustand daneben sagt trotzdem, ob etwas gebunden ist.
    let bekannt = null;
    try { bekannt = (await api.benutzerLesen(p.id)).email; } catch { /* nichts */ }

    const feld = h('input', {
      type: 'email', placeholder: 'noch keine Adresse',
      value: bekannt || '', style: 'min-width:16rem',
    });
    const zustandText = h('span', { class: 'leise',
      text: p.hat_mail ? 'gebunden' : 'nicht gebunden' });

    const zeile = h('div', { class: 'zugriff-zeile' },
      h('b', { text: p.name }),
      feld,
      h('button', {
        onclick: async () => {
          try {
            const neu = await api.benutzerAendern(p.id, { email: feld.value });
            zustandText.textContent = neu.email ? 'gebunden' : 'nicht gebunden';
            meldung(neu.email
              ? `${p.name} meldet sich künftig als ${neu.email} an.`
              : `${p.name} hat jetzt keine Adresse mehr.`);
          } catch (fehler) {
            meldung(fehler.message, 'fehler');
          }
        },
      }, 'Übernehmen'),
      zustandText);
    inhalt.append(zeile);
  }

  inhalt.append(h('p', { class: 'leise', style: 'margin-top:.8rem',
    text: 'Die Adresse muss dieselbe sein, die auch in der Zugriffsregel '
        + 'steht — sonst kommt die Person gar nicht erst bis hierher. '
        + 'Leeres Feld und Übernehmen löst die Bindung wieder. Fremde '
        + 'Profile lassen sich nur im Heimnetz eintragen; von außen darf '
        + 'jede Person nur ihr eigenes ändern.' }));
  return kasten;
}

/* --------------------------------------------- Wer darf mitlernen */

const RECHTE = {
  lesen: 'mitlernen',
  schreiben: 'mitlernen und pflegen',
};

async function teilZugriff(behaelter) {
  const [z, leute] = await Promise.all([
    api.zugriff(zustand.sammlungId), api.benutzer(),
  ]);
  const kasten = h('div', { class: 'karte' });
  kasten.append(h('h2', { style: 'margin-top:0', text: 'Wer darf mitlernen' }));
  kasten.append(h('p', { class: 'leise' },
    'Der Lernstand hängt an der Person, nicht an der Sammlung: wer '
    + 'mitlernt, fängt mit seinem eigenen Fortschritt an. ',
    h('b', { text: 'Pflegen' }), ' heißt zusätzlich, Wörter ändern und '
    + 'freigeben zu dürfen.'));

  const neu = async () => karteErneuern(behaelter, kasten, teilZugriff);

  kasten.append(h('p', { style: 'margin:.6rem 0 .2rem' },
    h('b', { text: z.besitzer.name }),
    h('span', { class: 'marke', text: 'gehört ihr' })));

  for (const m of z.mitlernende) {
    kasten.append(h('div', { class: 'zugriffszeile' },
      h('span', {}, m.name,
        h('span', { class: 'marke', text: RECHTE[m.recht] || m.recht })),
      h('div', { class: 'durchsicht-knoepfe' },
        h('button', {
          onclick: () => tun(async () => {
              await api.zugriffSetzen(zustand.sammlungId, {
                benutzer_id: m.id,
                recht: m.recht === 'lesen' ? 'schreiben' : 'lesen',
              });
              meldung('Geändert.');
              neu();
          }),
        }, m.recht === 'lesen' ? 'auch pflegen lassen' : 'nur mitlernen'),
        h('button', {
          class: 'schlicht gefahr',
          onclick: () => tun(async () => {
              if (!confirm(`${m.name} den Zugriff entziehen?\n\n`
                         + 'Der Lernstand bleibt erhalten, falls du es dir '
                         + 'anders überlegst.')) return;
              await api.zugriffSetzen(zustand.sammlungId,
                                      { benutzer_id: m.id, recht: null });
              meldung('Zugriff entzogen.');
              neu();
          }),
        }, 'entziehen'),
        h('button', {
          class: 'schlicht',
          onclick: () => tun(async () => {
              if (!confirm(`Die Sammlung an ${m.name} übertragen?\n\n`
                         + `${m.name} wird Besitzerin. Du behältst `
                         + 'Schreibzugriff, kannst also weiter pflegen.')) return;
              await api.besitzUebertragen(zustand.sammlungId, {
                benutzer_id: m.id, bisherige_behaelt_zugriff: true });
              meldung('Übertragen.');
              neu();
          }),
        }, 'Besitz übertragen'))));
  }

  const schon = new Set([z.besitzer.id, ...z.mitlernende.map((m) => m.id)]);
  const offen = leute.filter((p) => !schon.has(p.id));
  if (offen.length) {
    const wahl = h('select', {}, offen.map(
      (p) => h('option', { value: p.id, text: p.name })));
    const recht = h('select', {},
      h('option', { value: 'lesen', text: 'mitlernen' }),
      h('option', { value: 'schreiben', text: 'mitlernen und pflegen' }));
    kasten.append(h('div', { class: 'zugriffszeile', style: 'margin-top:.8rem' },
      wahl, recht,
      h('button', {
        onclick: () => tun(async () => {
            await api.zugriffSetzen(zustand.sammlungId, {
              benutzer_id: Number(wahl.value), recht: recht.value });
            meldung('Freigegeben.');
            neu();
        }),
      }, 'Dazunehmen')));
  } else if (!z.mitlernende.length) {
    kasten.append(h('p', { class: 'leise',
      text: 'Es gibt noch kein weiteres Profil. Über den Profilknopf oben '
          + 'rechts lässt sich eines anlegen.' }));
  }
  return kasten;
}


/* -------------------------------------------- Wo stehe ich im Lehrwerk? */

/** Die Lektionsschranke: keine Zeitform, die das Buch noch nicht hatte.
 *
 * »Bei den Anfängerkapiteln, die ich mir gerade ansehe, habe ich noch
 * gar nicht alle Zeitformen gelernt.« — Gemessen waren rund 2900 von
 * 10751 griechischen Aufgaben Formen in Zeiten, die im Anfängerkapitel
 * nicht vorkommen, und alle lagen im Topf der Tagesdosis.
 *
 * Zwei Dinge auf einer Karte, weil eines ohne das andere nichts tut:
 * die Zuordnung (wann führt das Buch was ein — gilt für alle) und der
 * eigene Stand (wo bin ich — gilt nur für mich).
 */
async function teilLehrgang(behaelter) {
  const d = await api.lehrgang(zustand.sammlungId, zustand.benutzerId);
  const kasten = h('div', { class: 'karte' });
  kasten.append(h('h2', { style: 'margin-top:0',
                          text: 'Wo stehst du im Lehrwerk?' }));

  if (!d.vorschlag.length) {
    kasten.append(h('p', { class: 'leise',
      text: 'Diese Sprache kennt keine Formgruppen — hier gibt es nichts '
          + 'einzustellen.' }));
    return kasten;
  }

  // --- Der eigene Stand
  const stand = h('input', {
    type: 'number', min: '1', style: 'width:6rem',
    value: d.buchstand === null ? '' : String(d.buchstand),
    placeholder: 'alle',
  });
  kasten.append(
    h('label', { class: 'feldname', text: 'Ich bin bei Lektion' }), stand,
    h('p', { class: 'leise', style: 'margin:.2rem 0 .8rem',
      text: 'Leer heißt: keine Schranke, es kommt alles dran. Mit einer '
          + 'Zahl bleiben Zeitformen draußen, die das Buch erst später '
          + 'einführt — sie warten, der Lernstand bleibt.' }));

  // Eine Zuordnung ohne eigene Lektion tut nichts — und sagte es
  // bisher nicht. »Bei meinem Lernziel wird wieder der Aorist
  // abgefragt«: 21 Zeilen eingetragen, Feld leer, nichts passierte.
  // Für Lernziele mit Lektionsauswahl greift die Grenze inzwischen von
  // selbst; hier geht es um die allgemeine Abfrage.
  if (Object.keys(d.zuordnung).length && d.buchstand === null) {
    kasten.append(h('p', { class: 'hinweiskasten' },
      'Die Zuordnung steht, aber oben fehlt deine Lektion — in der '
      + 'allgemeinen Abfrage kommt deshalb weiterhin alles dran. '
      + 'Lernziele mit Lektionsauswahl halten sich auch ohne diese Zahl '
      + 'an ihre Lektionen.'));
  }

  if (d.ausgeblendet.length) {
    const summe = d.ausgeblendet.reduce((n, a) => n + a.aufgaben, 0);
    kasten.append(h('p', { class: 'hinweiskasten',
      text: `${summe} Aufgaben warten gerade: `
          + d.ausgeblendet.map((a) => `${a.formgruppe} ab ${a.ab_lektion}`)
              .join(', ') }));
  }

  // --- Die Zuordnung
  kasten.append(h('h3', { text: 'Ab welcher Lektion gilt was?' }));
  kasten.append(h('p', { class: 'leise', style: 'margin:.2rem 0 .6rem',
    text: 'Aus den Lektionsnamen vorgeschlagen. Der Vorschlag wird nicht '
        + 'von selbst angewandt — Namensraten darf keinen Stoff '
        + 'wegnehmen. Leer heißt: von Anfang an dabei.' }));

  const felder = new Map();
  for (const v of d.vorschlag) {
    const gesetzt = d.zuordnung[v.formgruppe];
    const feld = h('input', {
      type: 'number', min: '1', style: 'width:5rem',
      value: gesetzt !== undefined ? String(gesetzt) : '',
      // Der Vorschlag steht als Platzhalter da, nicht als Wert: so
      // sieht man, was geraten wäre, ohne dass es schon gilt.
      placeholder: v.ab_lektion === null ? '—' : String(v.ab_lektion),
    });
    felder.set(v.formgruppe, feld);
    kasten.append(h('div', { class: 'lehrgangszeile' },
      feld,
      h('span', {}, h('b', { text: v.name }),
        h('span', { class: 'leise', text: ` · ${wortartName(v.wortart)}` })),
      h('span', { class: 'leise' + (v.eindeutig ? '' : ' warnung'),
                  text: v.begruendung })));
  }

  kasten.append(h('div', { class: 'frage-werkzeuge', style: 'margin-top:.8rem' },
    h('button', {
      class: 'wichtig',
      onclick: async () => {
        const zuordnung = {};
        for (const [gruppe, feld] of felder) {
          if (feld.value.trim()) zuordnung[gruppe] = Number(feld.value);
        }
        try {
          await api.lehrgangSetzen(zustand.sammlungId, zuordnung);
          await api.buchstandSetzen(zustand.sammlungId, zustand.benutzerId,
                                    stand.value.trim()
                                      ? Number(stand.value) : null);
          meldung('Gespeichert.');
          karteErneuern(behaelter, kasten, teilLehrgang);
        } catch (fehler) { meldung(fehler.message, 'fehler'); }
      },
    }, 'Lehrwerk speichern'),
    h('button', {
      onclick: () => {
        // Den Vorschlag in die Felder schreiben — nicht speichern. Wer
        // ihn will, sieht ihn dann vollständig vor sich und drückt
        // selbst auf Speichern.
        for (const v of d.vorschlag) {
          const feld = felder.get(v.formgruppe);
          if (feld) feld.value = v.ab_lektion === null ? '' : String(v.ab_lektion);
        }
        meldung('Vorschlag eingetragen — noch nicht gespeichert.');
      },
    }, 'Vorschlag übernehmen')));
  return kasten;
}


/* --------------------------------------------- Welche Sammlung ist gemeint */

/** Die sammlungsgebundenen Karten — in ihren eigenen Behälter.
 *
 * Reihenfolge wie bisher: das Lehrwerk ZUERST. Es stand einmal hinter
 * »Was diese Sammlung abfragt«, und das sind sechsundzwanzig
 * Ankreuzfelder — die Karte begann bei Pixel 1942 einer 6600 Pixel
 * hohen Seite. »Jetzt muss ich fragen, wo ich eine Lektionsnummer
 * eintragen soll«: zu Recht. Das Alltägliche gehört nach oben.
 */
async function gebundeneKarten(behaelter, ziel) {
  const el = leeren(ziel);
  if (!zustand.sammlungId) {
    el.append(h('p', { class: 'leise',
      text: 'Noch keine Sammlung gewählt — oben eine aussuchen. Formgruppen, '
          + 'Aufgabentypen und der Stand im Lehrwerk gelten je Sammlung.' }));
    return;
  }
  const lehrgangskarte = await teilLehrgang(behaelter);
  el.append(lehrgangskarte);
  el.append(await teilSammlung(behaelter));
  el.append(await teilZugriff(behaelter));
  // #/einstellungen/lehrgang springt gleich hierher — der Weg von der
  // Sammlungskarte soll nicht durchs Scrollen führen. Mit dem Element
  // in der Hand, nicht über getElementById: die Karte entsteht hier,
  // eine Suche danach wäre ein Umweg über das Dokument und bräuchte
  // eine Kennung, die sonst niemand nutzt.
  if ((location.hash || '').endsWith('/lehrgang')) {
    requestAnimationFrame(
      () => lehrgangskarte.scrollIntoView({ block: 'start' }));
  }
}

/** Der Wähler — und vor allem: die Antwort auf »worin stecke ich?«
 *
 * »Die Wahl, in welchem Lehrwerk man sich gerade befindet, ist super
 * uneindeutig; ich kam aus dem Griechischen und war auf einmal im
 * Spanisch für Kathi.« Drei Dinge trafen zusammen:
 *
 *  - Die Sammlung wird im Browser GEMERKT. Gesetzt hat sie der letzte
 *    Knopf, den man irgendwo gedrückt hat — das kann vorgestern
 *    gewesen sein.
 *  - Die Karten darunter sagten »diese Sammlung«. Ein hinweisendes
 *    Fürwort ohne Bezug: auf der Seite stand nirgends, welche.
 *  - Von hier aus ließ sie sich nicht wechseln. Der Weg führte zurück
 *    über die Übersicht, und wer schon zu lesen glaubt, was er sucht,
 *    geht ihn nicht.
 *
 * Deshalb nennt die Karte den Namen, wem die Sammlung gehört und in
 * welcher Sprache sie ist, zeigt ihre Farbe (dieselbe wie die Kante
 * der Kopfzeile) und lässt wechseln, ohne die Seite zu verlassen.
 */
function teilWahl(behaelter, sammlungen, leute, sprachen, gebunden) {
  const kasten = h('div', { class: 'karte' });
  kasten.append(h('h2', { style: 'margin-top:0',
                          text: 'Welche Sammlung wird hier eingestellt?' }));

  if (!sammlungen.length) {
    kasten.append(h('p', { class: 'leise',
      text: 'Noch keine Sammlung vorhanden.' }));
    kasten.append(h('p', { style: 'margin-bottom:0' },
      h('button', { class: 'wichtig',
        onclick: () => { location.hash = '#/uebersicht'; } },
        'Sammlung anlegen')));
    return kasten;
  }

  const name = (id) => (leute.find((p) => p.id === id) || {}).name || 'jemandem';
  const beschriften = (s) => (s.eigen
    ? s.name
    : `${s.name} — gehört ${name(s.besitzer_id)}`);

  const eigene = sammlungen.filter((s) => s.eigen);
  const fremde = sammlungen.filter((s) => !s.eigen);
  // Erst wenn es beides gibt, sagt eine Gruppenüberschrift etwas. Bei
  // nur eigenen Sammlungen wäre »Meine« eine Zeile, die nichts trennt.
  const auswahl = (fremde.length && eigene.length)
    ? [h('optgroup', { label: 'Meine Sammlungen' },
        eigene.map((s) => h('option', { value: String(s.id), text: s.name }))),
       h('optgroup', { label: 'Mir freigegeben' },
        fremde.map((s) => h('option', { value: String(s.id),
                                        text: beschriften(s) })))]
    : sammlungen.map((s) => h('option', { value: String(s.id),
                                          text: beschriften(s) }));

  const wahl = h('select', { id: 'sammlungswahl' },
    // Ohne gewählte Sammlung braucht es einen Eintrag, der nichts
    // behauptet. Steht nur dann da: sonst wäre er ein Weg, die
    // Einstellungen unter sich wegzuziehen.
    !zustand.sammlungId
      && h('option', { value: '', text: '— bitte wählen —' }),
    auswahl);
  if (zustand.sammlungId) wahl.value = String(zustand.sammlungId);

  const punkt = h('span', { class: 'sammlungspunkt' });
  const zeile = h('p', { class: 'leise', style: 'margin-bottom:0' });

  const beschreiben = () => {
    const s = sammlungen.find((x) => x.id === zustand.sammlungId);
    punkt.style.background = (s && s.farbe_wirksam) || 'transparent';
    punkt.hidden = !s;
    leeren(zeile);
    if (!s) return;
    // Die Sprachen kommen mitgeladen und nicht über
    // `stammdaten.sprache()`: das ist asynchron, und eine Zeile, die
    // sich beim Umschalten erst einen Wimpernschlag später füllt,
    // flackert.
    const sprache = (sprachen.find((x) => x.code === s.sprache)
                     || { name: s.sprache }).name;
    zeile.append(
      s.eigen ? 'Deine Sammlung' : `Gehört ${name(s.besitzer_id)}`,
      ` · ${sprache} · `,
      // zahl() setzt eine Dezimalstelle — »0,0 Wörter« ist keine Zahl,
      // die jemand so sagt. Wörter sind ganze.
      `${(s.lexeme || 0).toLocaleString('de-DE')} Wörter`,
      // Die eigene Sammlung, die man für jemand anderen pflegt, war
      // genau die Verwechslung. Also hier benennen, nicht erst in der
      // Zugriffskarte weiter unten.
      s.eigen && s.freigegeben_an ? ` · freigegeben an ${s.freigegeben_an}` : '');
  };
  beschreiben();

  wahl.addEventListener('change', async () => {
    const id = wahl.value ? Number(wahl.value) : null;
    // Die Lektion gehört zur alten Sammlung — in der neuen gibt es
    // ihre Kennung nicht.
    merken({ sammlungId: id, lektionId: null });
    // »— bitte wählen —« ist eine Frage, keine Antwort. Sobald eine
    // Sammlung steht, verschwindet er: sonst bliebe ein Eintrag
    // stehen, der die Einstellungen darunter wieder wegzieht.
    if (id) {
      const leer = [...wahl.options].find((o) => o.value === '');
      if (leer) leer.remove();
    }
    beschreiben();
    // Die Kopfzeile zeigt Namen und Farbe der Sammlung. Sie lebt in
    // app.js, und app.js lädt diese Ansicht — ein Import zurück wäre
    // ein Kreis. Ein Ereignis am Dokument ist der kurze Weg.
    document.dispatchEvent(new CustomEvent('sammlung-gewechselt'));
    await gebundeneKarten(behaelter, gebunden);
  });

  kasten.append(h('p', { style: 'display:flex;align-items:center;gap:.5rem' },
    punkt, wahl));
  kasten.append(zeile);
  return kasten;
}


/* ------------------------------------------------- Sammlung: was abfragen */

async function teilSammlung(behaelter) {
  const [einstellungen, typen] = await Promise.all([
    api.sammlungEinstellungen(zustand.sammlungId),
    stammdaten.aufgabentypen(),
  ]);
  const gruppen = await api.formgruppen(einstellungen.sprache);
  const gewaehlteGruppen = new Set(einstellungen.formgruppen);
  const gewaehlteTypen = new Set(einstellungen.typen);

  const kasten = h('div', { class: 'karte' });
  // »Diese Sammlung« ist ein hinweisendes Fürwort ohne Bezug, wenn
  // auf der Seite nicht steht, welche gemeint ist. Der Name steht
  // zwar jetzt im Wähler darüber — aber eine Überschrift, die man
  // beim Scrollen alleine liest, soll für sich verständlich sein.
  kasten.append(h('h2', { style: 'margin-top:0',
    text: `Was »${einstellungen.name || 'diese Sammlung'}« abfragt` }));
  kasten.append(h('p', { class: 'leise',
    text: 'Abgewählte Formgruppen werden abgeschaltet, nicht gelöscht — wer das '
        + 'Plus-que-parfait später wieder zuschaltet, findet seinen Lernstand vor.' }));

  // Aufgabentypen
  kasten.append(h('h3', { text: 'Aufgabentypen' }));
  for (const [kennung, t] of Object.entries(typen.typen)) {
    const haken = h('input', {
      type: 'checkbox', checked: gewaehlteTypen.has(kennung),
      onchange: (e) => {
        if (e.target.checked) gewaehlteTypen.add(kennung);
        else gewaehlteTypen.delete(kennung);
      },
    });
    kasten.append(h('label', { class: 'schalter' }, haken,
      h('span', { class: 'schalter-text' },
        h('b', { text: t.name }), h('span', { text: t.beschreibung }),
        // Ein Beispiel sagt mehr als die Beschreibung. Wer "Form
        // bestimmen" liest, weiß noch nicht, was ihn erwartet.
        t.beispiel
          ? h('span', { class: 'beispielzeile', text: t.beispiel })
          : null)));
  }

  // Formgruppen nach Wortart
  kasten.append(h('h3', { text: 'Formgruppen' }));
  for (const [wortart, liste] of Object.entries(gruppen.wortarten)) {
    if (!liste.length) continue;
    const reihe = h('div', { class: 'gruppenwahl' });
    // Was diese Gruppe ist, in einer Zeile — als Mouseover UND unten zum
    // Aufklappen, denn auf dem Telefon gibt es kein Mouseover.
    const erklaert = (g) => [g.name,
                             g.erklaerung ? `— ${g.erklaerung}` : null,
                             g.beispiel ? `(${g.beispiel})` : null,
                             `· ${g.zellen} ${g.zellen === 1 ? 'Form' : 'Formen'}`]
      .filter(Boolean).join(' ');
    for (const g of liste) {
      const knopf = h('button', {
        class: gewaehlteGruppen.has(g.kennung) ? 'aktiv' : null,
        title: erklaert(g),
        onclick: () => {
          if (gewaehlteGruppen.has(g.kennung)) gewaehlteGruppen.delete(g.kennung);
          else gewaehlteGruppen.add(g.kennung);
          knopf.className = gewaehlteGruppen.has(g.kennung) ? 'aktiv' : '';
        },
      }, g.kurz);
      reihe.append(knopf);
    }
    kasten.append(h('div', { style: 'margin-bottom:.8rem' },
      h('p', { class: 'leise', style: 'margin:.4rem 0 .3rem',
               text: wortartName(wortart) }), reihe,
      h('details', { class: 'gruppenhilfe' },
        h('summary', { text: 'Was ist das jeweils?' }),
        h('dl', {}, liste.map((g) => [
          h('dt', {}, g.kurz,
            h('span', { class: 'leise',
                        text: ` · ${g.zellen} ${g.zellen === 1 ? 'Form' : 'Formen'}` })),
          h('dd', {},
            h('span', { text: g.name }),
            g.erklaerung
              ? h('span', { class: 'leise', text: ` — ${g.erklaerung}` })
              : null,
            g.beispiel
              ? h('span', { class: 'beispielzeile', text: g.beispiel })
              : null),
        ])))));
  }

  const ungeprueft = h('input', {
    type: 'checkbox', checked: einstellungen.ungeprueft_abfragen,
  });
  kasten.append(h('label', { class: 'schalter' }, ungeprueft,
    h('span', { class: 'schalter-text' },
      h('b', { text: 'Ungeprüfte Formen mitabfragen' }),
      h('span', { text: 'Normalerweise werden von der KI oder einem Muster erzeugte '
                      + 'Formen erst nach Bestätigung abgefragt. Eine erfundene Form, '
                      + 'die unbemerkt gepaukt wird, ist schlimmer als eine fehlende.' }))));

  kasten.append(h('button', {
    class: 'wichtig', style: 'margin-top:.8rem',
    onclick: async () => {
      try {
        const ergebnis = await api.sammlungEinstellungenSetzen(zustand.sammlungId, {
          formgruppen: [...gewaehlteGruppen],
          typen: [...gewaehlteTypen],
          ungeprueft_abfragen: ungeprueft.checked,
        });
        const b = ergebnis.aufgaben;
        meldung(`Gespeichert — ${b.angelegt} neu, ${b.reaktiviert} wieder dabei, `
              + `${b.abgeschaltet} abgeschaltet.`, 4000);
        karteErneuern(behaelter, kasten, teilSammlung);
      } catch (fehler) { meldung(fehler.message); }
    },
  }, 'Speichern und Aufgaben neu rechnen'));
  return kasten;
}

function wortartName(w) {
  return { verb: 'Verben', substantiv: 'Substantive', adjektiv: 'Adjektive' }[w] || w;
}

/* ----------------------------------------------------------- Darstellung */

/** Die Farbstimmung — für alle, nicht nur im Legastheniemodus.
 *
 * »Wir brauchen dringend einen Pink-Modus.«
 *
 * Eine eigene Karte und nicht ein Posten im Legastheniemodus, obwohl
 * der auch einen Hintergrund kennt: eine Farbe, die man mag, ist
 * keine Hilfsmaßnahme. Wer Rosa will, soll nicht den Legastheniemodus
 * einschalten müssen — und wer ihn braucht, soll seine Farbe nicht
 * verlieren, wenn er ihn ausschaltet.
 *
 * Die Wahl sticht die Ableitung des Modus, dieselbe Regel wie bei
 * Retention und Tagesdosis. Wer nichts wählt, behält »wie das Gerät«.
 */
async function teilDarstellung(behaelter) {
  let e;
  try {
    e = await api.benutzerEinstellungen(zustand.benutzerId);
  } catch { return h('div', {}); }

  const kasten = h('div', { class: 'karte' });
  kasten.append(h('h2', { style: 'margin-top:0', text: 'Darstellung' }));

  const wahl = h('select', {});
  for (const [wert, text] of [
    ['vorgabe', 'Wie das Gerät — hell oder dunkel'],
    ['creme', 'Creme — warm und gedämpft'],
    ['hell', 'Hell — höchster Kontrast'],
    ['dunkel', 'Dunkel'],
    ['rosa', 'Rosa'],
  ]) wahl.append(h('option', { value: wert, text }));
  wahl.value = e.farbstimmung || 'vorgabe';

  // Sofort sichtbar, noch vor dem Speichern: eine Farbe sucht man
  // sich aus, indem man sie ansieht, nicht indem man sie sich
  // vorstellt. Gespeichert wird trotzdem erst auf Knopfdruck — sonst
  // bliebe ein Durchprobieren als letzte Wahl stehen.
  wahl.addEventListener('change', () => farbstimmungSetzen(wahl.value));

  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Farben' }), h('span', {}), wahl, h('span', {})));
  kasten.append(h('p', { class: 'leise',
    text: 'Gilt für dich, nicht für die anderen Profile. Der '
        + 'Legastheniemodus schlägt einen ruhigen Grund vor — eine '
        + 'Wahl hier gilt dann trotzdem.' }));

  kasten.append(h('div', { class: 'frage-werkzeuge', style: 'margin-top:.6rem' },
    h('button', {
      class: 'wichtig',
      onclick: async () => {
        try {
          await api.benutzerAendern(zustand.benutzerId,
                                    { farbstimmung: wahl.value });
          meldung('Gespeichert.');
        } catch (fehler) { meldung(fehler.message, 'fehler'); }
      },
    }, 'Farben speichern'),
    h('button', {
      onclick: () => {
        wahl.value = e.farbstimmung || 'vorgabe';
        farbstimmungSetzen(wahl.value);
      },
    }, 'Verwerfen')));
  return kasten;
}


/* --------------------------------------------------------- Lernverhalten */

async function teilLernen(behaelter) {
  const e = await api.benutzerEinstellungen(zustand.benutzerId);
  const kasten = h('div', { class: 'karte' });
  kasten.append(h('h2', { style: 'margin-top:0', text: 'Lernverhalten' }));

  const retention = h('input', {
    type: 'range', min: '0.80', max: '0.97', step: '0.01',
    value: String(e.wunschretention),
  });
  const retentionWert = h('output', { text: Math.round(e.wunschretention * 100) + ' %' });
  retention.addEventListener('input', () => {
    retentionWert.textContent = Math.round(Number(retention.value) * 100) + ' %';
  });

  const neu = h('input', { type: 'number', min: '0', max: '200', value: String(e.neu_je_sitzung) });
  const dosis = h('input', { type: 'number', min: '0', max: '2000',
                             value: String(e.fragen_je_tag ?? 80) });
  const ziel = h('input', { type: 'number', min: '1', max: '2000',
                            value: String(e.tagesziel) });

  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Wie sicher soll etwas sitzen, wenn es wieder dran ist?' }),
    retentionWert, retention, h('span', {})));
  kasten.append(h('p', { class: 'leise',
    text: 'Höher heißt häufiger wiederholen und weniger vergessen, aber mehr '
        + 'Aufwand. 90 % ist der übliche Mittelweg; darunter wird es schnell lückig.' }));

  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Neue Wörter je Tag' }), h('span', {}), neu, h('span', {})));
  kasten.append(h('p', { class: 'leise',
    text: 'Gezählt werden Wörter, nicht Fragen: ein Verb ist ein Wort, auch '
        + 'wenn vierzig Formen daran hängen.' }));

  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Fragen je Tag höchstens' }), h('span', {}), dosis,
    h('span', {})));
  kasten.append(h('p', { class: 'leise',
    text: 'Die Obergrenze für einen Tag, damit das Pensum schaffbar bleibt — '
        + 'auch nach einer Pause. Die Hälfte davon ist für Neues reserviert, '
        + 'damit es trotz Rückstand vorangeht. Weitermachen darfst du immer. '
        + '0 heißt: keine Grenze.' }));

  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Tagesziel für die Strähne' }), h('span', {}), ziel,
    h('span', {})));
  kasten.append(h('p', { class: 'leise',
    text: 'Ab so vielen Antworten gilt ein Tag als gelernt — das ist der '
        + 'Ring oben und die Zahl daneben. Nicht zu verwechseln mit der '
        + 'Grenze darüber: die sagt, wie viel der Trainer höchstens '
        + 'vorlegt, das hier, was du dir vornimmst. Mehr als die Grenze '
        + 'kann es nicht sein. War an einem Tag weniger fällig, zählt er '
        + 'trotzdem, sobald nichts mehr da ist.' }));

  const umschrift = h('input', {
    type: 'checkbox', checked: e.tastatur_umschrift !== false,
  });
  kasten.append(h('label', { class: 'schalter' }, umschrift,
    h('span', { class: 'schalter-text' },
      h('b', { text: 'Griechisch tippen ohne Umschalten' }),
      h('span', { class: 'leise' },
        'Tippst du »grafo«, steht im Feld »γραφο« — dieselbe Tastenbelegung, '
        + 'die auch das griechische Systemlayout hat, nur macht sie der '
        + 'Trainer selbst. Betonung wie dort: erst Ö, dann der Vokal. '
        + 'Wer sein Layout wirklich umschaltet, merkt davon nichts.'))));

  const einstreuen = h('input', {
    type: 'checkbox', checked: Boolean(e.neues_einstreuen),
  });
  kasten.append(h('label', { class: 'schalter' }, einstreuen,
    h('span', { class: 'schalter-text' },
      h('b', { text: 'Neues durchgehend untermischen' }),
      h('span', { text: 'Normalerweise kommt erst alles Fällige dran und '
                      + 'danach Neues. Das ist für das Behalten das Beste, '
                      + 'macht eine lange Sitzung aber einseitig: man sieht '
                      + 'stundenlang dieselben Wörter.' }),
      h('span', { class: 'beispielzeile',
                  text: 'Eingeschaltet ist jede dritte Frage etwas Neues — '
                      + 'dafür rücken echte Wiederholungen etwas nach hinten.' }))));

  // »Jede Aufgabe kostet auf dem Touchgerät einen zweiten Tipp.« Der
  // zweite ist »Weiter« — und nach einer sauber richtigen Antwort steht
  // in der Rückmeldung nichts, was man noch lesen müsste.
  //
  // NUR dort. Bei »fast richtig« soll man die Schreibung sehen, bei
  // »nicht richtig« die Lösung, und wer einen Tipp genommen oder das
  // Wort nachgesehen hat, soll die gedeckelte Wertung sehen. Deshalb
  // ist das hier keine Einstellung »Rückmeldung überspringen«.
  const springen = h('input', {
    type: 'checkbox', checked: Boolean(e.weiterspringen),
  });
  kasten.append(h('label', { class: 'schalter' }, springen,
    h('span', { class: 'schalter-text' },
      h('b', { text: 'Nach »richtig« von selbst weiterspringen' }),
      h('span', { text: 'Spart den zweiten Tipp je Aufgabe. Gilt nur bei '
                      + 'einer sauber richtigen Antwort — ohne Tipp und ohne '
                      + 'nachgesehenes Wort. Bei »fast richtig« und bei '
                      + 'Fehlern bleibt die Rückmeldung stehen, bis du '
                      + 'weitergehst.' }),
      h('span', { class: 'beispielzeile',
                  text: 'Während es läuft, steht in der Wertung »Hierbleiben« '
                      + '— ein Tipp darauf hält an.' }))));

  // Wie eine Form benannt wird. "Genitiv Singular" ist richtig und für
  // viele eine Mauer; wer daran scheitert, scheitert nicht an der Vokabel.
  const stil = h('select', {},
    h('option', { value: 'fach', text: 'Genitiv Singular' }),
    h('option', { value: 'beides', text: 'Genitiv Singular (wessen?, Einzahl)' }),
    h('option', { value: 'einfach', text: 'wessen?, Einzahl' }));
  stil.value = e.beschriftung || 'fach';
  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Wie sollen die Formen benannt werden?' }),
    h('span', {}), stil, h('span', {})));
  kasten.append(h('p', { class: 'leise',
    text: 'Die Namen der Zeiten bleiben immer stehen — Αόριστος heißt im '
        + 'Lehrbuch so. Erklärt wird nur, welche Zelle darin gemeint ist.' }));

  // Im Legastheniemodus sind diese Werte ABGELEITET (0,95 statt 0,9 und
  // 8 statt 20). Würde man sie unverändert zurückschreiben, wären sie
  // fortan ausdrücklich gesetzt — und die Ableitung bliebe für immer
  // eingefroren, auch nach Abschalten des Modus. Darum wird nur gesendet,
  // was wirklich bewegt wurde.
  const ausgangswerte = { retention: e.wunschretention, neu: e.neu_je_sitzung,
                          dosis: e.fragen_je_tag, ziel: e.tagesziel,
                          stil: e.beschriftung || 'fach',
                          einstreuen: Boolean(e.neues_einstreuen),
                          springen: Boolean(e.weiterspringen),
                          umschrift: e.tastatur_umschrift !== false };
  if (e.legasthenie?.aktiv) {
    kasten.append(h('p', { class: 'leise',
      text: 'Diese Werte leitet der Legastheniemodus gerade ab. Wer sie hier '
          + 'bewegt, setzt sie fest — danach wirkt die Ableitung nicht mehr.' }));
  }

  kasten.append(h('button', {
    class: 'wichtig', style: 'margin-top:.6rem',
    onclick: async () => {
      const aenderungen = {};
      if (Number(retention.value) !== ausgangswerte.retention) {
        aenderungen.wunschretention = Number(retention.value);
      }
      if (Number(neu.value) !== ausgangswerte.neu) {
        aenderungen.neu_je_sitzung = Number(neu.value);
      }
      if (Number(dosis.value) !== ausgangswerte.dosis) {
        aenderungen.fragen_je_tag = Number(dosis.value);
      }
      if (Number(ziel.value) !== ausgangswerte.ziel) {
        aenderungen.tagesziel = Number(ziel.value);
      }
      if (umschrift.checked !== ausgangswerte.umschrift) {
        aenderungen.tastatur_umschrift = umschrift.checked;
      }
      if (stil.value !== ausgangswerte.stil) {
        aenderungen.beschriftung = stil.value;
      }
      if (einstreuen.checked !== ausgangswerte.einstreuen) {
        aenderungen.neues_einstreuen = einstreuen.checked;
      }
      if (springen.checked !== ausgangswerte.springen) {
        aenderungen.weiterspringen = springen.checked;
      }
      if (!Object.keys(aenderungen).length) {
        meldung('Nichts geändert.');
        return;
      }
      try {
        await api.benutzerAendern(zustand.benutzerId, aenderungen);
        meldung('Gespeichert.');
      } catch (fehler) { meldung(fehler.message); }
    },
  }, 'Lernverhalten speichern'));
  return kasten;
}

/* ------------------------------------------------------- Zugangsmerkmale */

async function teilZugaenge(behaelter) {
  const kasten = h('details', { class: 'karte' },
    h('summary', {}, h('strong', { text: 'Zugang für Claude (MCP)' })));
  let liste = [];
  try {
    liste = await api.mcpToken(zustand.benutzerId);
  } catch (fehler) {
    kasten.append(h('p', { class: 'leise', text: fehler.message }));
    return kasten;
  }

  kasten.append(h('p', { class: 'leise',
    text: 'Damit kann Claude Vokabeln für dich eintragen — mit vollständigen '
        + 'Paradigmen, was von Hand niemand tippt. Jedes Merkmal gehört zu '
        + 'DEINEM Profil: alles, was darüber geschieht, geschieht in deinem '
        + 'Namen und nur auf deinem Bestand. Je Gerät eines anlegen, dann '
        + 'lässt sich einzeln zurücknehmen, was abhandenkommt.' }));

  if (liste.length) {
    const tafel = h('div', { class: 'liste' });
    for (const t of liste) {
      tafel.append(h('div', { class: 'eintrag' },
        h('span', { class: 'lemma', text: t.name }),
        h('span', { class: 'bedeutung',
                    text: `${t.anfang}… · ${t.zuletzt_benutzt
                      ? 'zuletzt ' + datumText(t.zuletzt_benutzt.slice(0, 10))
                      : 'noch nie benutzt'}` }),
        t.aktiv
          ? h('button', {
              class: 'schlicht gefahr',
              onclick: () => tun(async () => {
                  if (!confirm(`Zugang „${t.name}" zurücknehmen? Claude kann `
                             + 'damit sofort nichts mehr eintragen.')) return;
                  await api.mcpTokenZuruecknehmen(t.id);
                  karteErneuern(behaelter, kasten, teilZugaenge);
              }),
            }, 'Zurücknehmen')
          : h('span', { class: 'marke warnung', text: 'zurückgenommen' })));
    }
    kasten.append(tafel);
  }

  // Vorbelegt, damit der Knopf nicht ins Leere läuft. Vorher blieb bei
  // leerem Feld nur eine Kurzmeldung, die nach zwei Sekunden verschwand —
  // es sah aus, als täte der Knopf nichts.
  const vorschlag = `Claude, ${new Date().toLocaleDateString('de-DE',
    { day: 'numeric', month: 'long' })}`;
  const name = h('input', {
    type: 'text', value: vorschlag,
    placeholder: 'z.B. Claude-App auf dem iPad',
    oninput: () => { hinweis.hidden = true; name.classList.remove('falsch'); },
  });
  const hinweis = h('p', {
    class: 'leise', hidden: true, style: 'margin:0;color:var(--falsch)',
    text: 'Gib dem Zugang einen Namen — dann weißt du später, welches '
        + 'Gerät du zurücknimmst.',
  });
  const knopf = h('button', {
    class: 'wichtig',
    onclick: async () => {
      if (!name.value.trim()) {
        hinweis.hidden = false;
        name.classList.add('falsch');
        name.focus();
        return;
      }
      knopf.disabled = true;
      knopf.textContent = 'Wird angelegt …';
      try {
        const neu = await api.mcpTokenAnlegen(zustand.benutzerId,
                                              { name: name.value.trim() });
        zeigeToken(kasten, neu);
        name.value = '';
      } catch (fehler) {
        hinweis.hidden = false;
        hinweis.textContent = fehler.message;
      } finally {
        knopf.disabled = false;
        knopf.textContent = 'Zugang anlegen';
      }
    },
  }, 'Zugang anlegen');

  kasten.append(h('div', { style: 'display:grid;gap:.5rem;margin-top:.8rem' },
    h('label', { class: 'leise', for: 'zugangsname',
                 text: 'Wofür ist der Zugang?' }),
    name, hinweis, knopf));
  return kasten;
}

/* ----------------------------------------------- Konnektoren mit OAuth */

/** Für Programme, die keine eigene Kopfzeile mitschicken können.
 *
 * ChatGPT ist so eines: sein Dialog »Benutzerdefinierten MCP-Server
 * hinzufügen« kennt unter Authentifizierung nur OAuth, keine
 * Authentifizierung oder beides — kein Feld für einen Schlüssel. Ohne
 * OAuth bliebe nur, das Zugangsmerkmal in die Adresse zu schreiben,
 * und Adressen landen in Protokollen.
 *
 * Für Claude braucht man das NICHT. Dort geht die Kopfzeile, und der
 * Weg oben ist der einfachere. Darum steht dieser Abschnitt
 * zugeklappt darunter und nicht an seiner Stelle.
 */
async function teilOAuth(behaelter) {
  const kasten = h('details', { class: 'karte' },
    h('summary', {}, h('strong', { text: 'Zugang für ChatGPT (OAuth)' })));
  let d;
  try {
    d = await api.oauthClients();
  } catch (fehler) {
    kasten.append(h('p', { class: 'leise', text: fehler.message }));
    return kasten;
  }

  kasten.append(h('p', { class: 'leise',
    text: 'Nur für Programme, die keinen eigenen Schlüssel mitschicken '
        + 'können — ChatGPT ist so eines. Für Claude ist der Weg oben der '
        + 'einfachere; hier brauchst du nichts einzutragen.' }));

  if (!d.eingerichtet) {
    kasten.append(h('p', { class: 'hinweiskasten',
      text: 'Dafür müssen die beiden Außenadressen hinterlegt sein '
          + '(VOKABEL_WEB_URL und VOKABEL_MCP_URL). Solange sie fehlen, '
          + 'bietet der Trainer kein OAuth an — lieber gar keines als '
          + 'eines ohne Anmeldung davor.' }));
    return kasten;
  }

  if (d.clients.length) {
    const tafel = h('div', { class: 'liste' });
    for (const c of d.clients) {
      tafel.append(h('div', { class: 'eintrag' },
        h('span', { class: 'lemma', text: c.name }),
        h('span', { class: 'bedeutung', text: c.client_id }),
        h('button', {
          class: 'schlicht gefahr',
          onclick: () => tun(async () => {
            if (!confirm(`Konnektor „${c.name}" zurücknehmen? Neue `
                       + 'Anmeldungen sind dann nicht mehr möglich. Bereits '
                       + 'ausgegebene Zugänge nimmst du oben einzeln '
                       + 'zurück.')) return;
            await api.oauthClientZuruecknehmen(c.client_id);
            karteErneuern(behaelter, kasten, teilOAuth);
          }),
        }, 'Zurücknehmen')));
    }
    kasten.append(tafel);
  }

  const name = h('input', { type: 'text', value: 'ChatGPT' });
  // Kein Beispiel mit Adresse: das Repo ist öffentlich, und die Regel
  // »keine festen Adressen im Quelltext« gilt auch für fremde. Die
  // richtige steht ohnehin im Dialog des Konnektors zum Kopieren.
  const rueck = h('input', { type: 'text',
    placeholder: 'aus dem Dialog kopieren' });
  const knopf = h('button', { class: 'wichtig' }, 'Konnektor anlegen');
  knopf.addEventListener('click', () => tun(async () => {
    const neu = await api.oauthClientAnlegen({
      name: name.value.trim(), rueckadresse: rueck.value.trim() });
    // Das Feld NICHT leeren und die Liste nicht neu zeichnen: beides
    // sah aus, als wäre nichts gespeichert worden. »Ich glaube, die
    // Callback-URL wird nicht gespeichert« — sie wurde, zweimal
    // sogar. Was fehlte, war die Bestätigung.
    zeigeClient(kasten, neu);
    knopf.disabled = true;
    knopf.textContent = 'Angelegt';
  }));

  kasten.append(h('div', { style: 'display:grid;gap:.5rem;margin-top:.8rem' },
    h('label', { class: 'leise', text: 'Name des Konnektors' }), name,
    h('label', { class: 'leise',
      text: 'Callback-URL — steht im Dialog des Konnektors und muss '
          + 'zeichengenau stimmen' }), rueck,
    knopf));
  return kasten;
}


function zeigeClient(kasten, neu) {
  const feld = (wert) => h('input', {
    type: 'text', value: wert, readonly: true,
    onclick: (e) => e.target.select(),
    style: 'font-family:ui-monospace,monospace;font-size:.9em;width:100%',
  });
  kasten.append(h('div', { class: 'rueckmeldung fast', style: 'margin-top:.8rem' },
    h('div', { class: 'rueckmeldung-kopf' },
      h('span', { text: '!' }), h('span', { text: 'Schlüssel nur jetzt sichtbar' })),
    h('p', {}, 'Angelegt: ', h('b', { text: neu.name }),
      ' → ', h('code', { text: neu.rueckadresse })),
    h('p', { text: 'Beides in den Dialog des Konnektors eintragen. Den '
                 + 'Schlüssel kannst du auch weglassen — ChatGPT führt ihn '
                 + 'als freiwillig; wird er mitgeschickt, muss er stimmen.' }),
    h('p', { class: 'leise', style: 'margin:.6rem 0 .2rem', text: 'OAuth-Client-ID' }),
    feld(neu.client_id),
    h('p', { class: 'leise', style: 'margin:.6rem 0 .2rem',
             text: 'Geheimer OAuth-Clientschlüssel' }),
    feld(neu.geheimnis),
    h('p', { class: 'leise', style: 'margin:.6rem 0 0',
      text: 'Beim Verbinden fragt ChatGPT dann einmal die Anmeldung ab — '
          + 'dieselbe Mailadresse mit Einmalcode wie im Browser. Danach '
          + 'steht der Zugang oben in der Liste und lässt sich dort '
          + 'zurücknehmen.' })));
}


/** Das Geheimnis wird nur dieses eine Mal angezeigt — danach steht es
 *  nirgends mehr, nur sein Streuwert. */
function zeigeToken(kasten, neu) {
  const feld = h('input', {
    type: 'text', value: neu.token, readonly: true,
    onclick: (e) => e.target.select(),
    style: 'font-family:ui-monospace,monospace;font-size:.9em',
  });
  kasten.append(h('div', { class: 'rueckmeldung fast', style: 'margin-top:.8rem' },
    h('div', { class: 'rueckmeldung-kopf' },
      h('span', { text: '!' }), h('span', { text: 'Nur jetzt sichtbar' })),
    h('p', { text: 'Das Zugangsmerkmal wird nicht gespeichert, nur sein '
                 + 'Streuwert. Jetzt kopieren — nachher ist es weg.' }),
    feld,
    h('div', { class: 'frage-werkzeuge' },
      h('button', {
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(neu.token);
            meldung('In die Zwischenablage gelegt.');
          } catch { feld.select(); meldung('Bitte von Hand kopieren.'); }
        },
      }, 'Kopieren'))));
  feld.scrollIntoView({ block: 'nearest' });
}

/* ---------------------------------------------------------- Legasthenie */

async function teilLegasthenie(behaelter) {
  const lg = await api.legasthenieLesen(zustand.benutzerId);
  const kasten = h('details', { class: 'karte', open: lg.aktiv });
  kasten.append(h('summary', {}, h('strong', { text: 'Legastheniemodus' }),
    lg.aktiv ? h('span', { class: 'marke', text: 'an' }) : null));

  const stand = { ...lg };
  const uebernehmen = () => darstellungSetzen(stand);

  const probe = h('div', { class: 'probe' },
    h('p', { style: 'margin:0 0 .4rem', text: 'So sieht es aus:' }),
    h('p', { style: 'margin:0;font-family:var(--schrift-wort);font-size:1.3em;font-weight:600' },
      'nous travaillions'),
    h('p', { class: 'leise', style: 'margin:.2rem 0 0',
             text: 'Imparfait, 1. Person Plural' }));

  const anKnopf = h('input', {
    type: 'checkbox', checked: stand.aktiv,
    onchange: (e) => { stand.aktiv = e.target.checked; uebernehmen(); },
  });
  kasten.append(h('label', { class: 'schalter' }, anKnopf,
    h('span', { class: 'schalter-text' },
      h('b', { text: 'Legastheniemodus einschalten' }),
      h('span', { text: 'Ändert Darstellung und Lernablauf. Jeder Posten unten '
                      + 'einzeln abwählbar — Legasthenie sieht bei jedem anders aus.' }))));

  // ------------------------------- Darstellung
  kasten.append(h('h3', { text: 'Lesbarkeit' }));
  kasten.append(h('p', { class: 'leise',
    text: 'Zum Zeichenabstand ist die Befundlage gut: er erleichtert das Lesen '
        + 'messbar. Zu den eigens für Legasthenie entworfenen Schriftarten ist sie '
        + 'dünn — kontrollierte Vergleiche finden gegenüber einer schlichten '
        + 'Grotesk meist keinen Vorteil. Darum ist der Abstand hier der '
        + 'Hauptschalter und die Schrift nur ein Angebot. Am besten selbst '
        + 'ausprobieren, was sich leichter liest.' }));

  for (const [feld, beschriftung, min, max, schritt, einheit] of [
    ['zeichenabstand', 'Zeichenabstand', 0, 0.35, 0.01, 'em'],
    ['wortabstand', 'Wortabstand', 0, 0.6, 0.02, 'em'],
    ['zeilenhoehe', 'Zeilenabstand', 1.2, 2.6, 0.05, ''],
    ['schriftgroesse', 'Schriftgröße', 0.9, 2.0, 0.05, '×'],
  ]) {
    const regler = h('input', {
      type: 'range', min: String(min), max: String(max), step: String(schritt),
      value: String(stand[feld]),
    });
    const anzeige = h('output', { text: zahl(stand[feld], 2) + einheit });
    regler.addEventListener('input', () => {
      stand[feld] = Number(regler.value);
      anzeige.textContent = zahl(stand[feld], 2) + einheit;
      uebernehmen();
    });
    kasten.append(h('div', { class: 'regler' },
      h('label', { text: beschriftung }), anzeige, regler, h('span', {})));
  }

  const schriftWahl = h('select', {
    onchange: (e) => { stand.schriftart = e.target.value; uebernehmen(); },
  },
    h('option', { value: 'grotesk', text: 'Systemschrift (Grotesk)' }),
    h('option', { value: 'serifenlos', text: 'Verdana — breit laufend' }),
    h('option', { value: 'opendyslexic', text: 'OpenDyslexic (falls installiert)' }));
  schriftWahl.value = stand.schriftart;
  const grundWahl = h('select', {
    onchange: (e) => { stand.hintergrund = e.target.value; uebernehmen(); },
  },
    h('option', { value: 'creme', text: 'Creme — gedämpfter Kontrast' }),
    h('option', { value: 'hell', text: 'Weiß' }),
    h('option', { value: 'dunkel', text: 'Dunkel' }));
  grundWahl.value = stand.hintergrund;
  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Schrift' }), h('span', {}), schriftWahl, h('span', {})));
  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Hintergrund' }), h('span', {}), grundWahl, h('span', {})));
  kasten.append(probe);

  // ------------------------------- Lernablauf
  kasten.append(h('h3', { text: 'Lernablauf' }));
  for (const [feld, titel, erklaerung] of [
    ['silben_faerben', 'Silben abwechselnd hinterlegen',
     'Das Arbeitsgedächtnis hält drei bis vier Brocken, nicht zwölf Buchstaben.'],
    ['stamm_hervorheben', 'Stamm und Endung trennen',
     'Hier hat dieser Trainer einen Vorteil, den kein Kartenstapel hat: weil die '
     + 'Formen eines Wortes zusammenstehen, wird der Stamm abgeleitet statt geraten '
     + '— γράφ|ουμε ist die wirkliche Naht des Wortes, keine Silbentrennung.'],
    ['vorlesen_zuerst', 'Erst hören, dann sehen',
     'Mehrere Sinne gleichzeitig: sehen, hören, selbst schreiben. Wo es keine '
     + 'Stimme gibt — Mittelhochdeutsch —, entfällt es von selbst.'],
    ['erkennen_vor_schreiben', 'Beim ersten Mal erst ansehen',
     'Ins Leere tippen, was man noch nie gesehen hat, erzeugt nur einen Fehler, '
     + 'den man sich mitmerkt. Also zuerst ansehen und hören, dann schreiben.'],
    ['fehler_benennen', 'Fehlerart benennen',
     '„Du hast b und d vertauscht" ist eine brauchbare Auskunft, „falsch" ist keine.'],
    ['mehr_wiederholungen', 'Häufiger wiederholen',
     'Setzt die Zielsicherheit auf 95 % statt 90 % — kürzere Abstände, weniger '
     + 'Vergessen. Eine eigene Vorgabe oben hat Vorrang.'],
    ['weniger_neues', 'Weniger Neues auf einmal',
     'Acht neue Aufgaben je Tag statt zwanzig.'],
    ['keine_zeitmessung', 'Keine Zeitmessung',
     'Nichts wird mitgestoppt. Zeitdruck verschlechtert gerade hier das Ergebnis.'],
  ]) {
    const haken = h('input', {
      type: 'checkbox', checked: Boolean(stand[feld]),
      onchange: (e) => { stand[feld] = e.target.checked; },
    });
    kasten.append(h('label', { class: 'schalter' }, haken,
      h('span', { class: 'schalter-text' },
        h('b', { text: titel }), h('span', { text: erklaerung }))));
  }

  const maske = h('select', { onchange: (e) => { stand.maske_stufe = Number(e.target.value); } },
    h('option', { value: '0', text: 'Nichts vorgeben' }),
    h('option', { value: '1', text: 'Ersten Buchstaben zeigen' }),
    h('option', { value: '2', text: 'Ersten und letzten zeigen' }),
    h('option', { value: '3', text: 'Alle Mitlaute zeigen' }));
  maske.value = String(stand.maske_stufe ?? 2);
  kasten.append(h('div', { class: 'regler' },
    h('label', { text: 'Gerüst beim Schreiben' }), h('span', {}), maske, h('span', {})));

  kasten.append(h('div', { class: 'frage-werkzeuge' },
    h('button', {
      class: 'wichtig',
      onclick: async () => {
        try {
          const gespeichert = await api.legasthenieSetzen(zustand.benutzerId, stand);
          darstellungSetzen(gespeichert);
          meldung('Gespeichert.');
        } catch (fehler) { meldung(fehler.message); }
      },
    }, 'Darstellung speichern'),
    h('button', {
      onclick: () => {
        darstellungSetzen(lg);
        karteErneuern(behaelter, kasten, teilLegasthenie);
      },
    }, 'Verwerfen')));
  return kasten;
}
