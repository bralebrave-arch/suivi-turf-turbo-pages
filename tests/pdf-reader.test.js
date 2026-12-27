const test = require('node:test');
const assert = require('node:assert/strict');
const Reader = require('../Suivi_Turf_Turbo_V4_Lecteur_PDF.js');

function fakePdf(pages = 1) {
  let destroyed = false;
  const doc = {
    numPages: pages,
    async getPage(n) {
      return {
        async getTextContent() { return { items: [{ str: 'page ' + n }] }; },
        cleanup() {}
      };
    },
    async destroy() { destroyed = true; }
  };
  return {
    doc,
    get destroyed() { return destroyed; },
    pdfjs: { getDocument() { return { promise: Promise.resolve(doc) }; } },
    layout: {
      reconstructDocument(input) {
        assert.equal(input.length, pages);
        return { text: 'N°\tCHEVAUX\n1\tCHEVAL TEST', rowCount: 1, warnings: [], errors: [] };
      },
      extractRaceMetadata() { return { date: null, conflicts: [] }; }
    }
  };
}

function file({ name = 'course.pdf', type = 'application/pdf', size = 100 } = {}) {
  return { name, type, size, async arrayBuffer() { return new ArrayBuffer(8); } };
}

test('lit localement un PDF valide et nettoie les ressources', async () => {
  const fake = fakePdf(2);
  const result = await Reader.extractFile(file(), fake.pdfjs, fake.layout);
  assert.equal(result.rowCount, 1);
  assert.equal(result.pageCount, 2);
  assert.equal(result.ocr, false);
  assert.match(result.method, /localement/);
  assert.equal(fake.destroyed, true);
});

test('refuse les fichiers qui ne sont pas des PDF', async () => {
  const fake = fakePdf();
  await assert.rejects(
    Reader.extractFile(file({ name: 'course.txt', type: 'text/plain' }), fake.pdfjs, fake.layout),
    /ne semble pas être un PDF/
  );
});

test('refuse un PDF de plus de 20 Mo avant lecture', async () => {
  const fake = fakePdf();
  await assert.rejects(
    Reader.extractFile(file({ size: 20 * 1024 * 1024 + 1 }), fake.pdfjs, fake.layout),
    /limite de 20 Mo/
  );
});

test('refuse un document de plus de 30 pages et détruit le document', async () => {
  const fake = fakePdf(31);
  await assert.rejects(
    Reader.extractFile(file(), fake.pdfjs, fake.layout),
    /Limite actuelle : 30/
  );
  assert.equal(fake.destroyed, true);
});

test('signale une bibliothèque PDF.js absente sans tenter de lire le fichier', async () => {
  await assert.rejects(
    Reader.extractFile(file(), null, fakePdf().layout),
    /PDF.js n’est pas disponible/
  );
});

test('signale un module de reconstruction absent', async () => {
  const fake = fakePdf();
  await assert.rejects(
    Reader.extractFile(file(), fake.pdfjs, null),
    /reconstruction des tableaux PDF est indisponible/
  );
});
