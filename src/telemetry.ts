import {
  BatchSpanProcessor,
  ConsoleSpanExporter,
  WebTracerProvider,
} from '@opentelemetry/sdk-trace-web';
import {
  defaultResource,
  resourceFromAttributes,
} from '@opentelemetry/resources';
import {OTLPTraceExporter} from '@opentelemetry/exporter-trace-otlp-http';
import * as api from '@opentelemetry/api';
import {Platform} from 'react-native';
import {registerInstrumentations} from '@opentelemetry/instrumentation';
import {FetchInstrumentation} from '@opentelemetry/instrumentation-fetch';
import {
  OTEL_EXPORTER_OTLP_ENDPOINT,
  OTEL_EXPORTER_OTLP_AUTH_HEADER,
  OTEL_SERVICE_NAME,
  OTEL_SERVICE_VERSION,
} from '@env';

export interface TelemetryConfig {
  /** OTLP endpoint URL. Defaults to OTEL_EXPORTER_OTLP_ENDPOINT env var. */
  endpoint?: string;
  /** Authorization header value. Defaults to OTEL_EXPORTER_OTLP_AUTH_HEADER env var. */
  authHeader?: string;
  /** Service name for resource identification. Defaults to OTEL_SERVICE_NAME env var. */
  serviceName?: string;
  /** Service version. Defaults to OTEL_SERVICE_VERSION env var. */
  serviceVersion?: string;
  /** Enable console span logging (useful for development). Defaults to __DEV__. */
  enableConsoleExporter?: boolean;
}

let tracerProvider: WebTracerProvider;
let tracer: api.Tracer;
let isInitialized = false;

const telemetryManager = {
  /**
   * Initialize the OpenTelemetry tracing pipeline.
   * Must be called once before using any other telemetry methods.
   */
  initialize(config?: TelemetryConfig) {
    if (isInitialized) {
      return;
    }

    const endpoint = config?.endpoint ?? OTEL_EXPORTER_OTLP_ENDPOINT;
    const authHeader = config?.authHeader ?? OTEL_EXPORTER_OTLP_AUTH_HEADER;
    const serviceName = config?.serviceName ?? OTEL_SERVICE_NAME;
    const serviceVersion = config?.serviceVersion ?? OTEL_SERVICE_VERSION;
    const enableConsoleExporter = config?.enableConsoleExporter ?? __DEV__;

    try {
      const resource = defaultResource().merge(
        resourceFromAttributes({
          'service.name': serviceName,
          'service.version': serviceVersion,
          'deployment.environment.name': __DEV__ ? 'development' : 'production',
          'os.name': Platform.OS,
          'os.version': String(Platform.Version),
        }),
      );

      const spanProcessors: BatchSpanProcessor[] = [];

      if (enableConsoleExporter) {
        spanProcessors.push(
          new BatchSpanProcessor(new ConsoleSpanExporter()),
        );
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (authHeader) {
        headers.Authorization = authHeader;
      }

      spanProcessors.push(
        new BatchSpanProcessor(
          new OTLPTraceExporter({url: endpoint, headers}),
        ),
      );

      tracerProvider = new WebTracerProvider({
        resource,
        spanProcessors,
      });

      tracerProvider.register();
      api.trace.setGlobalTracerProvider(tracerProvider);

      tracer = api.trace.getTracer(serviceName);

      registerInstrumentations({
        instrumentations: [
          new FetchInstrumentation({
            propagateTraceHeaderCorsUrls: /.*/,
            clearTimingResources: false,
            applyCustomAttributesOnSpan: (span, _request, result) => {
              if (!(result as Response).ok) {
                span.setStatus({
                  code: api.SpanStatusCode.ERROR,
                  message: `${(result as Response).status} ${(result as Response).url}`,
                });
              }
            },
          }),
        ],
      });

      isInitialized = true;
      console.log('[Telemetry] Initialized successfully');
    } catch (error) {
      console.error('[Telemetry] Initialization failed:', error);
      throw error;
    }
  },

  /** Returns whether the telemetry pipeline has been initialized. */
  isInitialized() {
    return isInitialized;
  },

  /**
   * Start a new span. Remember to call `endSpan()` when done.
   * @throws if telemetry is not initialized
   */
  startSpan(name: string, attributes?: Record<string, string>): api.Span {
    if (!isInitialized) {
      throw new Error(
        '[Telemetry] Not initialized. Call initialize() first.',
      );
    }

    const span = tracer.startSpan(name);

    if (attributes) {
      span.setAttributes(attributes);
    }

    return span;
  },

  /** End a span, optionally recording an error. */
  endSpan(span: api.Span, error?: Error) {
    if (error) {
      span.recordException(error);
      span.setStatus({
        code: api.SpanStatusCode.ERROR,
        message: error.message,
      });
    } else {
      span.setStatus({code: api.SpanStatusCode.OK});
    }

    span.end();
  },

  /** Create and immediately end a span (fire-and-forget). */
  createSpan(name: string, attributes?: Record<string, string>) {
    const span = this.startSpan(name, attributes);
    this.endSpan(span);
  },

  /** Record an error as a dedicated error span. */
  recordError(error: Error) {
    const span = this.startSpan('error');
    span.recordException(error);
    span.setStatus({
      code: api.SpanStatusCode.ERROR,
      message: error.message,
    });
    span.end();
  },

  /**
   * Execute an async function within a span.
   * The span is automatically ended when the function completes or throws.
   */
  async withSpan<T>(
    name: string,
    fn: (span: api.Span) => Promise<T>,
    attributes?: Record<string, string>,
  ): Promise<T> {
    const span = this.startSpan(name, attributes);
    try {
      const result = await fn(span);
      this.endSpan(span);
      return result;
    } catch (error) {
      this.endSpan(span, error as Error);
      throw error;
    }
  },
};

export const telemetry = telemetryManager;
export default telemetryManager;
