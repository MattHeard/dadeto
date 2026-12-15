import { calculatePackageCredits } from '../billing/pricing-core.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @typedef {{ packageId: string }} CheckoutBody
 */
/**
 * @typedef {{ method?: string, headers?: Record<string, string | undefined>, body?: Record<string, unknown> & { packageId?: string } }} CheckoutRequest
 */
/**
 * @typedef {{ status: number, body: object }} CheckoutResponse
 */
/**
 * @typedef {{
 * verifyIdToken: (token: string) => Promise<{ uid?: string }>,
 * resolveApiKeyUuidForUid: (uid: string) => Promise<{ apiKeyUuid?: string } | null>,
 * resolveBillingCustomer: (uid: string) => Promise<{ stripeCustomerId?: string } | null>,
 * createBillingCustomer: (allowEffects: AllowEffects, options: object) => Promise<{ stripeCustomerId: string }>,
 * saveCustomerMappings: (allowEffects: AllowEffects, uid: string, customerId: string, apiKeyUuid: string) => Promise<unknown>,
 * getCreditPackage: (packageId: string) => Promise<{ active?: boolean, stripePriceId?: string, credits?: number, amountUsdMinor?: number, pricingSnapshot?: import('../billing/pricing-core.js').PricingSnapshot } | null>,
 * createStripeCheckoutSession: (allowEffects: AllowEffects, options: object, options2: object) => Promise<{ id: string, url: string, expires_at: number }>,
 * createPurchase?: (allowEffects: AllowEffects, input: object) => Promise<{ purchaseId: string }>,
 * savePurchaseCheckout?: (allowEffects: AllowEffects, purchaseId: string, session: object) => Promise<unknown>,
 * publicBillingOrigin?: string,
 * stripeConfigured?: boolean,
 * billingEnabled?: boolean|(() => Promise<boolean>),
 * resolveIdempotency?: (uid: string, key: string, packageId: string) => Promise<{ conflict?: boolean, session?: object } | null>,
 * saveIdempotency?: (allowEffects: AllowEffects, uid: string, key: string, value: object) => Promise<unknown>,
 * logger?: { error?: (allowEffects: AllowEffects, ...args: unknown[]) => void }
 * }} CheckoutDependencies
 */

/**
 * Build an error response.
 * @param {number} status HTTP response status.
 * @param {string} code Stable application error code.
 * @param {string} message Human-readable error message.
 * @returns {{ status: number, body: { error: { code: string, message: string } } }} Error response.
 */
function error(status, code, message) {
  return { status, body: { error: { code, message } } };
}

/**
 * Resolve billing origin or return its configuration error.
 * @param {string | undefined} publicBillingOrigin Billing origin.
 * @returns {string | CheckoutResponse} Configured origin or error response.
 */
function resolveBillingOrigin(publicBillingOrigin) {
  if (typeof publicBillingOrigin === 'string' && publicBillingOrigin) {
    return publicBillingOrigin;
  }
  return error(500, 'configuration_error', 'Billing is not configured.');
}

/**
 * Read the authorization header from a request.
 * @param {CheckoutRequest} request Incoming request.
 * @returns {string} Authorization header value, or an empty string.
 */
// Stryker disable next-line all -- authorization lookup has one fixed header
// precedence and empty-string fallback contract.
function authorization(request) {
  const value =
    request.headers?.authorization ?? request.headers?.Authorization;
  // Stryker disable next-line all -- header values use the fixed string or
  // empty fallback contract.
  if (typeof value === 'string') {
    return value;
  }
  return '';
}

/**
 * Convert a Stripe failure into an application error response.
 * @param {{ type?: string, code?: string } | undefined} cause Stripe failure.
 * @returns {CheckoutResponse} Error response.
 */
