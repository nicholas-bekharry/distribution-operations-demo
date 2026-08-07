// Code node: Run Once for All Items. Self-hosted n8n must allow the built-in "crypto" module.
// Webhook node must provide the unmodified body as binary property "data".
const crypto = require('crypto');
const input = $input.first();
const signature = input.json.headers?.['intuit-signature'] || input.json.headers?.['Intuit-Signature'];
const verifier = $env.INTUIT_WEBHOOK_VERIFIER_TOKEN;
if (!signature || !verifier || !input.binary?.data?.data) throw new Error('Missing signature, verifier token, or raw webhook body');
const raw = Buffer.from(input.binary.data.data, 'base64');
const expected = crypto.createHmac('sha256', verifier).update(raw).digest('base64');
const valid = signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature),Buffer.from(expected));
if (!valid) throw new Error('Invalid Intuit webhook signature');
return [{json:{body:JSON.parse(raw.toString('utf8'))}}];
