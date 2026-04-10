import React, {useCallback, useRef, useState} from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import telemetry from './telemetry';

telemetry.initialize();

interface LogEntry {
  id: number;
  timestamp: string;
  message: string;
  type: 'span' | 'error' | 'fetch';
}

function App() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [initialized] = useState(() => telemetry.isInitialized());
  const scrollRef = useRef<ScrollView>(null);
  const idRef = useRef(0);

  const addLog = useCallback(
    (message: string, type: LogEntry['type']) => {
      const now = new Date();
      const timestamp = now.toLocaleTimeString('en-US', {hour12: false});
      setLogs(prev => [
        ...prev,
        {id: ++idRef.current, timestamp, message, type},
      ]);
      setTimeout(() => scrollRef.current?.scrollToEnd({animated: true}), 100);
    },
    [],
  );

  const handleCreateSpan = useCallback(() => {
    telemetry.createSpan('user-action', {'button.name': 'demo'});
    addLog('Span "user-action" created', 'span');
  }, [addLog]);

  const handleRecordError = useCallback(() => {
    const error = new Error('Example error for tracing');
    telemetry.recordError(error);
    addLog(`Error recorded: ${error.message}`, 'error');
  }, [addLog]);

  const handleFetchSuccess = useCallback(async () => {
    try {
      const response = await fetch(
        'https://jsonplaceholder.typicode.com/todos/1',
      );
      const data = await response.json();
      addLog(`GET /todos/1 → ${response.status} (title: "${data.title}")`, 'fetch');
    } catch (error) {
      addLog(`GET /todos/1 failed: ${(error as Error).message}`, 'error');
    }
  }, [addLog]);

  const handleFetchError = useCallback(async () => {
    try {
      const response = await fetch(
        'https://jsonplaceholder.typicode.com/todos/99999999',
      );
      addLog(`GET /todos/99999999 → ${response.status}`, 'fetch');
    } catch (error) {
      addLog(
        `GET /todos/99999999 failed: ${(error as Error).message}`,
        'error',
      );
    }
  }, [addLog]);

  const handleWithSpan = useCallback(async () => {
    try {
      const result = await telemetry.withSpan(
        'async-operation',
        async () => {
          await new Promise(resolve => setTimeout(resolve, 500));
          return 'completed';
        },
        {'operation.type': 'demo'},
      );
      addLog(`withSpan "async-operation" → ${result}`, 'span');
    } catch (error) {
      addLog(`withSpan failed: ${(error as Error).message}`, 'error');
    }
  }, [addLog]);

  const clearLogs = useCallback(() => setLogs([]), []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>React Native + OpenTelemetry</Text>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusDot,
              {backgroundColor: initialized ? colors.success : colors.error},
            ]}
          />
          <Text style={styles.statusText}>
            {initialized ? 'Initialized' : 'Not Initialized'}
          </Text>
        </View>
      </View>

      {/* Actions */}
      <View style={styles.sections}>
        <Section title="Manual Spans">
          <View style={styles.buttonRow}>
            <ActionButton
              label="Create Span"
              onPress={handleCreateSpan}
              color={colors.primary}
            />
            <ActionButton
              label="Record Error"
              onPress={handleRecordError}
              color={colors.error}
            />
          </View>
          <ActionButton
            label="Scoped Span (withSpan)"
            onPress={handleWithSpan}
            color={colors.accent}
          />
        </Section>

        <Section title="Auto-Instrumented Fetch">
          <View style={styles.buttonRow}>
            <ActionButton
              label="Fetch (200)"
              onPress={handleFetchSuccess}
              color={colors.success}
            />
            <ActionButton
              label="Fetch (404)"
              onPress={handleFetchError}
              color={colors.warning}
            />
          </View>
        </Section>
      </View>

      {/* Event Log */}
      <View style={styles.logSection}>
        <View style={styles.logHeader}>
          <Text style={styles.sectionTitle}>Event Log</Text>
          {logs.length > 0 && (
            <Pressable onPress={clearLogs}>
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          )}
        </View>
        <ScrollView
          ref={scrollRef}
          style={styles.logContainer}
          contentContainerStyle={styles.logContent}>
          {logs.length === 0 ? (
            <Text style={styles.logPlaceholder}>
              Tap a button above to generate telemetry events
            </Text>
          ) : (
            logs.map(log => (
              <View key={log.id} style={styles.logEntry}>
                <Text style={styles.logTimestamp}>{log.timestamp}</Text>
                <Text
                  style={[
                    styles.logMessage,
                    log.type === 'error' && {color: colors.error},
                    log.type === 'fetch' && {color: colors.success},
                  ]}>
                  {log.message}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  color,
}: {
  label: string;
  onPress: () => void;
  color: string;
}) {
  return (
    <Pressable
      style={({pressed}) => [
        styles.button,
        {backgroundColor: color, opacity: pressed ? 0.7 : 1},
      ]}
      onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const colors = {
  background: '#F8F9FA',
  surface: '#FFFFFF',
  primary: '#4A6CF7',
  accent: '#7C3AED',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  text: '#1F2937',
  textSecondary: '#6B7280',
  border: '#E5E7EB',
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  sections: {
    paddingHorizontal: 20,
    gap: 16,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  logSection: {
    flex: 1,
    marginTop: 16,
    paddingHorizontal: 20,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  clearText: {
    fontSize: 13,
    color: colors.primary,
    fontWeight: '500',
  },
  logContainer: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  logContent: {
    padding: 12,
  },
  logPlaceholder: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
  logEntry: {
    flexDirection: 'row',
    paddingVertical: 4,
    gap: 8,
  },
  logTimestamp: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: 'monospace',
  },
  logMessage: {
    fontSize: 12,
    color: colors.text,
    fontFamily: 'monospace',
    flex: 1,
  },
});

export default App;