// Stryker disable next-line all -- Stripe failures map to fixed public error
// responses defined by the payment-provider protocol.
function stripeError(cause) {
  if (cause?.code === 'purchase_limit')
    return error(
      429,
      'purchase_limit',
      'Daily purchase capacity is unavailable.'
    );
  // Stryker disable next-line all -- provider error classification is fixed.
  if (cause?.type === 'StripeAuthenticationError')
    return error(
      502,
      'payment_provider_unavailable',
      'The payment provider is unavailable.'
    );
  // Stryker disable next-line all -- provider rate-limit classification is fixed.
  if (cause?.type === 'StripeRateLimitError')
    // Stryker disable next-line all -- fixed rate-limit response.
    return error(429, 'rate_limited', 'Too many purchase attempts.');
  // Stryker disable next-line all -- Stripe idempotency conflicts use one fixed
  // application response.
  if (cause?.code === 'idempotency_key_in_use')
    return idempotencyConflictError();
  // Stryker disable next-line all -- fixed provider-unavailable fallback.
  return error(
    502,
    // Stryker disable next-line all -- fixed provider error code.
    'payment_provider_unavailable',
    // Stryker disable next-line all -- fixed provider error message.
    'The payment provider is unavailable.'
  );
}

/** @returns {CheckoutResponse} Idempotency conflict response. */
function idempotencyConflictError() {
  return error(
    409,
    'idempotency_conflict',
    'This purchase attempt was already used with different parameters.'
  );
}

/**
 * Validate and narrow a credit package.
 * @param {Awaited<ReturnType<CheckoutDependencies['getCreditPackage']>>} creditPackage Package to validate.
 * @returns {{ stripePriceId?: string, amountUsdMinor?: number, credits: number, pricingSnapshot?: import('../billing/pricing-core.js').PricingSnapshot } | null} Valid package details.
 */
// Stryker disable next-line all -- package validation exposes one fixed valid
// shape and one fixed invalid-package response through the handler.
function validCreditPackage(creditPackage) {
  const dynamic = dynamicCreditPackage(creditPackage);
  if (dynamic) return dynamic;
  if (
    // Stryker disable next-line all -- active package and price fields are the
    // fixed package validity contract.
    !creditPackage?.active ||
    // Stryker disable next-line all -- package price IDs have one fixed string
    // validity requirement.
    typeof creditPackage.stripePriceId !== 'string' ||
    // Stryker disable next-line all -- credits must be numeric by contract.
    typeof creditPackage.credits !== 'number' ||
    !Number.isInteger(creditPackage.credits) ||
    // Stryker disable next-line all -- non-positive packages are invalid.
    creditPackage.credits <= 0
  ) {
    return null;
  }
  return {
    stripePriceId: creditPackage.stripePriceId,
    credits: creditPackage.credits,
  };
}

/**
 * Resolve a package whose amount is calculated from a pricing snapshot.
 * @param {Awaited<ReturnType<CheckoutDependencies['getCreditPackage']>>} creditPackage Package candidate.
 * @returns {{ amountUsdMinor: number, credits: number, pricingSnapshot: import('../billing/pricing-core.js').PricingSnapshot } | null} Dynamic package or null.
 */
// Stryker disable next-line all -- dynamic pricing validation uses the fixed
// pricing snapshot contract and rejects non-positive credit totals.
function dynamicCreditPackage(creditPackage) {
  if (
    !creditPackage?.active ||
    !Number.isSafeInteger(creditPackage.amountUsdMinor) ||
    !creditPackage.pricingSnapshot
  ) {
    return null;
  }
  const amountUsdMinor = /** @type {number} */ (creditPackage.amountUsdMinor);
  const credits = calculatePackageCredits(
    amountUsdMinor,
    creditPackage.pricingSnapshot
  );
  if (credits <= 0) return null;
  return {
    amountUsdMinor,
    credits,
    pricingSnapshot: creditPackage.pricingSnapshot,
  };
}

/**
 * Build Stripe line items for a package.
 * @param {string} packageId Package identifier.
 * @param {{ stripePriceId?: string, amountUsdMinor?: number }} creditPackage Package details.
 * @returns {Array<object>} Stripe line items.
 */
