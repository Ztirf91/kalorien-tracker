/**
 * Kalorien-Tracker: nimmt Einträge aus der App an und schreibt sie in diese Tabelle.
 * Einrichten: Funktion "einrichten" einmal ausführen, dann als Web-App bereitstellen.
 * @OnlyCurrentDoc
 */
var REITER = {
  Tage: { kopf: ['Datum', 'kcal', 'Eiweiß g', 'Kohlenhydrate g', 'Fett g', 'davon Getränke kcal', 'Vollständig', 'Tagesziel kcal'], text: [1, 7] },
  Mahlzeiten: { kopf: ['Datum', 'Tageszeit', 'Mahlzeit', 'kcal', 'Eiweiß g', 'Kohlenhydrate g', 'Fett g', 'Getränke', 'davon Getränke kcal', 'ID', 'Gerät'], text: [1, 2, 3, 8, 10, 11] },
  Gewicht: { kopf: ['Datum', 'Gewicht kg'], text: [1] },
  Ziele: { kopf: ['Angabe', 'Wert', 'Erläuterung'], text: [1, 3] }
};
var ANGABEN = { geschlecht: 'Geschlecht', alter: 'Alter', groesse: 'Größe', zielgewicht: 'Zielgewicht', aktivitaet: 'Aktivität', tempo: 'Tempo', tagesziel: 'Tagesziel' };

function einrichten() {
  var eigenschaften = PropertiesService.getScriptProperties();
  var schluessel = eigenschaften.getProperty('SCHLUESSEL');
  if (!schluessel) {
    schluessel = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    eigenschaften.setProperty('SCHLUESSEL', schluessel);
  }
  Object.keys(REITER).forEach(reiter_);
  Logger.log('Fertig. Dein Schlüssel (nicht weitergeben):');
  Logger.log(schluessel);
}

function doPost(e) {
  var schluessel = PropertiesService.getScriptProperties().getProperty('SCHLUESSEL');
  var anfrage;
  try { anfrage = JSON.parse(e.postData.contents); } catch (x) { return antwort_({ fehler: 'anfrage' }); }
  if (!schluessel || !anfrage || anfrage.schluessel !== schluessel) return antwort_({ fehler: 'schluessel' });
  var sperre = LockService.getScriptLock();
  if (!sperre.tryLock(20000)) return antwort_({ fehler: 'besetzt' });
  try {
    if (anfrage.aktion === 'ziele') return antwort_({ ok: true, angaben: angaben_() });
    if (anfrage.aktion !== 'speichern') return antwort_({ fehler: 'anfrage' });
    speichern_(anfrage);
    SpreadsheetApp.flush();
    return antwort_({ ok: true });
  } catch (x) {
    return antwort_({ fehler: 'intern' });
  } finally {
    sperre.releaseLock();
  }
}

function speichern_(a) {
  if (a.tage && a.tage.length) {
    var tage = {}, ids = {};
    a.tage.forEach(function (t) { tage[t.datum] = t; t.mahlzeiten.forEach(function (m) { ids[m.id] = true; }); });
    // Die App schickt immer ganze Tage. Zeilen anderer Geräte am selben Tag bleiben stehen.
    var mahlzeiten = lesen_('Mahlzeiten').filter(function (z) { return !ids[z[9]] && !(tage[z[0]] && z[10] === a.geraet); });
    a.tage.forEach(function (t) {
      t.mahlzeiten.forEach(function (m) {
        mahlzeiten.push([t.datum, m.slot, m.titel, m.kcal, m.eiweiss, m.kohlenhydrate, m.fett, m.getraenke, m.getraenke_kcal, m.id, a.geraet]);
      });
    });
    schreiben_('Mahlzeiten', mahlzeiten);

    var summen = lesen_('Tage').filter(function (z) { return !tage[z[0]]; });
    Object.keys(tage).forEach(function (datum) {
      var zeilen = mahlzeiten.filter(function (z) { return z[0] === datum; });
      if (!zeilen.length) return;
      var summe = function (i) { return zeilen.reduce(function (s, z) { return s + (Number(z[i]) || 0); }, 0); };
      summen.push([datum, Math.round(summe(3)), Math.round(summe(4)), Math.round(summe(5)), Math.round(summe(6)), Math.round(summe(8)), tage[datum].vollstaendig ? 'ja' : 'nein', tage[datum].ziel_kcal || '']);
    });
    schreiben_('Tage', summen);
  }
  if (a.gewicht && a.gewicht.length) {
    var neu = {};
    a.gewicht.forEach(function (g) { neu[g.datum] = true; });
    var gewicht = lesen_('Gewicht').filter(function (z) { return !neu[z[0]]; });
    a.gewicht.forEach(function (g) { if (g.kg !== null) gewicht.push([g.datum, g.kg]); });
    schreiben_('Gewicht', gewicht);
  }
  if (a.angaben) {
    var blatt = reiter_('Ziele'), zeilen = lesen_('Ziele');
    Object.keys(ANGABEN).forEach(function (k) {
      if (a.angaben[k] === undefined) return;
      var i = zeilen.findIndex(function (z) { return z[0] === ANGABEN[k]; });
      if (i < 0) blatt.appendRow([ANGABEN[k], a.angaben[k]]);
      else blatt.getRange(i + 2, 2).setValue(a.angaben[k]);
    });
  }
}

