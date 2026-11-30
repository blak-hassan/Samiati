const PUBLIC_INFERENCE_SECRETS = ['NEXT_PUBLIC_GEMINI_API_KEY', 'NEXT_PUBLIC_HUGGINGFACE_API_KEY'];

function hasValue(environment, name) {
  return typeof environment[name] === 'string' && environment[name].trim() !== '';
}

function parseHttpsUrl(environment, name, originOnly, diagnostics) {
  if (!hasValue(environment, name)) {
    diagnostics.push(`${name} is required.`);
    return null;
  }

  const rawValue = environment[name].trim();
  if (rawValue !== environment[name]) {
    diagnostics.push(`${name} must not contain surrounding whitespace.`);
    return null;
  }
  let parsed;
  try {
    parsed = new URL(rawValue);
  } catch {
    diagnostics.push(`${name} must be a valid HTTPS URL.`);
    return null;
  }

  if (parsed.protocol !== 'https:') {
    diagnostics.push(`${name} must use HTTPS.`);
    return null;
  }
  if (parsed.username || parsed.password) {
    diagnostics.push(`${name} must not contain embedded credentials.`);
    return null;
  }
  if (
    originOnly &&
    (parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash ||
      !/^https:\/\/[^/?#]+\/?$/i.test(rawValue))
  ) {
    diagnostics.push(`${name} must be an origin without a path, query, or fragment.`);
    return null;
  }
  return parsed;
}

/**
 * Validate the web deployment contract without reading process state.
 * Diagnostics intentionally contain variable names and rules only.
 * @param {Record<string, string | undefined>} environment
 * @param {{ productionBuild?: boolean }} [options]
 * @returns {{ valid: boolean, diagnostics: string[] }}
 */
export function validateDeploymentEnvironment(environment, options = {}) {
  const diagnostics = [];
  const productionBuild = options.productionBuild ?? true;
  const mode = environment.NEXT_PUBLIC_APP_MODE;

  if (mode !== undefined && mode !== 'demo' && mode !== 'live') {
    diagnostics.push('NEXT_PUBLIC_APP_MODE must be demo or live.');
  }
  if (productionBuild && mode !== 'demo' && mode !== 'live') {
    if (mode === undefined || mode.trim() === '') {
      diagnostics.push('NEXT_PUBLIC_APP_MODE is required for a production build.');
    }
  }

  for (const name of PUBLIC_INFERENCE_SECRETS) {
    if (environment[name] !== undefined && environment[name] !== '') {
      diagnostics.push(`${name} must not be exposed to the web application.`);
    }
  }

  if (mode === 'live') {
    parseHttpsUrl(environment, 'NEXT_PUBLIC_CONVEX_URL', false, diagnostics);
    parseHttpsUrl(environment, 'CLERK_ISSUER_URL', true, diagnostics);
    parseHttpsUrl(environment, 'NEXT_PUBLIC_APP_URL', true, diagnostics);

    const publishableKey = hasValue(environment, 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY')
      ? environment.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.trim()
      : '';
    const secretKey = hasValue(environment, 'CLERK_SECRET_KEY')
      ? environment.CLERK_SECRET_KEY.trim()
      : '';

    for (const name of ['NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY']) {
      if (hasValue(environment, name) && environment[name] !== environment[name].trim()) {
        diagnostics.push(`${name} must not contain surrounding whitespace.`);
      }
    }

    if (!publishableKey) {
      diagnostics.push('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is required.');
    }
    if (!secretKey) {
      diagnostics.push('CLERK_SECRET_KEY is required.');
    }

    const publishableClass =
      publishableKey.startsWith('pk_test_') && publishableKey.length > 'pk_test_'.length
        ? 'test'
        : publishableKey.startsWith('pk_live_') && publishableKey.length > 'pk_live_'.length
          ? 'live'
          : null;
    const secretClass =
      secretKey.startsWith('sk_test_') && secretKey.length > 'sk_test_'.length
        ? 'test'
        : secretKey.startsWith('sk_live_') && secretKey.length > 'sk_live_'.length
          ? 'live'
          : null;

    if (publishableKey && !publishableClass) {
      diagnostics.push(
        'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY must use a nonempty pk_test_ or pk_live_ key.'
      );
    }
    if (secretKey && !secretClass) {
      diagnostics.push('CLERK_SECRET_KEY must use a nonempty sk_test_ or sk_live_ key.');
    }
    if (publishableClass && secretClass && publishableClass !== secretClass) {
      diagnostics.push(
        'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY must use matching key classes.'
      );
    }
  }

  return { valid: diagnostics.length === 0, diagnostics };
}
