import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

type PublishOptions = {
  telemetry: boolean;
  sourcemaps: { disable: boolean };
  release: { create: boolean; finalize: boolean };
};

function readBuildPolicy(): PublishOptions {
  const code = ts.transpileModule(readFileSync(resolve('next.config.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} as { default?: PublishOptions } };
  const imports: Record<string, unknown> = {
    '@sentry/nextjs/config': {
      withSentryConfig: (_config: unknown, options: PublishOptions) => options,
    },
    './config/deployment.mjs': { validateDeploymentEnvironment: () => ({ valid: true }) },
    './config/securityHeaders.mjs': { buildSecurityHeaders: () => [], DISCOVER_IMAGE_SOURCES: [] },
  };
  new Function('require', 'module', 'exports', code)(
    (name: string) => {
      if (!(name in imports)) throw new Error('Unexpected build import');
      return imports[name];
    },
    mod,
    mod.exports
  );
  if (!mod.exports.default) throw new Error('Missing build policy');
  return mod.exports.default;
}

afterEach(() => vi.unstubAllEnvs());

describe('local verification build publishing boundary', () => {
  it.each([
    ['production', 'demo', 'true'],
    ['production', 'live', ''],
    ['production', 'live', 'TRUE'],
    ['production', 'live', ' true'],
    ['development', 'live', 'true'],
  ])('does not publish for %s/%s/%s even with ambient credentials', (nodeEnv, appMode, optIn) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('NEXT_PUBLIC_APP_MODE', appMode);
    vi.stubEnv('SAMIATI_ENABLE_SOURCE_MAP_UPLOAD', optIn);
    vi.stubEnv('SENTRY_ORG', 'fixture-org');
    vi.stubEnv('SENTRY_PROJECT', 'fixture-project');
    vi.stubEnv('SENTRY_AUTH_TOKEN', 'fake-build-token');
    expect(readBuildPolicy()).toMatchObject({
      telemetry: false,
      sourcemaps: { disable: true },
      release: { create: false, finalize: false },
    });
  });

  it('allows release/source-map operations only for an explicit production live opt-in', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'live');
    vi.stubEnv('SAMIATI_ENABLE_SOURCE_MAP_UPLOAD', 'true');
    vi.stubEnv('SENTRY_ORG', 'fixture-org');
    vi.stubEnv('SENTRY_PROJECT', 'fixture-project');
    expect(readBuildPolicy()).toMatchObject({
      telemetry: false,
      sourcemaps: { disable: false },
      release: { create: true, finalize: true },
    });
  });
});
