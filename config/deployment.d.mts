export type DeploymentEnvironment = Record<string, string | undefined>;

export type DeploymentValidation = {
  valid: boolean;
  diagnostics: string[];
};

export function validateDeploymentEnvironment(
  environment: DeploymentEnvironment,
  options?: { productionBuild?: boolean }
): DeploymentValidation;
