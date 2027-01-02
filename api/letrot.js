// Suivi Turf Turbo V4 — importeur LeTROT (source officielle trot).
const HOSTS = new Set(["letrot.com", "www.letrot.com"]);
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 15000;

function validateUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Lien LeTROT invalide."); }
  if (url.protocol !== "https:" || !HOSTS.has(url.hostname.toLowerCase()) || url.username || url.password || url.port) {
    throw new Error("Source refusée : seule une fiche HTTPS officielle letrot.com est acceptée.");
  }
  if (!/^\/courses\/\d{4}-\d{2}-\d{2}\/\d+\/\d+\/?$/.test(url.pathname)) {
    throw new Error("Le lien ne correspond pas au format d'une fiche course LeTROT.");
  }
  return url;
}
function decode(s) {
  return String(s || "")
    .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function cleanText(s) {
  return decode(String(s || "").replace(/<br\s*\/?\s*>/gi, " | ").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ").replace(/\s*\|\s*/g, " | ").trim();
}
function numeric(s) {
  const value = cleanText(s).replace(/\s/g, "").replace(",", ".");
  if (!value || !/^\d+(?:\.\d+)?$/.test(value)) return null;
  return Number(value);
}
function parsePage(html, url) {
  const clean = String(html || "").replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<style\b[\s\S]*?<\/style>/gi, "");
  const title = cleanText((clean.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "");
  const titleMatch = title.match(/C(\d+)\s*([\s\S]*)/i);
  const raceName = (titleMatch?.[2] || title).trim();
  const infoText = cleanText((clean.match(/<race-information\b[^>]*>([\s\S]*?)<\/race-information>/i) || [])[1] || "");
  const disciplineMatch = infoText.match(/(?:^|[^a-zà-ÿ])(attelé|attele|monté|monte)(?=$|[^a-zà-ÿ])/i);
  const discipline = disciplineMatch ? (/mont/i.test(disciplineMatch[1]) ? "trot_monte" : "trot_attele") : null;
  const countMatch = infoText.match(/(\d+)\s*partants/i);
  const distanceMatch = infoText.match(/(\d{3,4})\s*m\b/i);
  const prizeMatch = infoText.match(/([\d\s]+)\s*€/);
  const meetingMatch = cleanText((clean.match(/<race-information\b[^>]*>([\s\S]*?)<\/race-information>/i) || [])[1] || "").match(/\bR(\d+)\b/i);
  const date = url.pathname.match(/^\/courses\/(\d{4}-\d{2}-\d{2})\//)?.[1] || "";
  const venue = (cleanText((clean.match(/<meeting-module\b[^>]*>([\s\S]*?)<\/meeting-module>/i) || [])[1] || "").match(/BORDEAUX\s*-\s*LE BOUSCAT|[A-ZÀ-Ÿ][A-ZÀ-Ÿ -]{3,}/i) || [])[0] || "";
  const tableBlocks = [...clean.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(x => x[1]);
  const table = tableBlocks.find(t => {
    const th = [...t.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(x => cleanText(x[1]).toLowerCase()).join(" ");
    return /cheval/.test(th) && /driver/.test(th) && /musique/.test(th);
  });
  if (!table) throw new Error("Tableau officiel des partants LeTROT introuvable.");
  const headerCells = [...(table.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i) || ["", ""])[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(x => cleanText(x[1]).replace(/\s*\|\s*/g, " "));
  const norm = headerCells.map(x => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  const find = (re, fallback) => { const i = norm.findIndex(x => re.test(x)); return i >= 0 ? i : fallback; };
  const idx = {
    number: find(/^(n|no|numero)$/, 0), horse: find(/cheval/, 1),
    shoe: find(/^fer$|ferrure/, 2), sexAge: find(/^sa$|sexe.*age/, 3),
    distance: find(/^dist/, 4), people: find(/driver/, 5),
    opinion: find(/avis.*entraineur/, 6), music: find(/musique/, 7),
    record: find(/^record$/, 8), earnings: find(/gains/, 9), average: find(/moyenne.*gains/, 10)
  };
  const body = (table.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i) || ["", table])[1];
  const collectedAt = new Date().toISOString();
  const runners = [];
  for (const row of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x => x[1]);
    const number = numeric(cells[idx.number]);
    const horseCell = cells[idx.horse] || "";
    const horseParts = cleanText(horseCell).split(" | ").filter(Boolean);
    const name = (horseParts[0] || "").replace(/\bCrack series au Partant\b/i, "").replace(/\b\d{2,6}\b/g, "").trim();
    if (!Number.isInteger(number) || number < 1 || !name) continue;
    const people = cleanText(cells[idx.people] || "").split(" | ").map(x => x.trim()).filter(Boolean);
    const musicCell = cells[idx.music] || "";
    const music = [...musicCell.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(x => cleanText(x[1])).filter(Boolean);
    const shoe = cleanText(cells[idx.shoe] || "") || null;
    const sexAge = cleanText(cells[idx.sexAge] || "") || null;
    const record = cleanText(cells[idx.record] || "") || null;
    const gains = numeric(cells[idx.earnings]);
    const averageGains = numeric(cells[idx.average]);
    runners.push({
      number, name, status: "unknown",
      jockey: people[0] || null, trainer: people[1] || null,
      shoeing: shoe, sexAge, distanceM: numeric(cells[idx.distance]) || numeric(distanceMatch?.[1]),
      recentForm: music, record, earningsEur: gains, averageEarningsEur: averageGains,
      trainerOpinion: cleanText(cells[idx.opinion] || "") || null,
      odds: null,
      provenance: Object.fromEntries(["jockey","trainer","shoeing","sexAge","distanceM","recentForm","record","earningsEur","averageEarningsEur","trainerOpinion"].map(k => [k, {
        status: ({jockey:!people[0],trainer:!people[1],shoeing:!shoe,sexAge:!sexAge,distanceM:!numeric(cells[idx.distance])&&!distanceMatch,recentForm:!music.length,record:!record,earningsEur:gains==null,averageEarningsEur:averageGains==null,trainerOpinion:!cleanText(cells[idx.opinion] || "")})[k] ? "missing" : "unverified",
        source:"LeTROT", sourceUrl:url.toString(), collectedAt,
        note:"Donnée extraite de la fiche officielle ; statut et actualité à confirmer avant validation."
      }]))
    });
  }
  if (!runners.length) throw new Error("La fiche LeTROT ne contient aucune ligne de partant exploitable.");
  const expected = Number(countMatch?.[1]) || null;
  const seenNumbers = new Set();
  const duplicateRunnerNumbers = [...new Set(runners.map(r => r.number).filter(n => { if (seenNumbers.has(n)) return true; seenNumbers.add(n); return false; }))];
  const uniqueRunnerCount = seenNumbers.size;
  const raceCode = meetingMatch ? "R" + meetingMatch[1] + "C" + (titleMatch?.[1] || "") : "";
  return {
    race: {
      raceName, date, track: venue.includes("BORDEAUX") ? "Bordeaux-Le Bouscat" : venue,
      meeting: Number(meetingMatch?.[1]) || null, raceNumber: Number(titleMatch?.[1]) || null, raceCode,
      discipline, distanceM: numeric(distanceMatch?.[1]),
      prizeEur: numeric(prizeMatch?.[1]?.replace(/\s/g,"")), expectedRunners: expected,
      source:"LeTROT", sourceUrl:url.toString(), collectedAt,
      collectionStatus: expected == null ? "unknown" : expected !== runners.length || duplicateRunnerNumbers.length ? "partial" : "complete",
      runners, uniqueRunnerCount, duplicateRunnerNumbers
    },
    importedCount:runners.length,
    warnings:[
      "Source officielle LeTROT : les statuts restent à confirmer avec les informations de non-partants les plus récentes.",
      "Les cotes ne sont pas fournies par ce tableau et ne sont pas inventées.",
      ...(expected && expected !== runners.length ? ["Le nombre de lignes extraites ("+runners.length+") diffère du nombre annoncé ("+expected+"). Import partiel."] : []),
      ...(duplicateRunnerNumbers.length ? ["Numéros de partants répétés détectés ("+duplicateRunnerNumbers.join(", ")+"). Import partiel : vérification manuelle requise."] : [])
    ],
    source:"LeTROT"
  };
}
module.exports.parsePage = parsePage;
module.exports.validateUrl = validateUrl;

module.exports = Object.assign(async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).json({error:"Méthode non autorisée."}); }
  let target;
  try { target=validateUrl(req.query?.url); } catch(e) { return res.status(400).json({error:e.message}); }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);
  try {
    let response;
    for(let redirects=0;redirects<=3;redirects++){
      response=await fetch(target,{redirect:"manual",signal:controller.signal,headers:{"User-Agent":"SuiviTurfTurboV4/1.0 (race-data importer)","Accept":"text/html,application/xhtml+xml"}});
      if(![301,302,303,307,308].includes(response.status)) break;
      const location=response.headers.get("location");
      if(!location||redirects===3) return res.status(502).json({error:"Redirection LeTROT invalide ou trop longue."});
      try { target=validateUrl(new URL(location,target).toString()); } catch(e) { return res.status(403).json({error:"Redirection vers une source non autorisée."}); }
    }
    if(!response?.ok) return res.status(502).json({error:"LeTROT a refusé la fiche (HTTP "+(response?.status||"inconnu")+")."});
    if(Number(response.headers.get("content-length")||0)>MAX_BYTES) return res.status(413).json({error:"Page trop volumineuse."});
    const html=await response.text();
    if(!html||Buffer.byteLength(html,"utf8")>MAX_BYTES) return res.status(413).json({error:"Page vide ou trop volumineuse."});
    return res.status(200).json(parsePage(html,target));
  } catch(e) {
    const timeout=e?.name==="AbortError";
    return res.status(timeout?504:422).json({error:timeout?"Délai de lecture de la fiche dépassé.":(e?.message||"Impossible d’extraire la fiche LeTROT.")});
  } finally { clearTimeout(timer); }
}, {parsePage,validateUrl});