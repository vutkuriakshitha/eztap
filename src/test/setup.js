import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// Remove what each test rendered, so tests never see each other's output.
afterEach(() => cleanup());