function angaben_() {
  var zeilen = lesen_('Ziele'), out = {};
  Object.keys(ANGABEN).forEach(function (k) {
    var z = zeilen.find(function (x) { return x[0] === ANGABEN[k]; });
    if (z && z[1] !== '') out[k] = k === 'geschlecht' ? String(z[1]).trim().toLowerCase() : zahl_(z[1]);
  });
  var gewicht = lesen_('Gewicht').sort(nachDatum_).pop();
  if (gewicht) out.gewicht = zahl_(gewicht[1]);
  return out;
}

function reiter_(name) {
  var mappe = SpreadsheetApp.getActiveSpreadsheet();
  var blatt = mappe.getSheetByName(name);
  if (!blatt) blatt = mappe.insertSheet(name);
  if (blatt.getLastRow() === 0) {
    blatt.getRange(1, 1, 1, REITER[name].kopf.length).setValues([REITER[name].kopf]).setFontWeight('bold');
    blatt.setFrozenRows(1);
  }
  return blatt;
}

function lesen_(name) {
  var blatt = reiter_(name), n = blatt.getLastRow() - 1;
  if (n < 1) return [];
  return blatt.getRange(2, 1, n, REITER[name].kopf.length).getValues()
    .filter(function (z) { return z[0] !== ''; })
    .map(function (z) { if (Object.prototype.toString.call(z[0]) === '[object Date]') z[0] = Utilities.formatDate(z[0], Session.getScriptTimeZone(), 'yyyy-MM-dd'); return z; });
}

/** Erst überschreiben, dann den Rest leeren: bricht das Skript ab, fehlen nie alle Zeilen. */
function schreiben_(name, zeilen) {
  var blatt = reiter_(name), breite = REITER[name].kopf.length, vorher = blatt.getLastRow() - 1;
  zeilen.sort(nachDatum_);
  if (zeilen.length) {
    var fehlend = zeilen.length + 1 - blatt.getMaxRows();
    if (fehlend > 0) blatt.insertRowsAfter(blatt.getMaxRows(), fehlend);
    REITER[name].text.forEach(function (s) { blatt.getRange(2, s, zeilen.length, 1).setNumberFormat('@'); });
    blatt.getRange(2, 1, zeilen.length, breite).setValues(zeilen.map(function (z) { return z.map(sicher_); }));
  }
  if (vorher > zeilen.length) blatt.getRange(zeilen.length + 2, 1, vorher - zeilen.length, breite).clearContent();
}

/** Ein Titel wie "=SUMME(1)" darf keine Formel werden. */
function sicher_(w) { return typeof w === 'string' && /^[=+\-@]/.test(w) ? ' ' + w : w; }
function zahl_(w) { return typeof w === 'number' ? w : Number(String(w).replace(',', '.')); }
function nachDatum_(a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; }
function antwort_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