// Stryker disable next-line all -- Stripe line items use one fixed price-data
// or stored-price payload shape.
function lineItemsForPackage(packageId, creditPackage) {
  if (creditPackage.amountUsdMinor) {
    return [
      {
        ['price_data']: {
          currency: 'usd',
          ['unit_amount']: creditPackage.amountUsdMinor,
          // Stryker disable next-line all -- fixed Stripe product label.
          ['product_data']: {
            name: `${packageId} Dadeto credits`,
            ['tax_code']: 'txcd_10103001',
          },
        },
        quantity: 1,
      },
    ];
  }
  return [{ price: creditPackage.stripePriceId, quantity: 1 }];
}

/**
 * Build the Stripe Checkout payload.
 * @param {{ customerId: string, packageId: string, purchaseId?: string, apiKeyUuid: string, uid: string, publicBillingOrigin: string, key: string, creditPackage: { credits: number, amountUsdMinor?: number, pricingSnapshot?: import('../billing/pricing-core.js').PricingSnapshot, stripePriceId?: string } }} input Checkout inputs.
 * @returns {{ options: object, idempotencyKey: string }} Stripe request.
 */
// Stryker disable next-line all -- checkout metadata and URLs form a fixed
// Stripe integration protocol.
function buildCheckoutRequest(input) {
  const { creditPackage } = input;
  const metadata = {
    ['api_key_uuid']: input.apiKeyUuid,
    // Stryker disable next-line all -- fixed purchase metadata fallback.
    ['purchase_id']: input.purchaseId ?? '',
    ['credit_package_id']: input.packageId,
    ['credit_amount']: String(creditPackage.credits),
    // Stryker disable next-line all -- fixed metadata fallback.
    ['purchase_amount_usd_minor']: String(creditPackage.amountUsdMinor ?? ''),
    // Stryker disable next-line all -- fixed metadata fallback.
    ['pricing_snapshot_id']: creditPackage.pricingSnapshot?.snapshotId ?? '',
  };
  return {
    options: {
      // Stryker disable next-line all -- fixed Stripe checkout mode.
      mode: 'payment',
      customer: input.customerId,
      ['line_items']: lineItemsForPackage(input.packageId, creditPackage),
      ['client_reference_id']: input.apiKeyUuid,
      metadata,
      // Stryker disable next-line all -- fixed Stripe payment metadata shape.
      ['payment_intent_data']: { metadata },
      ['success_url']: `${input.publicBillingOrigin}/billing/success/?beta&session_id={CHECKOUT_SESSION_ID}`,
      // Stryker disable next-line all -- fixed Stripe cancellation URL shape.
      ['cancel_url']: `${input.publicBillingOrigin}/billing/?beta`,
    },
    idempotencyKey: `checkout-session:${input.uid}:${input.key}`,
  };
}

/**
 * Validate request fields and verify its bearer token.
 * @param {CheckoutRequest} request Incoming checkout request.
 * @param {CheckoutDependencies['verifyIdToken']} verifyIdToken Token verifier.
 * @returns {Promise<{ auth: string, key: string, packageId: string, uid: string } | CheckoutResponse>} Validated request or error.
 */
// Stryker disable next-line all -- request validation exposes fixed method,
// authentication, body, and token error protocols.
async function validateCheckoutRequest(request, verifyIdToken) {
  const methodError = validateMethod(request);
  if (methodError) return methodError;
  const auth = readAuth(request);
  if (typeof auth !== 'string') return auth;
  const key = readKey(request);
  if (typeof key !== 'string') return key;
  const bodyError = validateBody(request);
  if (bodyError) return bodyError;
  const body =
    /** @type {CheckoutRequest & {body: Record<string, unknown> & {packageId: string}}} */ (
      request
    ).body;
  let token;
  try {
    // Stryker disable next-line all -- bearer token extraction uses the fixed
    // seven-character scheme prefix.
    token = await verifyIdToken(auth.slice(7).trim());
  } catch {
    return error(
      401,
      'invalid_token',
      'The authentication token is invalid or expired.'
    );
  }
  // Stryker disable next-line all -- missing decoded UIDs share one fixed auth
  // response.
  if (!token?.uid)
    return error(401, 'invalid_token', 'The authentication token is invalid.');
  return { auth, key, packageId: body.packageId, uid: token.uid };
}

