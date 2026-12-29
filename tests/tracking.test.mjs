import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrackingUrl, buildStoreTrackingUrl, inferTrackingCarrier, normalizeTrackingNumber, isValidTrackingNumber, isCarrierId, resolveTrackingCarrier, trackingFallbackUrl } from '../lib/tracking.ts';

test('Chit Chats uses the official /tracking/ route and normalizes shipment IDs', () => {
  assert.equal(buildTrackingUrl('chit-chats-ca', ' A1B2 C3D4E5 '), 'https://chitchats.com/tracking/a1b2c3d4e5');
  assert.equal(buildTrackingUrl('chit-chats-ca', 'GFUS1234567890'), 'https://chitchats.com/tracking/GFUS1234567890');
});
test('DHL S10 codes retain explicit carrier and remove internal whitespace', () => {
  assert.equal(buildTrackingUrl('dhl-de', 'lg 123 456 789 de'), 'https://www.dhl.com/de-en/home/tracking.html?tracking-id=LG123456789DE&submit=1');
  assert.equal(inferTrackingCarrier('lg 123 456 789 de'), 'dhl-de');
  assert.equal(inferTrackingCarrier('00340434888963400000'), 'auto');
});
test('USPS is available explicitly; Chit Chats has an official USPS fallback for USPS-formatted numbers', () => {
  const usps = '4201234500009214490000000000000000';
  assert.equal(inferTrackingCarrier(usps), 'usps');
  assert.equal(buildTrackingUrl('usps', usps), `https://tools.usps.com/go/TrackConfirmAction?tLabels=${usps}`);
  assert.equal(trackingFallbackUrl('chit-chats-ca', usps), `https://tools.usps.com/go/TrackConfirmAction?tLabels=${usps}`);
  assert.equal(trackingFallbackUrl('chit-chats-ca', 'A1B2C3D4E5'), 'https://chitchats.com/tracking');
});
test('public and email store links prefill the exact tracking number and explicit carrier', () => {
  const link = new URL(buildStoreTrackingUrl('chit-chats-ca', ' A1B2 C3D4E5 '));
  assert.equal(link.origin, 'https://www.bodystrands.com');
  assert.equal(link.pathname, '/track');
  assert.equal(link.searchParams.get('carrier'), 'chit-chats-ca');
  assert.equal(link.searchParams.get('number'), 'A1B2C3D4E5');
  assert.equal(resolveTrackingCarrier('auto', 'LG123456789DE'), 'auto');
  assert.equal(resolveTrackingCarrier(undefined, 'A1B2C3D4E5'), 'chit-chats-ca');
});
test('ambiguous numbers default to auto, and malformed or HTML-injection values are rejected', () => {
  assert.equal(inferTrackingCarrier('AB123456789XY'), 'auto');
  assert.equal(inferTrackingCarrier('UNKNOWN123456789'), 'auto');
  assert.equal(normalizeTrackingNumber(' 123 456-789 '), '123456-789');
  assert.equal(isValidTrackingNumber('A1B2C3D4E5'), true);
  for (const bad of ['', '123', '<script>x</script>', 'https://example.com/', 'A'.repeat(81)]) assert.equal(isValidTrackingNumber(bad), false);
  assert.equal(isCarrierId('arbitrary'), false);
});

test('provider failure or missing email id never records tracking as sent', async () => {
  const { sendAndRecordTracking } = await import('../lib/tracking.ts');
  let recorded = 0;
  const persist = async () => { recorded++; };
  for (const send of [async () => ({data:null, error:{name:'validation_error'}}), async () => ({data:null,error:null}), async () => {throw new Error('network')}]) {
    const result = await sendAndRecordTracking(send, persist);
    assert.equal(result.ok,false); assert.equal(result.stage,'send');
  }
  assert.equal(recorded,0);
});
test('accepted email records its provider ID once; failed recording warns instead of pretending success', async () => {
  const { sendAndRecordTracking } = await import('../lib/tracking.ts');
  const send=async ()=>({data:{id:'test-email-id'},error:null});
  const ids=[];
  assert.deepEqual(await sendAndRecordTracking(send,async id=>{ids.push(id)}),{ok:true,emailId:'test-email-id'});
  assert.deepEqual(ids,['test-email-id']);
  const failed=await sendAndRecordTracking(send,async()=>{throw new Error('storage')});
  assert.equal(failed.ok,false); assert.equal(failed.stage,'save'); assert.match(failed.message,/before resending/);
});

test('server-rendered tracking form prefills details, shows official carrier link and fallback, with no invented status', async () => {
  const { createJiti } = await import('jiti');
  const { fileURLToPath } = await import('node:url');
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const jiti = createJiti(import.meta.url, { jsx: {runtime:'automatic'}, alias: { '@': fileURLToPath(new URL('../', import.meta.url)) } });
  const { default: TrackForm } = jiti('../components/TrackForm.tsx');
  const markup = renderToStaticMarkup(createElement(TrackForm, {initialNumber:'A1B2C3D4E5',initialCarrier:'chit-chats-ca'}));
  assert.match(markup, /value="A1B2C3D4E5"/);
  assert.match(markup, /href="https:\/\/chitchats\.com\/tracking\/a1b2c3d4e5"/);
  assert.match(markup, /href="https:\/\/chitchats\.com\/tracking"/);
  assert.match(markup, /View live tracking/);
  assert.doesNotMatch(markup,/Parcel delivered/);
  const blank=renderToStaticMarkup(createElement(TrackForm,{}));
  assert.doesNotMatch(blank,/View live tracking/);
  assert.match(blank,/Tracking number/);
});
