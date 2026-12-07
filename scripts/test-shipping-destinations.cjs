const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const cache = new Map();
const mocks = {};
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  cache.set(file, mod);
  mod.require = id => {
    if (id === 'server-only') return {};
    if (id in mocks) return mocks[id];
    if (id === '@/lib/newsletterDb') return { database: () => ({ query: async () => ({ rows: [] }) }) };
    if (id.startsWith('@/')) return load(id.slice(2) + '.ts');
    if (id.startsWith('.') && fs.existsSync(path.resolve(path.dirname(file), id + '.ts')))
      return load(path.resolve(path.dirname(file), id + '.ts'));
    return require(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return mod.exports;
}
process.env.BETTER_AUTH_SECRET = 'isolated-shipping-destinations-fixture';
const types = load('lib/mondialRelayTypes.ts');
const { settingsForShippingCountry, configuredShippingCountries } = load('lib/shippingDestinations.ts');
const { parseMondialRelaySettings, mondialRelaySettingsSchema } = load('lib/mondialRelaySettings.ts');
// Provider credentials live in the environment: stub readiness so the public view depends only on resolved settings.
mocks['@/lib/mondialRelaySettings'] = {
  getMondialRelayProductionReadiness: settings => {
    const relayPrice = settings.shippingTiers.some(t => t.confirmed && t.customerPriceCents > 0);
    return {
      checkoutShippingReady: relayPrice, shipmentCreationEnabled: relayPrice,
      homeDeliveryReady: settings.homeDeliveryEnabled && settings.homeDeliveryContractConfirmed,
      manualShippingReady: relayPrice,
    };
  },
};
const { publicShippingDestinations } = load('lib/publicShippingConfig.ts');

const sender = { company: 'Fixture', firstName: 'Test', lastName: 'Test', street: 'rue Test', houseNo: '1', postalCode: '75001', city: 'Paris', countryCode: 'FR', phone: '0600000000', email: 'test@example.test' };
const destination = (countryCode, patch = {}) => ({
  countryCode, enabled: true, contractConfirmed: true, relayEnabled: true, homeEnabled: true,
  rates: [{ maxWeightGrams: 600, relayPriceCents: 890, homePriceCents: 1290 }, { maxWeightGrams: 2000, relayPriceCents: 1190, homePriceCents: 1690 }],
  ...patch,
});
const base = { ...types.DEFAULT_MONDIAL_RELAY_SETTINGS, sender, homeDeliveryEnabled: true, homeDeliveryContractConfirmed: true };
const withDestinations = destinations => ({ ...base, destinations });
const relayCents = (settings, qty) => types.getMondialRelayQuote(settings, qty)?.priceCents ?? null;
const homeCents = (settings, qty) => types.getHomeDeliveryPriceCents(settings, qty);

// Disabled, unknown or unconfirmed countries are refused; France keeps the base settings.
assert.equal(settingsForShippingCountry(withDestinations([]), 'BE'), null);
assert.equal(settingsForShippingCountry(withDestinations([destination('BE', { enabled: false })]), 'BE'), null);
assert.equal(settingsForShippingCountry(withDestinations([destination('BE', { contractConfirmed: false })]), 'BE'), null);
const frBase = withDestinations([]);
assert.equal(settingsForShippingCountry(frBase, 'FR'), frBase);
assert.equal(settingsForShippingCountry(withDestinations([destination('FR', { enabled: false })]), 'FR'), null);

// Each weight band maps to its own price; changing a rate changes the quote.
const be = settingsForShippingCountry(withDestinations([destination('BE')]), 'BE');
assert.ok(be);
const tier1Weight = base.shippingTiers.find(t => t.quantity === 1).weightGrams;
const expected1 = tier1Weight <= 600 ? 890 : 1190;
assert.equal(relayCents(be, 1), expected1);
const changed = settingsForShippingCountry(withDestinations([destination('BE', {
  rates: [{ maxWeightGrams: 30000, relayPriceCents: 1555, homePriceCents: 1999 }],
})]), 'BE');
assert.equal(relayCents(changed, 1), 1555);
assert.equal(homeCents(changed, 1), 1999);

// Unavailable modes never produce a price.
const relayOnly = settingsForShippingCountry(withDestinations([destination('NL', { homeEnabled: false })]), 'NL');
assert.equal(homeCents(relayOnly, 1), null);
assert.ok(relayCents(relayOnly, 1) > 0);
const homeOnly = settingsForShippingCountry(withDestinations([destination('NL', { relayEnabled: false })]), 'NL');
assert.equal(relayCents(homeOnly, 1), null);
assert.ok(homeCents(homeOnly, 1) > 0);
const uncovered = settingsForShippingCountry(withDestinations([destination('DE', { rates: [{ maxWeightGrams: 1, relayPriceCents: 500, homePriceCents: 500 }] })]), 'DE');
assert.equal(relayCents(uncovered, 1), null);
assert.equal(homeCents(uncovered, 1), null);

// Only enabled countries are listed.
const list = configuredShippingCountries(withDestinations([destination('BE'), destination('DE', { enabled: false })])).map(c => c.countryCode);
assert.ok(list.includes('FR') && list.includes('BE') && !list.includes('DE') && !list.includes('IT'));

// Schema: enabling a country needs a confirmed contract, a mode and prices; duplicates are refused.
const schema = mondialRelaySettingsSchema;
const valid = value => schema.safeParse(value).success;
const parsedBase = parseMondialRelaySettings(base);
assert.equal(valid({ ...parsedBase, destinations: [destination('BE')] }), true);
assert.equal(valid({ ...parsedBase, destinations: [destination('BE', { contractConfirmed: false })] }), false);
assert.equal(valid({ ...parsedBase, destinations: [destination('BE', { relayEnabled: false, homeEnabled: false })] }), false);
assert.equal(valid({ ...parsedBase, destinations: [destination('BE', { rates: [] })] }), false);
assert.equal(valid({ ...parsedBase, destinations: [destination('BE', { rates: [{ maxWeightGrams: 600, relayPriceCents: null, homePriceCents: 100 }] })] }), false);
assert.equal(valid({ ...parsedBase, destinations: [destination('BE'), destination('BE')] }), false);
assert.equal(valid({ ...parsedBase, destinations: [destination('US')] }), false);
assert.equal(valid({ ...parsedBase, destinations: [destination('BE', { enabled: false, contractConfirmed: false, rates: [] })] }), true);
// Persisted destinations survive parsing; corrupt data is dropped (fail closed).
assert.equal(parseMondialRelaySettings({ ...base, destinations: [destination('BE')] }).destinations.length, 1);
assert.deepEqual(parseMondialRelaySettings({ ...base, destinations: [destination('US')] }).destinations, []);

// Public checkout config mirrors the settings: the amounts sent to PayPal come from the same resolved settings.
const env = { SHOP_OPEN: 'true', REAL_SHIPPING_ENABLED: 'true', REAL_SHIPMENT_CREATION_ENABLED: 'true' };
const ready = { ...parseMondialRelaySettings(base), destinations: [destination('BE'), destination('DE', { enabled: false })] };
const publicList = publicShippingDestinations(ready, true, env);
assert.ok(!publicList.some(d => d.countryCode === 'DE' || d.countryCode === 'IT'));
const publicBe = publicList.find(d => d.countryCode === 'BE');
assert.ok(publicBe, 'enabled country must be exposed to checkout');
assert.deepEqual(publicBe.availableShippingMethodIds.sort(), ['mondial-relay-home', 'mondial-relay-point-relais']);
assert.equal(relayCents(publicBe.settings, 1), relayCents(settingsForShippingCountry(ready, 'BE'), 1));
assert.equal(homeCents(publicBe.settings, 1), homeCents(settingsForShippingCountry(ready, 'BE'), 1));
const publicRelayOnly = publicShippingDestinations({ ...ready, destinations: [destination('NL', { homeEnabled: false })] }, true, env).find(d => d.countryCode === 'NL');
assert.deepEqual(publicRelayOnly.availableShippingMethodIds, ['mondial-relay-point-relais']);
assert.equal(publicShippingDestinations(ready, false, env).length, 0);
assert.equal(publicShippingDestinations(ready, true, { ...env, SHOP_OPEN: 'false' }).length, 0);

// The checkout button refuses a PayPal order whose shipping differs from the displayed amount.
const button = fs.readFileSync('components/CartCheckoutButton.tsx', 'utf8');
assert.match(button, /data\.shipping !== resolvedShippingPrice\.toFixed\(2\)/);
console.log('PASS: international shipping destinations, rates, unavailable modes, disabled countries and PayPal shipping consistency.');
