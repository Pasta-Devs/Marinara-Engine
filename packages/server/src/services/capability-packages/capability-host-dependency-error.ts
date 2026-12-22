// The error for an Engine dependency or setup failure while a package's server code loads (#11270). The package runtime
// tells it apart from a package's own failure. It needs no Node, so platform/capability-native-dependencies.service.ts
// and its phone version both re-export this class.

/** An Engine dependency/setup failure, which changing package versions cannot repair. */
export class CapabilityHostDependencyError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CapabilityHostDependencyError";
  }
}