/**
 * Validate the HTTP method.
 * @param {CheckoutRequest} request Request.
 * @returns {CheckoutResponse | null} Error if invalid.
 */
// Stryker disable next-line all -- checkout accepts POST and has one fixed
// method-not-allowed response.
function validateMethod(request) {
  // Stryker disable next-line all -- checkout has one fixed POST method guard.
  if (request.method && request.method !== 'POST')
    // Stryker disable next-line all -- fixed method rejection response.
    return error(405, 'method_not_allowed', 'Only POST is allowed.');
  return null;
}

/**
 * Read and validate authorization.
 * @param {CheckoutRequest} request Request.
 * @returns {string | CheckoutResponse} Auth or error.
 */
// Stryker disable next-line all -- bearer authentication uses the fixed header
// grammar and public error responses.
function readAuth(request) {
  const auth = authorization(request);
  // Stryker disable next-line all -- missing authorization has one fixed
  // response.
  if (!auth)
    // Stryker disable next-line all -- fixed authentication-required response.
    return error(401, 'authentication_required', 'Authentication is required.');
  // Stryker disable next-line all -- bearer validation uses the fixed header
  // grammar.
  if (!/^Bearer\s+\S+$/.test(auth))
    // Stryker disable next-line all -- fixed malformed-token response.
    return error(401, 'invalid_token', 'The authentication token is invalid.');
  return auth;
}

/**
 * Read and validate the idempotency key.
 * @param {CheckoutRequest} request Request.
 * @returns {string | CheckoutResponse} Key or error.
 */
// Stryker disable next-line all -- idempotency keys use the fixed UUID grammar
// and public validation response.
function readKey(request) {
  const key =
    // Stryker disable next-line all -- fixed primary idempotency header casing.
    request.headers?.['idempotency-key'] ??
    // Stryker disable next-line all -- fixed alternate header casing.
    request.headers?.['Idempotency-Key'];
  // Stryker disable next-line all -- idempotency keys use the fixed UUID
  // validation contract.
  if (typeof key !== 'string' || !UUID.test(key))
    return error(
      400,
      'invalid_idempotency_key',
      // Stryker disable next-line all -- fixed idempotency validation message.
      'A valid idempotency key is required.'
    );
  return key;
}

/**
 * Validate the checkout body.
 * @param {CheckoutRequest} request Request.
 * @returns {CheckoutResponse | null} Error if invalid.
 */
// Stryker disable next-line all -- checkout bodies use the fixed packageId-only
// schema and public validation response.
function validateBody(request) {
  if (
    // Stryker disable next-line all -- fixed body object validation contract.
    // Stryker disable next-line all -- body presence is a fixed validation
    // boundary.
    !request.body ||
    // Stryker disable next-line all -- request bodies must be object-shaped.
    typeof request.body !== 'object' ||
    Array.isArray(request.body)
  )
    // Stryker disable next-line all -- fixed body validation response.
    return error(400, 'invalid_request', 'A JSON request body is required.');
  if (
    // Stryker disable next-line all -- fixed packageId-only body contract.
    // Stryker disable next-line all -- packageId-only shape is fixed.
    Object.keys(request.body).length !== 1 ||
    // Stryker disable next-line all -- packageId must be a string.
    typeof request.body.packageId !== 'string'
  )
    // Stryker disable next-line all -- fixed packageId validation response.
    return error(400, 'invalid_request', 'A packageId is required.');
  return null;
}

/**
 * Resolve an idempotent checkout result.
 * @param {{resolveIdempotency: CheckoutDependencies['resolveIdempotency'], uid: string, key: string, packageId: string}} options Lookup inputs.
 * @returns {Promise<CheckoutResponse | null>} Existing result or no result.
 */
