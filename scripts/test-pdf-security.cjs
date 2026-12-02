const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { PDFDocument, PDFName, PDFString } = require("pdf-lib");

const cache = new Map();
function load(filename) {
  filename = path.resolve(filename);
  if (cache.has(filename)) return cache.get(filename).exports;
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = module.paths;
  cache.set(filename, mod);
  mod.require = (id) => {
    if (id === "server-only") return {};
    if (id.startsWith("@/"))
      return load(path.resolve(id.slice(2)) + ".ts");
    if (id.startsWith(".")) return load(path.resolve(path.dirname(filename), `${id}.ts`));
    return require(id);
  };
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    filename,
  );
  return mod.exports;
}

async function main() {
  const {
    MAX_MONDIAL_RELAY_LABEL_BYTES,
    MAX_PDF_BYTES,
    validatePdf,
  } = load("lib/pdfValidation.ts");
  const validDocument = await PDFDocument.create();
  validDocument.addPage();
  const validPdf = Buffer.from(await validDocument.save());
  assert.equal(await validatePdf(validPdf), true);
  const largeValidPdf = Buffer.concat([
    validPdf,
    Buffer.from("\n%"),
    Buffer.alloc(40_000, 0x41),
    Buffer.from("\n"),
  ]);
  assert.equal(await validatePdf(largeValidPdf), true);
  const largeOfficialLabel = Buffer.concat([
    validPdf,
    Buffer.from("\n%"),
    Buffer.alloc(MAX_PDF_BYTES + 100_000, 0x41),
    Buffer.from("\n"),
  ]);
  assert.equal(await validatePdf(largeOfficialLabel), false);
  assert.equal(
    await validatePdf(largeOfficialLabel, MAX_MONDIAL_RELAY_LABEL_BYTES),
    true,
  );

  const activeDocument = await PDFDocument.create();
  activeDocument.addPage();
  activeDocument.catalog.set(
    PDFName.of("OpenAction"),
    activeDocument.context.obj({
      S: PDFName.of("JavaScript"),
      JS: PDFString.of("app.alert('unsafe')"),
    }),
  );
  assert.equal(
    await validatePdf(Buffer.from(await activeDocument.save())),
    false,
  );

  const embeddedFileDocument = await PDFDocument.create();
  embeddedFileDocument.addPage();
  embeddedFileDocument.catalog.set(
    PDFName.of("EmbeddedFiles"),
    embeddedFileDocument.context.obj({}),
  );
  assert.equal(
    await validatePdf(Buffer.from(await embeddedFileDocument.save())),
    false,
  );
  const associatedFileDocument = await PDFDocument.create();
  associatedFileDocument.addPage();
  const embeddedFileReference = associatedFileDocument.context.register(
    associatedFileDocument.context.flateStream(Buffer.from("synthetic payload"), {
      Type: PDFName.of("EmbeddedFile"),
    }),
  );
  const fileSpecificationReference = associatedFileDocument.context.register(
    associatedFileDocument.context.obj({
      Type: PDFName.of("Filespec"),
      F: PDFString.of("synthetic.txt"),
      EF: associatedFileDocument.context.obj({ F: embeddedFileReference }),
    }),
  );
  associatedFileDocument.catalog.set(
    PDFName.of("AF"),
    associatedFileDocument.context.obj([fileSpecificationReference]),
  );
  assert.equal(
    await validatePdf(Buffer.from(await associatedFileDocument.save())),
    false,
  );
  assert.equal(await validatePdf(Buffer.from("%PDF-1.7\nmalformed")), false);
  assert.equal(await validatePdf(Buffer.alloc(MAX_PDF_BYTES + 1)), false);

  const { validateCheckoutAttachments } = load("lib/commerceSecurity.ts");
  assert.equal(
    await validateCheckoutAttachments([
      { contentType: "application/pdf", base64: validPdf.toString("base64") },
    ]),
    true,
  );
  assert.equal(
    await validateCheckoutAttachments([
      {
        contentType: "application/pdf",
        base64: Buffer.from("%PDF-1.7\nmalformed").toString("base64"),
      },
    ]),
    false,
  );
  assert.equal(
    await validateCheckoutAttachments([
      { contentType: "image/png", base64: "c2lnbmF0dXJl" },
    ]),
    true,
  );

  const { downloadApi2ProductionLabel } = load("lib/mondialRelayApi2.ts");
  const originalFetch = global.fetch;
  try {
    global.fetch = async () =>
      new Response(largeOfficialLabel, {
        headers: { "content-type": "application/pdf; charset=binary" },
      });
    const downloadedLabel = await downloadApi2ProductionLabel(
      "https://connect.mondialrelay.com/label.pdf?format=10x15",
    );
    assert.deepEqual(downloadedLabel, largeOfficialLabel);
    global.fetch = async () =>
      new Response(validPdf, {
        headers: { "content-type": "application/pdf.evil" },
      });
    await assert.rejects(
      downloadApi2ProductionLabel(
        "https://connect.mondialrelay.com/label.pdf",
      ),
      /LABEL_CONTENT_TYPE_INVALID/,
    );
    global.fetch = async () =>
      new Response(Buffer.from(await activeDocument.save()), {
        headers: { "content-type": "application/pdf" },
      });
    await assert.rejects(
      downloadApi2ProductionLabel(
        "https://connect.mondialrelay.com/label.pdf",
      ),
      /LABEL_PDF_INVALID/,
    );
  } finally {
    global.fetch = originalFetch;
  }

  const { NextRequest } = require("next/server");
  const counts = { prepare: 0, reserve: 0, paypal: 0 };
  class CheckoutConfigurationError extends Error {
    constructor() {
      super("TEST_CHECKOUT_CONFIGURATION");
      this.code = "TEST_CHECKOUT_CONFIGURATION";
      this.status = 503;
    }
  }
  class CommerceError extends Error {
    constructor() {
      super("TEST_COMMERCE_ERROR");
      this.code = "TEST_COMMERCE_ERROR";
      this.status = 409;
    }
  }
  const reservation = {
    reservationId: "synthetic-reservation",
    expiresAt: Date.now() + 60_000,
    subtotalCents: 1000,
    discountCents: 0,
    shippingCents: 0,
    totalCents: 1000,
    items: [{ name: "Synthetic product", quantity: 1, unitPriceCents: 1000 }],
  };
  const createOrderRoute = loadWithMocks(
    "app/api/paypal/create-order/route.ts",
    {
      "@/lib/commerceSecurity": {
        createPayPalCheckoutOrder: async () => {
          counts.paypal++;
          return "SYNTHETIC123";
        },
      },
      "@/lib/checkoutQuote": {
        CheckoutConfigurationError,
        prepareCheckoutOrder: async () => {
          counts.prepare++;
          return {
            shippingCents: 0,
            shippingMethod: { id: "synthetic-shipping" },
            relayPoint: null,
            preparationDays: 1,
            cgvVersion: "synthetic",
            fulfillmentMode: "delivery",
          };
        },
      },
      "@/lib/commerceInventory": {
        bindPayPalOrder: async () => {},
        CommerceError,
        createCommerceCheckoutProof: () => "synthetic-proof",
        releaseCommerceReservation: async () => {},
        reserveCommerceCheckout: async () => {
          counts.reserve++;
          return reservation;
        },
      },
      "@/lib/observability": { securityEvent: () => {} },
    },
  );
  const originalShopOpen = process.env.SHOP_OPEN;
  const originalPaymentsEnabled = process.env.REAL_PAYMENTS_ENABLED;
  process.env.SHOP_OPEN = "true";
  process.env.REAL_PAYMENTS_ENABLED = "true";
  const checkoutOrder = {
    product: {
      id: "synthetic-product",
      name: "Synthetic product",
      category: "synthetic",
      unitPrice: 10,
      quantity: 1,
    },
    customer: {
      firstName: "Synthetic",
      lastName: "Buyer",
      email: "buyer@example.test",
      phone: "0600000000",
      street: "1 rue Synthétique",
      city: "Paris",
      zip: "75001",
    },
    acceptTerms: true,
    cgvVersion: "synthetic",
    shippingMethodId: "synthetic-shipping",
  };
  const submitCheckout = (attachment) =>
    createOrderRoute.POST(
      new NextRequest("https://example.test/api/paypal/create-order", {
        method: "POST",
        headers: {
          origin: "https://example.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          order: { ...checkoutOrder, attachments: [attachment] },
        }),
      }),
    );
  const invalidResponse = await submitCheckout({
    filename: "malformed.pdf",
    contentType: "application/pdf",
    base64: Buffer.from("%PDF-1.7\nmalformed").toString("base64"),
  });
  assert.equal(invalidResponse.status, 400);
  assert.deepEqual(counts, { prepare: 0, reserve: 0, paypal: 0 });

  const oversizedForOldLimitResponse = await submitCheckout({
    filename: "large-valid.pdf",
    contentType: "application/pdf",
    base64: largeValidPdf.toString("base64"),
  });
  assert.equal(oversizedForOldLimitResponse.status, 200);
  assert.deepEqual(counts, { prepare: 1, reserve: 1, paypal: 1 });

  const finalizeCounts = { capture: 0, finalize: 0 };
  const finalizeRoute = loadWithMocks("app/api/order/route.ts", {
    "@/lib/abandonedCarts": { markCartOrdered: async () => {} },
    "@/lib/commerceSecurity": {
      captureAndVerifyPayPalOrder: async () => {
        finalizeCounts.capture++;
      },
    },
    "@/lib/commerceInventory": {
      CommerceError,
      checkoutRequestDigest: () => "synthetic-digest",
      finalizeCommercePayment: async () => {
        finalizeCounts.finalize++;
      },
      getCommerceReservation: async () => ({
        reservation_id: "synthetic-reservation",
        status: "reserved",
        order_snapshot: {
          expiresAt: Date.now() + 60_000,
          requestDigest: "synthetic-digest",
        },
      }),
      releaseCommerceReservation: async () => {},
      sendCommerceEmailOnce: async () => {},
      sendFinalizedCommerceEmails: async () => [],
      verifyCommerceCheckoutProof: () => {},
    },
    "@/lib/email": {
      getAdminEmail: () => "admin@example.test",
      getEmailFrom: () => "noreply@example.test",
      normalizeEmailError: () => "synthetic-error",
    },
    "@/lib/shipping": {
      formatEuro: () => "10,00 €",
      getShippingMethodById: () => ({ id: "synthetic-shipping" }),
      MONDIAL_RELAY_POINT_RELAIS_ID: "relay",
    },
  });
  const finalizeResponse = await finalizeRoute.POST(
    new NextRequest("https://example.test/api/order", {
      method: "POST",
      headers: {
        origin: "https://example.test",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        paymentMethod: "PAYPAL",
        paypalOrderId: "SYNTHETIC123",
        checkoutProof: "synthetic-proof",
        order: {
          ...checkoutOrder,
          attachments: [
            {
              filename: "malformed.pdf",
              contentType: "application/pdf",
              base64: Buffer.from("%PDF-1.7\nmalformed").toString("base64"),
            },
          ],
        },
      }),
    }),
  );
  assert.equal(finalizeResponse.status, 400);
  assert.deepEqual(finalizeCounts, { capture: 0, finalize: 0 });

  if (originalShopOpen === undefined) delete process.env.SHOP_OPEN;
  else process.env.SHOP_OPEN = originalShopOpen;
  if (originalPaymentsEnabled === undefined)
    delete process.env.REAL_PAYMENTS_ENABLED;
  else process.env.REAL_PAYMENTS_ENABLED = originalPaymentsEnabled;

  console.log(
    "PASS: bounded PDF parsing, checkout routes, and Mondial Relay label downloads accept valid documents, reject malformed or active PDFs before side effects, preserve labels up to 10 MB, and handle requests above the former body limit. No provider or customer data used.",
  );
}

function loadWithMocks(filename, mocks) {
  filename = path.resolve(filename);
  if (cache.has(filename)) return cache.get(filename).exports;
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = module.paths;
  cache.set(filename, mod);
  mod.require = (id) => {
    if (id in mocks) {
      const actual = id === "@/lib/commerceSecurity"
        ? load("lib/commerceSecurity.ts")
        : {};
      return { ...actual, ...mocks[id] };
    }
    if (id === "server-only") return {};
    if (id.startsWith("@/"))
      return load(path.resolve(id.slice(2)) + ".ts");
    if (id.startsWith(".")) return load(path.resolve(path.dirname(filename), `${id}.ts`));
    return require(id);
  };
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    filename,
  );
  return mod.exports;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
