// Core testing utilities and configurations
export * from './utils';
export * from './factories';
export * from './mocks';
export * from './helpers';

// Re-export commonly used testing libraries
export { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
export { render, screen, waitFor, fireEvent, userEvent } from '@testing-library/react';
export { renderHook, act } from '@testing-library/react-hooks';