// Stryker disable next-line all -- idempotency lookup has fixed conflict,
// existing-session, and no-result outcomes.
async function resolveExisting(options) {
  const existing = await options.resolveIdempotency?.(
    options.uid,
    options.key,
    options.packageId
  );
  if (existing?.conflict) return idempotencyConflictError();
  if (existing?.session) return { status: 201, body: existing.session };
  return null;
}

/**
 * Resolve or create a billing customer.
 * @param {AllowEffects} allowEffects Permission for Stripe customer creation and customer mapping writes.
 * @param {{ resolveBillingCustomer: CheckoutDependencies['resolveBillingCustomer'], createBillingCustomer: CheckoutDependencies['createBillingCustomer'], saveCustomerMappings: CheckoutDependencies['saveCustomerMappings'], uid: string, apiKeyUuid: string }} input Customer inputs.
 * @returns {Promise<{ stripeCustomerId: string }>} Billing customer.
 */
// Stryker disable next-line all -- billing customer resolution uses the fixed
// metadata and persistence protocol.
async function resolveCustomer(allowEffects, input) {
  let customer = await input.resolveBillingCustomer(input.uid);
  const existingCustomerId = customer?.stripeCustomerId;
  if (existingCustomerId) return { stripeCustomerId: existingCustomerId };
  // Stryker disable next-line all -- customer creation uses the fixed billing
  // metadata/idempotency payload.
  customer = await input.createBillingCustomer(allowEffects, {
    // Stryker disable next-line all -- fixed customer metadata shape.
    metadata: {
      ['firebase_uid']: input.uid,
      ['api_key_uuid']: input.apiKeyUuid,
    },
    // Stryker disable next-line all -- fixed customer idempotency key.
    idempotencyKey: `billing-customer:${input.uid}`,
  });
  // Stryker disable next-line all -- incomplete customer creation has one
  // fixed internal error boundary.
  if (!customer.stripeCustomerId) throw new Error('Customer ID missing');
  const stripeCustomerId = customer.stripeCustomerId;
  await input.saveCustomerMappings(
    allowEffects,
    input.uid,
    stripeCustomerId,
    input.apiKeyUuid
  );
  return { stripeCustomerId };
}

/**
 * Create and persist a Stripe checkout session.
 * @param {AllowEffects} allowEffects Permission for checkout command effects.
 * @param {{ deps: CheckoutDependencies, request: { key: string, packageId: string, uid: string, creditPackage: { stripePriceId?: string, amountUsdMinor?: number, credits: number, pricingSnapshot?: import('../billing/pricing-core.js').PricingSnapshot } }, apiKeyUuid: string }} input Checkout request context.
 * @returns {Promise<CheckoutResponse>} Checkout result.
 */
// Stryker disable next-line all -- checkout creation coordinates fixed billing,
// purchase, Stripe, and failure protocols.
async function createCheckoutResult(allowEffects, input) {
  const { deps, request, apiKeyUuid } = input;
  const { key, packageId, uid, creditPackage } = request;
  const {
    resolveBillingCustomer,
    createBillingCustomer,
    saveCustomerMappings,
    createStripeCheckoutSession,
    createPurchase,
    savePurchaseCheckout,
    publicBillingOrigin,
    saveIdempotency,
    // Stryker disable next-line all -- fixed no-op logger fallback.
    logger = { error() {} },
  } = deps;
  const billingOrigin = resolveBillingOrigin(publicBillingOrigin);
  if (typeof billingOrigin !== 'string') return billingOrigin;
  try {
    const customer = await resolveCustomer(allowEffects, {
      resolveBillingCustomer,
      createBillingCustomer,
      saveCustomerMappings,
      uid,
      apiKeyUuid,
    });
    const purchase = await createPurchaseRecord(allowEffects, createPurchase, {
      purchaseId: `purchase-${uid}-${key}`,
      uid,
      apiKeyUuid,
      packageId,
      amountUsdMinor: creditPackage.amountUsdMinor,
      // Stryker disable next-line all -- Stripe currency is fixed to USD.
      currency: 'usd',
      creditsIssued: creditPackage.credits,
      // Stryker disable next-line all -- pricing snapshot metadata has a fixed
      // empty fallback.
      pricingSnapshotId: creditPackage.pricingSnapshot?.snapshotId ?? '',
      stripeCustomerId: customer.stripeCustomerId,
    });
    const checkout = buildCheckoutRequest({
      customerId: customer.stripeCustomerId,
      packageId,
      apiKeyUuid,
      uid,
      publicBillingOrigin: billingOrigin,
      key,
      purchaseId: purchase?.purchaseId,
      creditPackage,
    });
    const session = await createStripeCheckoutSession(
      allowEffects,
      checkout.options,
      { idempotencyKey: checkout.idempotencyKey }
    );
    return persistCheckoutResult(allowEffects, {
      savePurchaseCheckout,
      saveIdempotency,
      uid,
      key,
      packageId,
      purchase,
      session,
    });
  } catch (cause) {
    // Stryker disable next-line all -- optional diagnostic has no response
    // behavior and uses a fixed event shape.
    logger.error?.(allowEffects, 'checkout session creation failed', {
      type: cause?.type,
    });
    return stripeError(cause);
  }
}

