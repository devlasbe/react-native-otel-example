/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('../src/telemetry', () => ({
  __esModule: true,
  default: {
    initialize: jest.fn(),
    isInitialized: jest.fn(() => true),
    createSpan: jest.fn(),
    recordError: jest.fn(),
    startSpan: jest.fn(() => ({
      setAttributes: jest.fn(),
      recordException: jest.fn(),
      setStatus: jest.fn(),
      end: jest.fn(),
    })),
    endSpan: jest.fn(),
    withSpan: jest.fn(),
  },
  telemetry: {
    initialize: jest.fn(),
    isInitialized: jest.fn(() => true),
    createSpan: jest.fn(),
    recordError: jest.fn(),
    startSpan: jest.fn(),
    endSpan: jest.fn(),
    withSpan: jest.fn(),
  },
}));

import App from '../src/App';

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
