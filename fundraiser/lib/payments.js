// A provider is one object with this shape. Card details are typed on the provider's own
// hosted page and never reach this server.
//
//   name           stored on each donation
//   start(d, urls) returns { redirect } - the provider's payment page.
//                  d.monthly is one charge in ILS, d.months is how many charges.
//                  urls = { done, callback }
//   verify(req)    req = { headers, raw (Buffer), query }. Must check the provider's signature, or ask
//                  the provider's API about the transaction, and throw if it is not authentic.
//                  returns { token, paid, ref, amount } - amount is a number, the ILS charged now.
//                  ref must be unique per charge attempt: it is what makes a repeated callback harmless.
//                  Monthly gifts call back once per month, for failures too.
//
// The browser returning to the "done" page proves nothing. Only verify() marks a donation as paid.

const demo = { name: 'demo', demo: true };

const providers = { demo };

export function getProvider(name = 'demo') {
  const p = providers[name];
  if (!p) throw new Error(`Unknown PAYMENT_PROVIDER "${name}". Available: ${Object.keys(providers).join(', ')}`);
  return p;
}