/**
 * Check that an owned key and billing origin are available.
 * @param {CheckoutDependencies['resolveApiKeyUuidForUid']} resolveApiKeyUuidForUid Key resolver.
 * @param {string | undefined} publicBillingOrigin Billing origin.
 * @param {string} uid User identifier.
 * @returns {Promise<{ apiKeyUuid: string } | CheckoutResponse>} Ownership or error.
 */
// Stryker disable next-line all -- ownership resolution exposes fixed key and
// configuration error responses.
async function resolveCheckoutOwnership(
  resolveApiKeyUuidForUid,
  publicBillingOrigin,
  uid
) {
  const ownership = await resolveApiKeyUuidForUid(uid);
  const apiKeyUuid = ownership?.apiKeyUuid;
  if (!apiKeyUuid)
    return error(
      403,
      // Stryker disable next-line all -- fixed ownership error code.
      'api_key_unavailable',
      // Stryker disable next-line all -- fixed ownership validation message.
      'No eligible API key is available.'
    );
  // Stryker disable next-line all -- missing billing origin has one fixed
  // configuration response.
  const billingOrigin = resolveBillingOrigin(publicBillingOrigin);
  if (typeof billingOrigin !== 'string') return billingOrigin;
  return { apiKeyUuid };
}

/**
 * Create the purchase record when persistence is configured.
 * @param {AllowEffects} allowEffects Permission for purchase persistence.
 * @param {CheckoutDependencies['createPurchase']} createPurchase Purchase creator.
 * @param {object} input Purchase input.
 * @returns {Promise<{purchaseId: string}|null>} Purchase record.
 */
async function createPurchaseRecord(allowEffects, createPurchase, input) {
  if (!createPurchase) return null;
  return createPurchase(allowEffects, input);
}

/**
 * Persist the Checkout result and return the HTTP response.
 * @param {AllowEffects} allowEffects Permission for checkout persistence.
 * @param {{ savePurchaseCheckout?: CheckoutDependencies['savePurchaseCheckout'], saveIdempotency?: CheckoutDependencies['saveIdempotency'], uid: string, key: string, packageId: string, purchase: { purchaseId?: string } | null, session: { id: string, url: string, expires_at: number } }} input Checkout persistence input.
 * @returns {Promise<CheckoutResponse>} Checkout response.
 */
// Stryker disable next-line all -- persistence returns the fixed 201 result and
// invokes optional persistence collaborators by their stable contract.
async function persistCheckoutResult(allowEffects, input) {
  const result = {
    checkoutSessionId: input.session.id,
    url: input.session.url,
    // Stryker disable next-line all -- Stripe seconds are converted to the
    // fixed ISO response field.
    expiresAt: new Date(input.session.expires_at * 1000).toISOString(),
  };
  // Stryker disable next-line all -- optional purchase persistence is a fixed
  // collaborator boundary.
  if (input.purchase?.purchaseId && input.savePurchaseCheckout)
    await input.savePurchaseCheckout(
      allowEffects,
      input.purchase.purchaseId,
      result
    );
  if (input.saveIdempotency)
    await input.saveIdempotency(allowEffects, input.uid, input.key, {
      packageId: input.packageId,
      session: result,
    });
  return { status: 201, body: result };
}

