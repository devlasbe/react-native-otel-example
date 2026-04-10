const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

/**
 * Metro configuration for React Native + OpenTelemetry
 * https://reactnative.dev/docs/metro
 *
 * OpenTelemetry packages are designed for Node.js/browser environments and use
 * package.json "exports" fields and internal relative imports that Metro bundler
 * does not resolve correctly out of the box. This config applies two workarounds:
 *
 * WORKAROUND 1: @opentelemetry/otlp-exporter-base/browser-http
 * -------------------------------------------------------------
 * Symptom:  "Module not found" error for @opentelemetry/otlp-exporter-base/browser-http
 * Cause:    The package uses the "exports" field in package.json to expose sub-path
 *           imports (e.g., "./browser-http"). Metro's default resolver does not support
 *           the "exports" field, so it cannot locate the sub-path entry point.
 * Solution: Selectively enable `unstable_enablePackageExports` only for this specific
 *           import to avoid unintended side effects on other module resolutions.
 *
 * WORKAROUND 2: @opentelemetry/instrumentation ./semconvStability
 * ----------------------------------------------------------------
 * Symptom:  "Module not found" error for ./semconvStability inside @opentelemetry/instrumentation
 * Cause:    The package internally imports `./semconvStability` using a relative path.
 *           Metro fails to resolve this because the import originates from within the
 *           package's compiled output directory, and Metro does not resolve relative paths
 *           inside node_modules the same way Node.js does.
 * Solution: Use Metro's `alias` feature to map the relative path to the absolute file path
 *           of the compiled module.
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  resolver: {
    alias: {
      './semconvStability': require.resolve(
        '@opentelemetry/instrumentation/build/src/semconvStability.js',
      ),
    },
    resolveRequest: (context, moduleImport, platform) => {
      if (moduleImport === '@opentelemetry/otlp-exporter-base/browser-http') {
        return context.resolveRequest(
          {
            ...context,
            unstable_enablePackageExports: true,
          },
          moduleImport,
          platform,
        );
      }

      return context.resolveRequest(context, moduleImport, platform);
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
