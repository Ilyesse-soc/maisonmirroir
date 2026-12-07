import type {
  MondialRelayServiceCode,
  RelayPoint,
} from "@/lib/mondialRelayTypes";

export class MondialRelayApi1ResponseError extends Error {
  constructor(readonly code: string) {
    super(`MONDIAL_RELAY_API1_${code}`);
    this.name = "MondialRelayApi1ResponseError";
  }
}

function decodeXml(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#([0-9]+);/g, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 10)),
    )
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function element(xml: string, name: string) {
  const match = xml.match(
    new RegExp(
      `<(?:(?:[\\w.-]+):)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:(?:[\\w.-]+):)?${name}\\s*>`,
      "i",
    ),
  );
  return match ? decodeXml(match[1].trim()) : "";
}

function elements(xml: string, name: string) {
  const pattern = new RegExp(
    `<(?:(?:[\\w.-]+):)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:(?:[\\w.-]+):)?${name}\\s*>`,
    "gi",
  );
  return Array.from(xml.matchAll(pattern), (match) =>
    decodeXml(match[1].trim()),
  );
}

function plainText(value: string) {
  return decodeXml(value).replace(/[<>]/g, "").trim();
}

function openingPeriods(details: string, field: string) {
  const raw = element(details, field);
  if (!raw) return [];
  const nested = Array.from(
    raw.matchAll(/<[^>]+>([^<>]*)<\/[^>]+>/g),
    (match) => plainText(match[1]),
  ).filter(Boolean);
  // Empty SOAP <string/> slots are not opening hours. Collect only real clock
  // values and pair consecutive opening/closing times without inventing slots.
  const plain = plainText(raw.replace(/<[^>]*>/g, " "));
  const values = nested.length ? nested : plain ? [plain] : [];
  const times = values.flatMap(value => Array.from(
    value.matchAll(/\b(?:(?:[01]\d|2[0-3]):?[0-5]\d|24:?00)\b/g),
    match => match[0].includes(":") ? match[0] : match[0].slice(0, 2) + ":" + match[0].slice(2),
  ));
  const periods: string[] = [];
  for (let index = 0; index + 1 < times.length; index += 2) {
    if (times[index] !== times[index + 1] && times[index] !== "24:00")
      periods.push(`${times[index]}-${times[index + 1]}`);
  }
  return periods;
}

function relayPoints(xml: string, serviceCode: MondialRelayServiceCode, countryCode = "FR") {
  const hoursFields = [
    ["Horaires_Lundi", "Lundi"],
    ["Horaires_Mardi", "Mardi"],
    ["Horaires_Mercredi", "Mercredi"],
    ["Horaires_Jeudi", "Jeudi"],
    ["Horaires_Vendredi", "Vendredi"],
    ["Horaires_Samedi", "Samedi"],
    ["Horaires_Dimanche", "Dimanche"],
  ] as const;
  return Array.from(
    xml.matchAll(
      /<(?:(?:[\w.-]+):)?PointRelais_Details(?:\s[^>]*)?>([\s\S]*?)<\/(?:(?:[\w.-]+):)?PointRelais_Details\s*>/gi,
    ),
  )
    .map((match): RelayPoint | null => {
      const details = match[1];
      const id = element(details, "Num");
      if (!/^[0-9]{6}$/.test(id)) return null;
      const returnedCountry = element(details, "Pays").toUpperCase();
      if (returnedCountry && returnedCountry !== countryCode) return null;
      const address = ["LgAdr1", "LgAdr2", "LgAdr3", "LgAdr4"]
        .map((name) => element(details, name))
        .filter(Boolean);
      const openingHours = hoursFields
        .map(([field, day]) => ({
          day,
          periods: openingPeriods(details, field),
        }))
        .filter((entry) => entry.periods.length > 0);
      const latitudeText = element(details, "Latitude");
      const longitudeText = element(details, "Longitude");
      const latitude = Number(latitudeText);
      const longitude = Number(longitudeText);
      const distanceText = element(details, "Distance");
      const distance = Number(distanceText);
      return {
        id,
        location: `${countryCode}-${id}`,
        ...(countryCode !== "FR" ? { countryCode } : {}),
        label:
          element(details, "Localisation1") ||
          element(details, "LgAdr1") ||
          "Point Relais",
        address,
        postalCode: element(details, "CP"),
        city: element(details, "Ville"),
        ...(openingHours.length ? { openingHours } : {}),
        ...(latitudeText &&
        longitudeText &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        Math.abs(latitude) <= 90 &&
        Math.abs(longitude) <= 180
          ? { coordinates: { latitude, longitude } }
          : {}),
        ...(distanceText && Number.isFinite(distance)
          ? { distanceKm: distance / 1000 }
          : {}),
        source: "production",
        serviceCode,
      };
    })
    .filter((point): point is RelayPoint => point !== null);
}

export function parseMondialRelayApi1Response(
  xml: string,
  serviceCode: MondialRelayServiceCode,
  countryCode = "FR",
) {
  if (xml.length > 1_000_000)
    throw new MondialRelayApi1ResponseError("RESPONSE_TOO_LARGE");
  if (/<(?:[\w.-]+:)?Fault\b/i.test(xml))
    throw new MondialRelayApi1ResponseError("SOAP_FAULT");
  const statuses = elements(xml, "STAT");
  if (statuses.length) {
    for (const status of statuses) {
      if (!/^[0-9]{1,3}$/.test(status))
        throw new MondialRelayApi1ResponseError("STATUS_INVALID");
      if (status !== "0")
        throw new MondialRelayApi1ResponseError(`STAT_${status}`);
    }
  } else if (
    !/<(?:(?:[\w.-]+):)?PointsRelais\b/i.test(xml) ||
    /<(?:(?:[\w.-]+):)?PointRelais_Details\b/i.test(xml)
  ) {
    throw new MondialRelayApi1ResponseError("STATUS_MISSING");
  }
  return relayPoints(xml, serviceCode, countryCode);
}