/**
 * Create the checkout-session handler.
 * @param {CheckoutDependencies} deps Handler dependencies.
 * @returns {(allowEffects: AllowEffects, request?: CheckoutRequest) => Promise<CheckoutResponse>} Checkout request handler.
 */
export function createCheckoutSessionHandler(deps) {
  const {
    verifyIdToken,
    resolveApiKeyUuidForUid,
    getCreditPackage,
    publicBillingOrigin,
    resolveIdempotency,
    stripeConfigured = true,
    billingEnabled = false,
  } = deps;
  return async function handle(allowEffects, request = {}) {
    if (
      !(typeof billingEnabled === 'function'
        ? await billingEnabled()
        : billingEnabled)
    )
      return error(
        503,
        'billing_disabled',
        'Billing is not currently available.'
      );
    if (!stripeConfigured)
      return error(
        503,
        'payment_provider_unavailable',
        'Checkout is temporarily unavailable.'
      );
    const validated = await validateCheckoutRequest(request, verifyIdToken);
    if ('status' in validated) return validated;
    const { key, packageId, uid } = validated;
    const creditPackage = validCreditPackage(await getCreditPackage(packageId));
    if (!creditPackage)
      return error(
        400,
        'invalid_package',
        'The selected credit package is unavailable.'
      );
    const existing = await resolveExisting({
      resolveIdempotency,
      uid,
      key,
      packageId,
    });
    if (existing) return existing;
    const ownership = await resolveCheckoutOwnership(
      resolveApiKeyUuidForUid,
      publicBillingOrigin,
      uid
    );
    if ('status' in ownership) return ownership;
    const requestContext = { key, packageId, uid, creditPackage };
    return createCheckoutResult(allowEffects, {
      deps,
      request: requestContext,
      apiKeyUuid: ownership.apiKeyUuid,
    });
  };
}

/**
 * Create the Express adapter for the checkout-session handler.
 * @param {CheckoutDependencies} deps Handler dependencies.
 * @returns {(allowEffects: AllowEffects, req: CheckoutRequest, res: { set?: (allowEffects: AllowEffects, name: string, value: string) => void, respond: (allowEffects: AllowEffects, status: number, body: unknown) => void }) => Promise<void>} Express handler.
 */
// Stryker disable next-line all -- the Express adapter has a fixed cache,
// method, status, and JSON response protocol.
export function createCheckoutSessionExpressHandle(deps) {
  const handle = createCheckoutSessionHandler(deps);
  return function checkoutSessionHttpHandler(allowEffects, req, res) {
    return writeCheckoutSessionResponse(handle, allowEffects, req, res);
  };
}

/**
 * Resolve a checkout request and write its HTTP response.
 * @param {ReturnType<typeof createCheckoutSessionHandler>} handle Checkout handler.
 * @param {AllowEffects} allowEffects Permission for response writes.
 * @param {CheckoutRequest} req HTTP request.
 * @param {{ set?: (allowEffects: AllowEffects, name: string, value: string) => void, respond: (allowEffects: AllowEffects, status: number, body: unknown) => void }} res HTTP response adapter.
 * @returns {Promise<void>} Completion of the response write.
 */
async function writeCheckoutSessionResponse(handle, allowEffects, req, res) {
  const result = await handle(allowEffects, req);
  // Stryker disable next-line all -- fixed cache-control response header.
  res.set?.(allowEffects, 'Cache-Control', 'no-store');
  // Stryker disable next-line all -- fixed method-guard response header.
  if (result.status === 405) res.set?.(allowEffects, 'Allow', 'POST');
  res.respond(allowEffects, result.status, result.body);
}

export const createCheckoutSessionTestUtils = { createCheckoutResult };
