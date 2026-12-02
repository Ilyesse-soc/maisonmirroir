import "server-only";
import { Worker } from "node:worker_threads";

export const MAX_PDF_BYTES = 2 * 1024 * 1024;
export const MAX_MONDIAL_RELAY_LABEL_BYTES = 10_000_000;
const PDF_VALIDATION_TIMEOUT_MS = 5_000;
const workerSource = `
const { parentPort, workerData } = require("node:worker_threads");
const { PDFDocument, PDFArray, PDFDict, PDFName, PDFRef, PDFStream } = require("pdf-lib");
const forbiddenKeys = new Set([
  "OpenAction", "AA", "JS", "JavaScript", "Launch", "EmbeddedFiles",
  "AF", "EF", "RichMedia", "XFA", "AcroForm",
]);
const forbiddenActions = new Set([
  "JavaScript", "Launch", "SubmitForm", "ImportData", "GoToR", "GoToE",
  "RichMedia", "Rendition", "Movie", "Sound",
]);
function containsActiveContent(document) {
  const pending = document.context.enumerateIndirectObjects().map(([, object]) => object);
  pending.push(document.catalog);
  const seenObjects = new Set();
  const seenReferences = new Set();
  let scanned = 0;
  while (pending.length) {
    const object = pending.pop();
    if (!object) continue;
    if (object instanceof PDFRef) {
      const reference = object.toString();
      if (seenReferences.has(reference)) continue;
      seenReferences.add(reference);
      pending.push(document.context.lookup(object));
      continue;
    }
    if (typeof object === "object") {
      if (seenObjects.has(object)) continue;
      seenObjects.add(object);
    }
    scanned++;
    if (scanned > 100000) return true;
    if (object instanceof PDFDict) {
      for (const [key, value] of object.entries()) {
        const keyName = key.asString().slice(1);
        if (forbiddenKeys.has(keyName)) return true;
        if (
          keyName === "Type" &&
          value instanceof PDFName &&
          ["EmbeddedFile", "Filespec"].includes(value.asString().slice(1))
        ) return true;
        if (
          keyName === "S" &&
          value instanceof PDFName &&
          forbiddenActions.has(value.asString().slice(1))
        ) return true;
        pending.push(value);
      }
    } else if (object instanceof PDFArray) {
      for (let index = 0; index < object.size(); index++) pending.push(object.get(index));
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
    }
  }
  return false;
}
(async () => {
  try {
    const document = await PDFDocument.load(Buffer.from(workerData), {
      ignoreEncryption: false,
      throwOnInvalidObject: true,
      updateMetadata: false,
      capNumbers: true,
    });
    const objects = document.context.enumerateIndirectObjects();
    const pages = document.getPageCount();
    parentPort.postMessage({
      valid:
        pages > 0 &&
        pages <= 100 &&
        objects.length <= 50000 &&
        !containsActiveContent(document),
    });
  } catch {
    parentPort.postMessage({ valid: false });
  }
})();
`;

export function validatePdf(
  bytes: Uint8Array,
  maxBytes = MAX_PDF_BYTES,
): Promise<boolean> {
  if (
    bytes.byteLength < 8 ||
    bytes.byteLength > maxBytes ||
    Buffer.from(bytes.subarray(0, 5)).toString("ascii") !== "%PDF-"
  )
    return Promise.resolve(false);

  const transferable = Uint8Array.from(bytes);
  return new Promise((resolve) => {
    let settled = false;
    let worker: Worker | undefined;
    const finish = (valid: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(valid);
    };
    const timeout = setTimeout(() => {
      if (worker) void worker.terminate();
      finish(false);
    }, PDF_VALIDATION_TIMEOUT_MS);
    try {
      worker = new Worker(workerSource, {
        eval: true,
        workerData: transferable.buffer,
        transferList: [transferable.buffer],
        resourceLimits: {
          maxOldGenerationSizeMb: 64,
          maxYoungGenerationSizeMb: 16,
          stackSizeMb: 4,
        },
      });
    } catch {
      return finish(false);
    }
    worker.once("message", (result: { valid?: unknown }) => {
      finish(result?.valid === true);
      void worker.terminate();
    });
    worker.once("error", () => finish(false));
    worker.once("exit", () => finish(false));
  });
}
