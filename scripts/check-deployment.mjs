import { validateDeploymentEnvironment } from '../config/deployment.mjs';

const result = validateDeploymentEnvironment(process.env, { productionBuild: true });

if (!result.valid) {
  console.error('Web deployment preflight failed:');
  for (const diagnostic of result.diagnostics) {
    console.error(`- ${diagnostic}`);
  }
  process.exitCode = 1;
} else {
  console.log(`Web deployment preflight passed for ${process.env.NEXT_PUBLIC_APP_MODE} mode.`);
}
